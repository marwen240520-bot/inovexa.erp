// Faux serveur pour les tests de bout en bout (aucun accès à Internet, aucun vrai email) :
//  - startFakeSmtp : serveur SMTP qui garde les emails reçus, pour lire le code de vérification.
// Le serveur de l'ERP l'atteint par SMTP_HOST/SMTP_PORT (voir run.sh). Inovexa ERP est gratuit : aucun faux prestataire
// de paiement n'est nécessaire.
const net = require('net');

function decodeQuotedPrintable(text) {
  const joined = text.replace(/=\r?\n/g, '');
  const bytes = [];
  for (let i = 0; i < joined.length; i++) {
    if (joined[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(joined.slice(i + 1, i + 3))) { bytes.push(parseInt(joined.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(...Buffer.from(joined[i], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}

function startFakeSmtp(port) {
  const mails = [];
  const server = net.createServer((socket) => {
    socket.setEncoding('utf8');
    let buffer = '';
    let inData = false;
    let current = { from: '', to: [], data: '' };
    const line = (s) => socket.write(`${s}\r\n`);
    line('220 fake-smtp ESMTP ready');
    socket.on('error', () => undefined);
    socket.on('data', (chunk) => {
      buffer += chunk;
      for (;;) {
        if (inData) {
          const end = buffer.indexOf('\r\n.\r\n');
          if (end === -1) return;
          current.data = buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          mails.push({ ...current, text: decodeQuotedPrintable(current.data), at: Date.now() });
          current = { from: '', to: [], data: '' };
          line('250 OK queued');
          continue;
        }
        const nl = buffer.indexOf('\r\n');
        if (nl === -1) return;
        const cmd = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 2);
        const verb = cmd.slice(0, 4).toUpperCase();
        if (verb === 'EHLO') socket.write('250-fake-smtp\r\n250 8BITMIME\r\n');
        else if (verb === 'MAIL') { current.from = cmd.slice(10).replace(/[<>]/g, '').trim(); line('250 OK'); }
        else if (verb === 'RCPT') { current.to.push(cmd.slice(8).replace(/[<>]/g, '').trim().toLowerCase()); line('250 OK'); }
        else if (verb === 'DATA') { inData = true; line('354 End data with <CR><LF>.<CR><LF>'); }
        else if (verb === 'QUIT') { line('221 Bye'); socket.end(); return; }
        else line('250 OK');
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({
      mails,
      /** Code à 6 chiffres contenu dans un email de vérification (null s'il n'y en a pas). */
      codeOf: (mail) => (mail.text.match(/\r?\n\s{2,}(\d{6})\s*\r?\n/) || [])[1] || null,
      /** Attend un email envoyé à cette adresse après le n-ième email déjà reçu, et renvoie son code. */
      async codeFor(email, afterCount = 0, timeoutMs = 8000) {
        const deadline = Date.now() + timeoutMs;
        const to = String(email).toLowerCase();
        while (Date.now() < deadline) {
          const found = mails.slice(afterCount).filter((m) => m.to.includes(to)).map((m) => ({ mail: m, code: (m.text.match(/\r?\n\s{2,}(\d{6})\s*\r?\n/) || [])[1] || null })).filter((x) => x.code).pop();
          if (found) return found.code;
          await new Promise((r) => setTimeout(r, 80));
        }
        throw new Error(`Aucun email avec un code pour ${email}`);
      },
      close: () => new Promise((r) => server.close(() => r())),
    }));
  });
}

module.exports = { startFakeSmtp };
