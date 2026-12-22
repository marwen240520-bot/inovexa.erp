import { ArrayMaxSize, IsArray, IsIn, IsObject, IsOptional } from 'class-validator';
import { Flag, FlagMap, StringList, Text } from '../../common/dto';
import { StrictFields } from '../../common/validation';
import { SETUP_LANGS } from './account-setup';

/** Modules que le propriétaire ouvre : { modules: ['stock', 'hr'] } (liste de noms, comme l'envoie le site). Les noms connus sont contrôlés par le service. */
export class SetModulesDto {
  @StringList('Modules') modules: string[];
}

/** Ancienne API /admin/clients/:id/modules : { modules: { stock: true, hr: false } } (seules les clés connues sont retenues par le service). */
export class AdminModulesDto {
  @FlagMap('Modules') modules: Record<string, boolean>;
}

export class SetSectorDto {
  @Text({ label: 'Secteur', required: true, max: 60 }) sector: string;
  @IsOptional() @Flag('Reprendre les modules conseillés') applyModules?: boolean;
}

/**
 * Configuration initiale du compte (POST /account/setup) : profil, société, secteur et modules, enregistrés ensemble. La liste des champs
 * est FERMÉE (un champ en trop est refusé) : « role », « modules » (objet) ou l'état de la configuration ne passent jamais par ici ;
 * les modules s'envoient comme liste de clés dans `enabledModules`. La photo de
 * profil s'envoie avant, par POST /upload/avatar. Les formats (téléphone, identifiant fiscal, pays, devise) sont contrôlés par le service.
 */
@StrictFields()
export class AccountSetupDto {
  // Profil
  @Text({ label: 'Nom', required: true, max: 120 }) name: string;
  @Text({ label: 'Téléphone', required: true, max: 40 }) phone: string;
  @IsOptional() @IsIn([...SETUP_LANGS], { message: 'Langue : fr, en ou es.' }) language?: string;
  /** Pays de la société (ISO 3166-1 alpha-2). Défaut : TN. */
  @IsOptional() @Text({ label: 'Pays', max: 2 }) countryCode?: string;
  /** Devise des comptes (ISO 4217). Toujours TND pour une société tunisienne ; sinon celle du pays par défaut. */
  @IsOptional() @Text({ label: 'Devise', max: 3 }) currency?: string;
  // Société
  @Text({ label: 'Nom de la société', required: true, max: 160 }) companyName: string;
  @IsOptional() @Text({ label: 'Forme juridique', max: 60 }) legalForm?: string;
  @IsOptional() @Text({ label: 'Identifiant fiscal', max: 40 }) taxId?: string;
  @IsOptional() @Text({ label: 'Adresse', max: 300 }) address?: string;
  @IsOptional() @Text({ label: 'Ville', max: 80 }) city?: string;
  // Secteur
  @Text({ label: 'Secteur', required: true, max: 60 }) sector: string;
  /** Reprendre les modules conseillés pour ce secteur (défaut : oui). Ignoré quand `enabledModules` est présent. */
  @IsOptional() @Flag('Reprendre les modules conseillés') applyModules?: boolean;
  /**
   * Modules choisis par la personne à l'étape « Modules » de l'assistant : liste de clés (['sales', 'stock', …]). Seuls les modules
   * cochés sont ouverts ; tableau de bord, profil et paramètres le restent toujours. Il l'emporte sur `applyModules`. Les clés sont
   * contrôlées par le service (clé inconnue : 400, rien n'est écrit). Le champ `modules` (objet) reste refusé : seule cette liste passe.
   */
  @IsOptional() @StringList('Modules') enabledModules?: string[];
}

/** Suspension ou fermeture d'un compte : motif facultatif (le service garde 200 caractères). */
export class StatusReasonDto {
  @IsOptional() @Text({ label: 'Motif', max: 500 }) reason?: string;
}

export class VerificationLanguageDto {
  @IsOptional() @Text({ label: 'Langue', max: 10 }) language?: string;
}

/** Réglages de la plateforme. null efface une valeur ; le format de l'email est contrôlé par le service. */
export class PlatformSettingsDto {
  @IsOptional() @Flag('Vérification de l’email') requireEmailVerification?: boolean;
  @IsOptional() @Text({ label: 'Email de support', max: 160 }) supportEmail?: string | null;
  @IsOptional() @Text({ label: 'Téléphone de support', max: 40 }) supportPhone?: string | null;
  @IsOptional() @Text({ label: 'WhatsApp de support', max: 40 }) supportWhatsapp?: string | null;
}

/** Suggestions du secteur à copier dans les produits : identifiants choisis (200 au plus) et prix modifiés à l'import. */
export class ImportSuggestionsDto {
  @IsArray({ message: 'Choisissez au moins une suggestion.' }) @ArrayMaxSize(200, { message: '200 suggestions au maximum par import.' }) itemIds: unknown[];
  @IsOptional() @IsObject({ message: 'overrides : objet attendu.' }) overrides?: Record<string, { price?: number }>;
}

/** Email de test envoyé depuis la maintenance : destinataire (par défaut l'administrateur) et langue facultatifs. */
export class TestEmailDto {
  @IsOptional() @Text({ label: 'Destinataire', max: 190 }) to?: string;
  @IsOptional() @Text({ label: 'Langue', max: 10 }) language?: string;
}
