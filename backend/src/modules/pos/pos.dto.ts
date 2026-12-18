import { IsOptional } from 'class-validator';
import { Amount, Text } from '../../common/dto';

/** Ouverture de caisse : fond de caisse et note facultatifs (la note est tronquée à 300 caractères par le service). */
export class OpenSessionDto {
  @IsOptional() @Amount({ label: 'Fond de caisse', max: 1_000_000_000 }) openingFloat?: number;
  @IsOptional() @Text({ label: 'Note', max: 2000 }) note?: string;
}

/** Clôture de caisse : espèces comptées (obligatoire) et note facultative. */
export class CloseSessionDto {
  @Amount({ label: 'Montant compté', max: 1_000_000_000 }) countedCash: number;
  @IsOptional() @Text({ label: 'Note', max: 2000 }) note?: string;
}
