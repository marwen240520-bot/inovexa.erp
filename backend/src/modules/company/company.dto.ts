import { Allow, IsOptional, ValidateIf } from 'class-validator';
import { Amount, Flag, StringMap, Text } from '../../common/dto';

/** Colonne NOT NULL : peut être absente (undefined), jamais null. */
const NotNull = () => ValidateIf((_o, v) => v !== undefined);

/**
 * Corps de `PUT /company`. Le DTO garantit le TYPE et la LONGUEUR de chaque champ (un objet ou une liste n'est plus enregistré
 * comme texte, un nombre absurde est refusé en 400) ; les règles métier (identifiant fiscal du pays, devise, TVA, logo, préfixes de
 * numérotation…) restent dans `CompanyService.update`, avec leurs messages.
 *
 * Volontairement ABSENT de ce DTO : `payrollSettings`. Le barème de paie se règle par `PUT /hr/payroll/settings` (validé champ par
 * champ) ; l'écrire par ici contournait cette validation et pouvait fausser tous les bulletins. L'écran Société ne l'a jamais envoyé.
 */
export class UpdateCompanyDto {
  @NotNull() @Text({ label: 'Raison sociale', max: 200 }) legalName?: string;
  @IsOptional() @Text({ label: 'Nom commercial', max: 200 }) tradeName?: string | null;
  @IsOptional() @Text({ label: 'Forme juridique', max: 60 }) legalForm?: string | null;
  @IsOptional() @Text({ label: 'Identifiant fiscal', max: 40 }) taxId?: string | null;
  @IsOptional() @Text({ label: 'Registre du commerce', max: 60 }) tradeRegister?: string | null;
  @IsOptional() @Text({ label: 'N° de sécurité sociale', max: 40 }) cnssNumber?: string | null;
  @IsOptional() @Amount({ label: 'Capital social', max: 9_999_999_999_999 }) shareCapital?: number | null;
  @IsOptional() @Text({ label: 'Adresse', max: 300 }) address?: string | null;
  @IsOptional() @Text({ label: 'Ville', max: 80 }) city?: string | null;
  @IsOptional() @Text({ label: 'Code postal', max: 20 }) postalCode?: string | null;
  @NotNull() @Text({ label: 'Pays', max: 80 }) country?: string;
  @NotNull() @Text({ label: 'Code pays', max: 2 }) countryCode?: string;
  @IsOptional() @Text({ label: 'Téléphone', max: 40 }) phone?: string | null;
  @IsOptional() @Text({ label: 'Email', max: 160 }) email?: string | null;
  @IsOptional() @Text({ label: 'Site web', max: 160 }) website?: string | null;
  // 2 millions de caractères au plus ici ; la taille réelle du logo est jugée par le service (600 000) avec son message.
  @IsOptional() @Text({ label: 'Logo', max: 2_000_000 }) logoDataUrl?: string | null;
  @IsOptional() @Text({ label: 'Banque', max: 120 }) bankName?: string | null;
  @IsOptional() @Text({ label: 'Compte bancaire', max: 60 }) bankAccount?: string | null;
  @NotNull() @Text({ label: 'Devise', max: 3 }) currency?: string;
  /** fr, en ou es : contrôlé par `CompanyService.update` (message propre). */
  @NotNull() @Text({ label: 'Langue des documents', max: 2 }) documentLanguage?: string;
  /** Nom IANA (« Africa/Tunis ») ou vide / null = « automatique » (fuseau du pays) : contrôlé par `CompanyService.update` (message propre). */
  @IsOptional() @Text({ label: 'Fuseau horaire', max: 64 }) timezone?: string | null;
  @NotNull() @Amount({ label: 'Taux de TVA par défaut', max: 100 }) defaultVatRate?: number;
  /** Liste de taux (ou texte « 19, 7, 13 ») : lue et contrôlée par `parseVatRates` dans le service. */
  @Allow() vatRates?: unknown;
  @NotNull() @Flag('Droit de timbre') stampDutyEnabled?: boolean;
  @NotNull() @Amount({ label: 'Montant du droit de timbre', max: 99_999 }) stampDutyAmount?: number;
  @NotNull() @Text({ label: 'Barème du timbre', max: 20 }) stampScale?: string;
  @NotNull() @Amount({ label: 'Seuil de retenue à la source', max: 99_999_999_999 }) withholdingThreshold?: number;
  @NotNull() @Amount({ label: 'Délai de paiement (jours)', int: true, max: 3650 }) defaultPaymentTermsDays?: number;
  @NotNull() @Amount({ label: 'Validité des devis (jours)', int: true, max: 3650 }) quoteValidityDays?: number;
  @IsOptional() @StringMap('Numérotation', { maxKeys: 40, valueMax: 10 }) numbering?: Record<string, string> | null;
  /** Comptes comptables par rôle (« receivables », « expense:transport »…) : codes de 1 à 20 caractères. */
  @IsOptional() @StringMap('Comptes comptables', { maxKeys: 120, valueMax: 20 }) accountMap?: Record<string, string> | null;
  @IsOptional() @Text({ label: 'Pied de facture', max: 4000 }) invoiceFooter?: string | null;
  @IsOptional() @Text({ label: 'Notes par défaut', max: 4000 }) defaultNotes?: string | null;
}
