import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuditService } from '../../common/audit/audit.service';
import { MailService } from '../../common/mail/mail.service';
import { defaultCurrencyFor, isCountryCode, isCurrencyCode } from '../../common/countries';
import { validateTaxId } from '../../common/fiscal';
import { normalizePhone } from '../../common/phone';
import { CompanyService } from '../company/company.service';
import { isDocLang } from '../documents/pdf-labels';
import { AccountService } from './account.service';
import { cleanSetupLang, needsSetup, isProvisionalName } from './account-setup';
import { CORE_MODULES, MODULE_KEYS, effectiveModules, modulesFromList } from './account-access';
import { AccountSetupDto } from './saas.dto';
import { Sector } from './entities/sector.entity';
import { SaasSettingsService } from './saas-settings.service';

/** Valeurs contrôlées, prêtes à être écrites. */
interface CheckedSetup {
  name: string; phone: string; language: string | null; countryCode: string; currency: string;
  companyName: string; legalForm: string | null; taxId: string | null; address: string | null; city: string | null;
  sector: Sector; applyModules: boolean;
  /** Modules choisis à l'étape « Modules » (clés connues, sans doublon) ; null quand la personne n'a rien choisi (ancien envoi). */
  enabledModules: string[] | null;
}

const clean = (v: unknown): string | null => {
  const s = String(v ?? '').trim();
  return s ? s : null;
};

/**
 * Assistant de configuration d'un nouveau compte : profil de la personne, fiche de la société et secteur d'activité, enregistrés
 * ensemble (une seule transaction : tout est pris en compte, ou rien). Les règles d'état sont dans account-setup.ts.
 *
 * Le propriétaire est le seul à le passer, une seule fois. Les contrôles sont les mêmes que ceux de l'ancienne inscription et de
 * Paramètres › Société (pays, devise, téléphone, identifiant fiscal, secteur actif) ; la photo de profil passe par /upload/avatar.
 * Multi-société : tout est lu et écrit au nom du propriétaire authentifié — la base (RLS) ne montre que sa société.
 */
@Injectable()
export class AccountSetupService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly accounts: AccountService,
    private readonly company: CompanyService,
    private readonly settings: SaasSettingsService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  /** Ce que l'assistant affiche : l'état, et les valeurs déjà connues pour préremplir les champs. */
  async view(ownerId: number, opts: { isMember?: boolean } = {}) {
    const owner = await this.accounts.owner(ownerId);
    const company = await this.company.getOrCreate(owner.id);
    return {
      required: !opts.isMember && needsSetup(owner),
      completedAt: owner.setupCompletedAt ?? null,
      profile: {
        // Le nom provisoire tiré de l'email n'est pas proposé : la personne tape son nom (un nom donné par Google est gardé).
        name: isProvisionalName(owner) ? '' : owner.name || '',
        email: owner.email,
        phone: owner.phone ?? '',
        language: owner.language || 'fr',
        avatarUrl: owner.avatar ? `/uploads/avatars/${owner.avatar}` : null,
        signupSource: owner.signupSource,
      },
      company: {
        // La raison sociale provisoire (tirée de l'email à la création de la fiche) n'est pas proposée : seul le nom saisi l'est.
        name: owner.companyName ?? '',
        legalForm: company.legalForm ?? '',
        taxId: company.taxId ?? '',
        address: company.address ?? '',
        city: company.city ?? '',
        countryCode: company.countryCode || 'TN',
        currency: company.currency || 'TND',
      },
      sector: owner.sector ?? null,
    };
  }

  /** Contrôle TOUT avant la moindre écriture : une configuration ne doit pas rester à moitié faite. */
  private async check(dto: AccountSetupDto): Promise<CheckedSetup> {
    const name = String(dto.name ?? '').trim();
    if (name.length < 2) throw new BadRequestException('Indiquez votre nom complet.');
    const companyName = String(dto.companyName ?? '').trim();
    if (companyName.length < 2) throw new BadRequestException('Indiquez le nom de votre société.');

    const countryCode = String(dto.countryCode || 'TN').trim().toUpperCase();
    if (!isCountryCode(countryCode)) throw new BadRequestException('Choisissez le pays de votre société dans la liste.');
    // Une société tunisienne tient ses comptes en dinars ; ailleurs, la devise est celle du pays, modifiable ici.
    let currency = 'TND';
    if (countryCode !== 'TN') {
      currency = String(dto.currency || defaultCurrencyFor(countryCode) || '').trim().toUpperCase();
      if (!isCurrencyCode(currency)) throw new BadRequestException('Choisissez la devise de vos comptes (ex. EUR, USD, MAD).');
    } else if (clean(dto.currency) && String(dto.currency).trim().toUpperCase() !== 'TND') {
      throw new BadRequestException('Une société tunisienne tient ses comptes en dinars tunisiens (TND).');
    }

    // Hors Tunisie, un numéro s'écrit avec son indicatif : 8 chiffres ne se lisent plus comme un numéro tunisien.
    const phone = normalizePhone(dto.phone, { international: countryCode !== 'TN' });
    if (!phone.valid || !phone.normalized) throw new BadRequestException(phone.message || 'Numéro de téléphone requis.');
    const tax = validateTaxId(dto.taxId, { country: countryCode });
    if (!tax.valid) throw new BadRequestException(tax.message);

    const sector = await this.ds.getRepository(Sector).findOne({ where: { code: String(dto.sector ?? '').trim().toLowerCase(), isActive: true } });
    if (!sector) throw new BadRequestException('Choisissez votre secteur d’activité dans la liste.');

    // Modules choisis par la personne : toute clé inconnue refuse l'envoi entier (comme PUT /account/modules), avant la moindre écriture.
    let enabledModules: string[] | null = null;
    if (dto.enabledModules !== undefined) {
      const wanted = Array.from(new Set(dto.enabledModules.map((m) => String(m).trim())));
      const unknown = wanted.filter((m) => !(MODULE_KEYS as readonly string[]).includes(m));
      if (unknown.length) throw new BadRequestException(`Module inconnu : ${unknown.join(', ')}.`);
      enabledModules = wanted;
    }

    return {
      name, phone: phone.normalized, language: dto.language ? cleanSetupLang(dto.language) : null, countryCode, currency,
      companyName, legalForm: clean(dto.legalForm), taxId: tax.normalized || null, address: clean(dto.address), city: clean(dto.city),
      sector, applyModules: dto.applyModules !== false, enabledModules,
    };
  }

  /** Termine la configuration : profil, société et secteur sont enregistrés ensemble, puis le compte est marqué « configuré ». */
  async complete(ownerId: number, dto: AccountSetupDto, actorId: number, ip?: string) {
    const owner = await this.accounts.owner(ownerId);
    if (!needsSetup(owner)) throw new ConflictException('La configuration initiale est déjà terminée : modifiez ces informations dans Paramètres.');
    const input = await this.check(dto);
    // La fiche société existe avant la transaction (créée à l'inscription ; sinon ici) : la création concurrente est gérée par getOrCreate.
    await this.company.getOrCreate(owner.id);
    // Priorité : les modules choisis un à un > les modules conseillés du secteur > rien (la configuration des modules reste telle quelle).
    const modules = input.enabledModules
      ? modulesFromList(input.enabledModules)
      : input.applyModules ? await this.accounts.sectorModules(input.sector.code) : null;
    const now = new Date();

    await this.ds.transaction(async (em) => {
      // Le premier envoi gagne : un second envoi simultané (double clic) trouve la configuration déjà terminée et ne change rien.
      // (TypeORM renvoie [lignes, nombre] pour un UPDATE … RETURNING : on lit les lignes, jamais la longueur du tableau extérieur.)
      const result: unknown[] = await em.query(
        `UPDATE "users" SET "name" = $2, "phone" = $3, "companyName" = $4, "language" = COALESCE($5::varchar, "language"), "sector" = $6,
                "modules" = COALESCE($7::json, "modules"), "setupCompletedAt" = $8::timestamptz
          WHERE "id" = $1 AND "setupCompletedAt" IS NULL AND "role" = 'client' AND "ownerId" IS NULL RETURNING "id"`,
        [owner.id, input.name, input.phone, input.companyName, input.language, input.sector.code, modules ? JSON.stringify(modules) : null, now],
      );
      const claimed = Array.isArray(result[0]) ? (result[0] as unknown[]) : result;
      if (!claimed.length) throw new ConflictException('La configuration initiale est déjà terminée : modifiez ces informations dans Paramètres.');

      const patch: Record<string, unknown> = { legalName: input.companyName, phone: input.phone };
      if (input.legalForm) patch.legalForm = input.legalForm;
      if (input.taxId) patch.taxId = input.taxId;
      if (input.address) patch.address = input.address;
      if (input.city) patch.city = input.city;
      // Société étrangère : ni timbre ni TVA tunisienne par défaut ; elle règle ses taux dans Paramètres › Société.
      // Les documents PDF sortent dans la langue choisie à l'inscription (français, anglais ou espagnol) ; modifiable dans Paramètres › Société.
      if (input.countryCode !== 'TN') {
        Object.assign(patch, { countryCode: input.countryCode, currency: input.currency, stampDutyEnabled: false, defaultVatRate: 0 });
        if (isDocLang(input.language)) patch.documentLanguage = input.language;
      }
      await this.company.update(owner.id, patch, em);
    });

    void this.audit.record({
      userId: owner.id, actorId, actorEmail: owner.email, action: 'setup_completed', entity: 'account', entityId: owner.id, ip: ip || null, status: 200,
      details: {
        sector: input.sector.code, applyModules: input.applyModules, country: input.countryCode, currency: input.currency, language: input.language,
        // Modules ouverts à la fin de l'assistant (hors modules de base) : de quoi comprendre plus tard pourquoi un module est fermé.
        modules: input.enabledModules ? input.enabledModules.filter((m) => !CORE_MODULES.includes(m)) : undefined,
      },
    });
    const platform = await this.settings.get();
    if (platform.supportEmail) {
      void this.mail.trySend({
        to: platform.supportEmail, subject: `Compte configuré — ${input.companyName}`,
        text: `${input.name} <${owner.email}> a terminé la configuration du compte « ${input.companyName} » (secteur : ${input.sector.code}, pays : ${input.countryCode}, téléphone : ${input.phone}).`,
      });
    }

    const fresh = await this.accounts.owner(owner.id);
    return {
      success: true,
      completedAt: fresh.setupCompletedAt,
      // Ce que le navigateur garde de la session (nom affiché, société, secteur, modules ouverts).
      user: { id: fresh.id, email: fresh.email, name: fresh.name, companyName: fresh.companyName, sector: fresh.sector ?? null, modules: effectiveModules(fresh.modules), language: fresh.language },
      account: this.accounts.view(fresh, platform),
    };
  }
}
