import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { AppValidationPipe } from '../../src/common/validation';
import { ImportClientsDto, ImportProductsDto, MAX_IMPORT_ROWS } from '../../src/common/import-dtos';
import { AdminModulesDto, ImportSuggestionsDto, PlatformSettingsDto, SetModulesDto, SetSectorDto, StatusReasonDto, TestEmailDto, VerificationLanguageDto } from '../../src/modules/saas/saas.dto';
import { AdminCreateClientDto, AdminUpdateClientDto } from '../../src/modules/admin/admin.dto';
import { ClientModulesDto } from '../../src/modules/client-modules/client-modules.dto';
import { ChangePasswordDto } from '../../src/modules/users/users.dto';
import { TtnDto } from '../../src/modules/documents/documents.dto';
import { PayInvoiceDto } from '../../src/modules/invoices/invoices.dto';
import { ChatSaveDto } from '../../src/modules/ia/ia.dto';
import { SavedReportDto } from '../../src/modules/reports/reports.dto';
import { CloseSessionDto, OpenSessionDto } from '../../src/modules/pos/pos.dto';
import { UpdateCompanyDto } from '../../src/modules/company/company.dto';
import { plainText } from '../../src/common/plain-text';

/** Passe un corps par le MÊME pipe que l'API (liste blanche + transformation) et renvoie l'objet reçu par le contrôleur. */
const run = (metatype: new () => object, body: unknown) => new AppValidationPipe().transform(body, { type: 'body', metatype });
const ok = async (metatype: new () => object, body: unknown) => (await run(metatype, body)) as Record<string, unknown>;
const bad = async (metatype: new () => object, body: unknown) => {
  await expect(Promise.resolve().then(() => run(metatype, body))).rejects.toBeInstanceOf(BadRequestException);
};

describe('Phase 3 — DTO des routes qui n\'étaient pas validées', () => {
  describe('motif de suspension / fermeture (c\'était un 500 : reason.trim is not a function)', () => {
    it('accepte absent, vide ou texte ; refuse tout le reste', async () => {
      expect(await ok(StatusReasonDto, {})).toEqual({});
      expect((await ok(StatusReasonDto, { reason: '  Impayé  ' })).reason).toBe('Impayé');
      for (const reason of [{ a: 1 }, ['x'], 42, true, -1, 'x'.repeat(501)]) await bad(StatusReasonDto, { reason });
    });
  });

  describe('modules du compte', () => {
    it('liste de noms : seul format accepté pour le propriétaire', async () => {
      expect((await ok(SetModulesDto, { modules: ['stock', 'hr'] })).modules).toEqual(['stock', 'hr']);
      expect((await ok(SetModulesDto, { modules: [] })).modules).toEqual([]);
      for (const modules of [{ stock: true }, 'stock', [1, 2], [''], ['x'.repeat(61)], new Array(301).fill('a'), null, undefined]) await bad(SetModulesDto, { modules });
    });
    it('ancienne API admin : table nom → booléen, rien d\'autre', async () => {
      expect((await ok(AdminModulesDto, { modules: { stock: true, hr: false } })).modules).toEqual({ stock: true, hr: false });
      for (const modules of [['stock'], { stock: 'oui' }, { 'a b': true }, { stock: 1 }, 'x', null]) await bad(AdminModulesDto, { modules });
    });
    it('modules d\'un client (ClientModulesDto) : booléens, et seuls les champs connus passent', async () => {
      const out = await ok(ClientModulesDto, { stock: true, hr: 'false', inconnu: true, role: 'admin' });
      expect(out).toEqual({ stock: true, hr: false });
      await bad(ClientModulesDto, { stock: 'peut-être' });
      await bad(ClientModulesDto, { stock: { a: 1 } });
    });
  });

  describe('secteur, réglages, email de test', () => {
    it('secteur : texte non vide ; applyModules booléen', async () => {
      expect(await ok(SetSectorDto, { sector: ' commerce ', applyModules: true })).toMatchObject({ sector: 'commerce', applyModules: true });
      await bad(SetSectorDto, { sector: { x: 1 } });
      await bad(SetSectorDto, {});
      await bad(SetSectorDto, { sector: 'commerce', applyModules: 'oui-peut-etre' });
    });
    it('réglages de la plateforme : null efface, texte trop long ou mauvais type refusé', async () => {
      expect(await ok(PlatformSettingsDto, { supportEmail: null, requireEmailVerification: false })).toMatchObject({ supportEmail: null, requireEmailVerification: false });
      await bad(PlatformSettingsDto, { supportEmail: { a: 1 } });
      await bad(PlatformSettingsDto, { supportPhone: 'x'.repeat(41) });
      await bad(PlatformSettingsDto, { requireEmailVerification: 'peut-etre' });
    });
    it('email de test et langue de vérification : texte', async () => {
      expect(await ok(TestEmailDto, { to: 'a@b.tn', language: 'fr' })).toMatchObject({ to: 'a@b.tn', language: 'fr' });
      await bad(TestEmailDto, { to: { a: 1 } });
      await bad(VerificationLanguageDto, { language: 12 });
    });
    it('suggestions du secteur : liste d\'identifiants bornée à 200', async () => {
      expect((await ok(ImportSuggestionsDto, { itemIds: [1, 2], overrides: { 1: { price: 3 } } })).itemIds).toEqual([1, 2]);
      await bad(ImportSuggestionsDto, {});
      await bad(ImportSuggestionsDto, { itemIds: new Array(201).fill(1) });
      await bad(ImportSuggestionsDto, { itemIds: [1], overrides: 'x' });
    });
  });

  describe('ancienne API /admin/clients', () => {
    it('création : champs connus conservés, rôle et identifiant ignorés', async () => {
      const out = await ok(AdminCreateClientDto, { email: 'a@b.tn', password: 'Secret#2026', name: 'N', companyName: 'S', role: 'admin', id: 1, isActive: true });
      expect(out).toMatchObject({ email: 'a@b.tn', password: 'Secret#2026', name: 'N', companyName: 'S' });
      expect(out).not.toHaveProperty('role');
      expect(out).not.toHaveProperty('id');
      await bad(AdminCreateClientDto, { email: { a: 1 }, password: 'x', name: 'N', companyName: 'S' });
      await bad(AdminCreateClientDto, { email: 'a@b.tn', password: { a: 1 }, name: 'N', companyName: 'S' });
      await bad(AdminCreateClientDto, { email: 'a@b.tn', password: 'x'.repeat(129), name: 'N', companyName: 'S' });
    });
    it('modification : liste fermée (nom, société, téléphone, actif)', async () => {
      const out = await ok(AdminUpdateClientDto, { name: 'Nouveau', isActive: false, role: 'admin', password: 'x' });
      expect(out).toEqual({ name: 'Nouveau', isActive: false });
      await bad(AdminUpdateClientDto, { name: { a: 1 } });
      await bad(AdminUpdateClientDto, { isActive: 'peut-etre' });
    });
  });

  describe('mot de passe : le texte est conservé tel quel (espaces compris)', () => {
    it('refuse les non-textes et les textes vides ou énormes', async () => {
      const out = await ok(ChangePasswordDto, { oldPassword: ' ancien ', newPassword: '  nouveau#2026  ' });
      expect(out).toMatchObject({ oldPassword: ' ancien ', newPassword: '  nouveau#2026  ' });
      for (const body of [{}, { oldPassword: 'x' }, { oldPassword: { a: 1 }, newPassword: 'y' }, { oldPassword: ['x'], newPassword: ['y'] }, { oldPassword: 1, newPassword: 2 }, { oldPassword: '', newPassword: 'y' }, { oldPassword: 'x', newPassword: 'y'.repeat(129) }]) await bad(ChangePasswordDto, body);
    });
  });

  describe('documents, factures (ancienne API), assistant IA, rapports', () => {
    it('TTN : texte ou null, date valide', async () => {
      expect(await ok(TtnDto, { reference: ' TTN-2026-ABC123 ', validatedAt: '2026-05-01' })).toMatchObject({ reference: 'TTN-2026-ABC123' });
      expect(await ok(TtnDto, { reference: null, validatedAt: null })).toMatchObject({ reference: null });
      await bad(TtnDto, { reference: { a: 1 } });
      await bad(TtnDto, { reference: 'x', validatedAt: 'pas-une-date' });
    });
    it('« marquer payée » : mode de règlement texte', async () => {
      expect(await ok(PayInvoiceDto, {})).toEqual({});
      expect((await ok(PayInvoiceDto, { paymentMethod: 'cash' })).paymentMethod).toBe('cash');
      await bad(PayInvoiceDto, { paymentMethod: { a: 1 } });
    });
    it('assistant IA : rôle connu, texte conservé sans rognage, 20 000 caractères au plus', async () => {
      expect((await ok(ChatSaveDto, { role: 'user', content: '  Bonjour  ' })).content).toBe('  Bonjour  ');
      for (const body of [{ role: 'system', content: 'x' }, { role: 'user', content: 5 }, { role: 'user', content: { a: 1 } }, { role: 'user' }, { role: 'user', content: 'x'.repeat(20_001) }, {}]) await bad(ChatSaveDto, body);
    });
    it('rapport enregistré : nom et type texte, contenu libre conservé', async () => {
      const out = await ok(SavedReportDto, { name: 'Ventes', type: 'sales', data: { rows: [1, 2], nested: { a: 1 } } });
      expect(out.data).toEqual({ rows: [1, 2], nested: { a: 1 } });
      for (const body of [{ name: 5, type: 'sales' }, { name: 'R', type: { a: 1 } }, { name: ' ', type: 'sales' }, { name: 'x'.repeat(161), type: 'sales' }, {}]) await bad(SavedReportDto, body);
    });
  });

  describe('caisse', () => {
    it('ouverture : fond de caisse et note (texte) ; la note non texte était un 500', async () => {
      expect(await ok(OpenSessionDto, { openingFloat: '50,5', note: ' Matin ' })).toMatchObject({ openingFloat: 50.5, note: 'Matin' });
      expect(await ok(OpenSessionDto, {})).toEqual({});
      for (const body of [{ note: 123 }, { note: { a: 1 } }, { openingFloat: 'beaucoup' }, { openingFloat: -5 }, { openingFloat: 2e9 }]) await bad(OpenSessionDto, body);
    });
    it('clôture : montant compté obligatoire', async () => {
      expect(await ok(CloseSessionDto, { countedCash: '50,00', note: 'Fin' })).toMatchObject({ countedCash: 50, note: 'Fin' });
      for (const body of [{}, { countedCash: 'x' }, { countedCash: -1 }, { countedCash: 1, note: { a: 1 } }]) await bad(CloseSessionDto, body);
    });
  });

  describe('imports : liste d\'objets, 10 000 lignes au plus', () => {
    it('accepte une liste d\'objets, refuse tout le reste', async () => {
      expect((await ok(ImportClientsDto, { clients: [{ name: 'A' }, { name: 'B', extra: { x: 1 } }] })).clients).toHaveLength(2);
      for (const clients of ['x', { a: 1 }, [1, 'x', null], undefined, null]) await bad(ImportClientsDto, { clients });
      await bad(ImportProductsDto, { products: new Array(MAX_IMPORT_ROWS + 1).fill({}) });
      expect((await ok(ImportProductsDto, { products: new Array(MAX_IMPORT_ROWS).fill({}) })).products).toHaveLength(MAX_IMPORT_ROWS);
    });
  });

  describe('fiche société (PUT /company)', () => {
    it('accepte ce que l\'écran envoie : textes, nombres, taux de TVA, numérotation, logo', async () => {
      const body = { legalName: ' Société Test SARL ', taxId: '1234567X/A/M/000', city: 'Tunis', defaultVatRate: '19', stampDutyEnabled: false, defaultPaymentTermsDays: 45,
        vatRates: [19, 7], numbering: { invoice: 'FA', quote: 'DV' }, shareCapital: 10000, logoDataUrl: 'data:image/png;base64,AAAA', countryCode: 'TN', currency: 'TND' };
      const out = await ok(UpdateCompanyDto, body);
      expect(out).toMatchObject({ legalName: 'Société Test SARL', taxId: '1234567X/A/M/000', defaultVatRate: 19, stampDutyEnabled: false, defaultPaymentTermsDays: 45, vatRates: [19, 7], numbering: { invoice: 'FA', quote: 'DV' }, shareCapital: 10000, countryCode: 'TN' });
    });
    it('efface un champ facultatif (null ou texte vide) mais pas une colonne obligatoire', async () => {
      expect(await ok(UpdateCompanyDto, { tradeName: null, address: '', shareCapital: null })).toMatchObject({ tradeName: null, address: '', shareCapital: null });
      for (const body of [{ legalName: null }, { currency: null }, { defaultVatRate: null }, { stampDutyEnabled: null }, { countryCode: null }]) await bad(UpdateCompanyDto, body);
    });
    it('refuse un objet, une liste ou un nombre absurde à la place d\'un texte ou d\'un montant', async () => {
      for (const body of [{ legalName: { a: 1 } }, { address: ['x'] }, { city: 5 }, { website: true }, { legalName: 'x'.repeat(201) }, { countryCode: 'TUN' }, { currency: 'euro' },
        { defaultVatRate: 150 }, { defaultVatRate: 'abc' }, { defaultVatRate: [] }, { stampDutyAmount: -1 }, { defaultPaymentTermsDays: 1.5 }, { defaultPaymentTermsDays: 99999 },
        { shareCapital: 1e15 }, { numbering: 'FA' }, { numbering: ['FA'] }, { numbering: { invoice: { a: 1 } } }, { numbering: { invoice: 'X'.repeat(11) } },
        { accountMap: { receivables: 5 } }, { accountMap: 'x' }, { stampDutyEnabled: 'peut-etre' }]) await bad(UpdateCompanyDto, body);
    });
    it('ne laisse pas passer le barème de paie ni l\'identifiant : ils se règlent ailleurs', async () => {
      const out = await ok(UpdateCompanyDto, { legalName: 'S', payrollSettings: { cnssEmployeeRate: 'x', brackets: 'y' }, id: 9, userId: 3 });
      expect(out).toEqual({ legalName: 'S' });
    });
    it('plan comptable : table de codes courts, 120 entrées au plus', async () => {
      expect((await ok(UpdateCompanyDto, { accountMap: { receivables: '411', 'expense:transport': '6241' } })).accountMap).toEqual({ receivables: '411', 'expense:transport': '6241' });
      const big: Record<string, string> = {};
      for (let i = 0; i < 121; i++) big[`k${i}`] = '411';
      await bad(UpdateCompanyDto, { accountMap: big });
      // une clé __proto__ imbriquée est retirée par la transformation avant la validation : rien n'est enregistré, rien n'est pollué
      const proto = await ok(UpdateCompanyDto, { accountMap: JSON.parse('{"__proto__":"411"}') });
      expect(Object.keys(proto.accountMap)).toEqual([]);
      expect(({} as Record<string, unknown>)['411']).toBeUndefined();
    });
  });

  describe('plainText : un objet n\'est jamais enregistré comme « [object Object] »', () => {
    it('accepte texte, nombre, booléen, null et absent', () => {
      expect(plainText('abc')).toBe('abc');
      expect(plainText(12)).toBe('12');
      expect(plainText(true)).toBe('true');
      expect(plainText(null)).toBe('');
      expect(plainText(undefined)).toBe('');
    });
    it('refuse un objet, une liste ou une fonction, avec le nom du champ', () => {
      expect(() => plainText({ a: 1 })).toThrow(BadRequestException);
      expect(() => plainText(['x', 'y'], 'Adresse')).toThrow(/Adresse : un texte est attendu/);
      expect(() => plainText(() => 1)).toThrow(/Un texte est attendu/);
    });
  });

  describe('__proto__ et constructor dans un corps à DTO', () => {
    it('sont retirés par la liste blanche : aucune pollution, aucun champ transmis', async () => {
      const raw = '{"reason":"x","__proto__":{"polluted":true,"role":"admin"},"constructor":{"prototype":{"polluted":true}}}';
      const out = await ok(StatusReasonDto, JSON.parse(raw));
      expect(out).toEqual({ reason: 'x' });
      expect(Object.getPrototypeOf(out)).toBe(StatusReasonDto.prototype);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(({} as Record<string, unknown>).role).toBeUndefined();
      expect((out as Record<string, unknown>).polluted).toBeUndefined();
      const out2 = await ok(AdminUpdateClientDto, JSON.parse('{"name":"N","__proto__":{"isAdmin":true}}'));
      expect(out2).toEqual({ name: 'N' });
      expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
    });
  });
});
