import { IsOptional } from 'class-validator';
import { Amount, DateLike, Text } from './dto';

/**
 * Paramètres d'URL (?from=&to=&limit=…) des listes et rapports.
 *
 * Avant : `@Query() q: any` — aucune vérification, chaque contrôleur relisait `q.xxx` et convertissait à la main.
 * Maintenant : un DTO par famille de routes. Le pipe global RETIRE les paramètres non déclarés ici : un paramètre lu
 * par un contrôleur DOIT donc figurer dans son DTO (les tests e2e « integrity » et « validation-matrix » le vérifient).
 * Les valeurs sont les mêmes qu'avant : une date vide ou un nombre absent reste « non filtré », seules les valeurs
 * illisibles (date « zzz », limite « abc ») sont désormais refusées en 400 avec un message clair.
 */
const COUNT = { int: true, min: 0, max: 1_000_000_000 } as const;

export class DateRangeQuery {
  @IsOptional() @DateLike('Date de début') from?: string;
  @IsOptional() @DateLike('Date de fin') to?: string;
}

/** Journal comptable. */
export class JournalQuery extends DateRangeQuery {
  @IsOptional() @Text({ label: 'Journal', max: 20 }) journal?: string;
  @IsOptional() @Amount({ label: 'limit', ...COUNT }) limit?: number;
  @IsOptional() @Amount({ label: 'offset', ...COUNT }) offset?: number;
}

/** Export Excel de la comptabilité. */
export class AccountingExportQuery extends DateRangeQuery {
  @IsOptional() @Text({ label: 'Compte', max: 20 }) account?: string;
  @IsOptional() @Text({ label: 'Journal', max: 20 }) journal?: string;
}

/** Lignes de relevé bancaire. */
export class BankLinesQuery extends DateRangeQuery {
  @IsOptional() @Amount({ label: 'Compte bancaire', int: true, min: 0, max: 2_147_483_647 }) bankAccountId?: number;
  @IsOptional() @Text({ label: 'Statut', max: 30 }) status?: string;
  @IsOptional() @Amount({ label: 'limit', ...COUNT }) limit?: number;
}

/** Export Excel des rapports de gestion. */
export class ReportExportQuery extends DateRangeQuery {
  @IsOptional() @DateLike('Au (situation)') asOf?: string;
}

/** Journal des règlements. */
export class PaymentsListQuery extends DateRangeQuery {
  @IsOptional() @Amount({ label: 'Document', int: true, min: 0, max: 2_147_483_647 }) documentId?: number;
  @IsOptional() @Text({ label: 'Type de tiers', max: 20 }) partyType?: string;
  @IsOptional() @Text({ label: 'Moyen de paiement', max: 30 }) method?: string;
  @IsOptional() @Amount({ label: 'limit', ...COUNT }) limit?: number;
}

/** Liste des documents (devis, commandes, factures, avoirs…). */
export class DocumentListQuery extends DateRangeQuery {
  @IsOptional() @Text({ label: 'Type', max: 40 }) type?: string;
  @IsOptional() @Text({ label: 'Statut', max: 30 }) status?: string;
  @IsOptional() @Text({ label: 'Statut de paiement', max: 30 }) paymentStatus?: string;
  @IsOptional() @Amount({ label: 'Tiers', int: true, min: 0, max: 2_147_483_647 }) partyId?: number;
  @IsOptional() @Text({ label: 'Recherche', max: 100 }) search?: string;
  @IsOptional() @Text({ label: 'En retard', max: 5 }) overdue?: string;
  @IsOptional() @Amount({ label: 'limit', ...COUNT }) limit?: number;
  @IsOptional() @Amount({ label: 'offset', ...COUNT }) offset?: number;
}

/** Rendez-vous d'une période. */
export class AppointmentsQuery extends DateRangeQuery {
  @IsOptional() @Text({ label: 'Statut', max: 30 }) status?: string;
  @IsOptional() @Text({ label: 'Ressource', max: 120 }) resource?: string;
  @IsOptional() @Text({ label: 'Recherche', max: 100 }) q?: string;
}

/** Interactions CRM d'un tiers. */
export class InteractionsQuery {
  @IsOptional() @Text({ label: 'Type de tiers', max: 20 }) partyType?: string;
  @IsOptional() @Amount({ label: 'Tiers', int: true, min: 0, max: 2_147_483_647 }) partyId?: number;
  @IsOptional() @Text({ label: 'Nature', max: 30 }) kind?: string;
  @IsOptional() @Amount({ label: 'limit', ...COUNT }) limit?: number;
}

/** Demandes de congé. */
export class LeavesQuery extends DateRangeQuery {
  @IsOptional() @Amount({ label: 'Salarié', int: true, min: 0, max: 2_147_483_647 }) employeeId?: number;
  @IsOptional() @Text({ label: 'Statut', max: 30 }) status?: string;
}

/** Comptes clients de la plateforme (espace administrateur). */
export class AccountsQuery {
  @IsOptional() @Text({ label: 'Recherche', max: 100 }) q?: string;
  @IsOptional() @Text({ label: 'Statut', max: 30 }) status?: string;
  @IsOptional() @Text({ label: 'Secteur', max: 60 }) sector?: string;
  @IsOptional() @Text({ label: 'Origine', max: 30 }) source?: string;
  @IsOptional() @Text({ label: 'Tri', max: 30 }) sort?: string;
  @IsOptional() @Amount({ label: 'limit', ...COUNT }) limit?: number;
  @IsOptional() @Amount({ label: 'offset', ...COUNT }) offset?: number;
}

/** Journal d'audit de la plateforme. */
export class AuditLogQuery extends DateRangeQuery {
  @IsOptional() @Text({ label: 'Action', max: 60 }) action?: string;
  @IsOptional() @Amount({ label: 'Utilisateur', int: true, min: 0, max: 2_147_483_647 }) userId?: number;
  @IsOptional() @Amount({ label: 'limit', ...COUNT }) limit?: number;
  @IsOptional() @Amount({ label: 'offset', ...COUNT }) offset?: number;
}
