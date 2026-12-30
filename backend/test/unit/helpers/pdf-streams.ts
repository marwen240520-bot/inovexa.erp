import { inflateSync } from 'zlib';

/**
 * Flux (« stream … endstream ») d'un PDF produit par PDFKit, en chaînes latin1 (un octet = un caractère).
 *
 * PDFKit écrit « stream », un saut de ligne (LF), les octets, un LF, puis « endstream » : il n'y a jamais de CR devant le LF final.
 * Une expression qui tolérait « \r?\nendstream » avalait l'octet 0x0D quand il terminait les données. Or un flux compressé finit par
 * une somme de contrôle (Adler-32) : une fois sur 256 son dernier octet est 0x0D, le flux paraissait alors tronqué
 * (« unexpected end of file »), le texte du PDF disparaissait pour le test, et le défaut ne se montrait qu'après un changement de mise
 * en page sans rapport. Ne pas remettre cette tolérance.
 */
export function pdfStreams(buf: Buffer): string[] {
  return [...buf.toString('latin1').matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => m[1]);
}

/** Contenu décompressé (Flate) de chaque flux compressé du PDF, dans l'ordre. Les flux non compressés (métadonnées) sont ignorés. */
export function inflatedStreams(buf: Buffer): string[] {
  const out: string[] = [];
  for (const data of pdfStreams(buf)) {
    try {
      out.push(inflateSync(Buffer.from(data, 'latin1')).toString('latin1'));
    } catch {
      /* flux non compressé : métadonnées */
    }
  }
  return out;
}
