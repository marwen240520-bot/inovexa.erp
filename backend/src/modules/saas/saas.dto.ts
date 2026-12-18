import { ArrayMaxSize, IsArray, IsObject, IsOptional } from 'class-validator';
import { Flag, FlagMap, StringList, Text } from '../../common/dto';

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
