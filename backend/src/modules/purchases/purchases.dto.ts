import { IsOptional } from 'class-validator';
import { Amount, OneOf, Text } from '../../common/dto';

/** pending / delivered / cancelled : ceux du site ; ordered / received : ceux des imports. */
export const PURCHASE_STATUSES = ['pending', 'ordered', 'delivered', 'received', 'cancelled'] as const;

/**
 * Enregistrement d'un achat : SEULS ces champs peuvent venir du client (liste blanche). Le reste — total, nom du produit,
 * séance de caisse, numéro de ticket, document lié, dates — est calculé ou rattaché par le serveur.
 */
export class CreatePurchaseDto {
  @Amount({ label: 'Produit', int: true, min: 1, max: 2_147_483_647 }) productId: number;
  @Amount({ label: 'Quantité', min: 0.001, max: 99_999_999_999.999 }) quantity: number;
  @IsOptional() @Amount({ label: 'Prix unitaire' }) unitPrice?: number;
  @IsOptional() @Text({ label: 'Fournisseur', max: 160 }) supplierName?: string;
  @IsOptional() @OneOf(PURCHASE_STATUSES, 'Statut') status?: string;
  @IsOptional() @Text({ label: 'Moyen de paiement', max: 30 }) paymentMethod?: string;
}

export class PurchaseStatusDto {
  @OneOf(PURCHASE_STATUSES, 'Statut') status: string;
}
