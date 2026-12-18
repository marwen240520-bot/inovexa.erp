import { IsOptional } from 'class-validator';
import { Text } from '../../common/dto';

/** « Marquer payée » (ancienne API) : mode de règlement facultatif ; sa valeur est normalisée par le service. */
export class PayInvoiceDto {
  @IsOptional() @Text({ label: 'Mode de paiement', max: 40 }) paymentMethod?: string;
}
