import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { OneOf, Text } from '../../common/dto';

/** Message de la conversation avec l'assistant, enregistré dans l'historique de la personne connectée. Le texte est conservé tel quel (pas de rognage). */
export class ChatSaveDto {
  @IsIn(['user', 'assistant'], { message: 'Rôle invalide (user ou assistant).' }) role: 'user' | 'assistant';
  @IsString({ message: 'Message : texte attendu.' }) @MaxLength(20_000, { message: 'Message trop long (20 000 caractères maximum).' }) content: string;
}

export const FORECAST_SCENARIOS = ['normal', 'optimistic', 'pessimistic'] as const;

/** Paramètres de GET /ia/forecast : le scénario est une liste fermée (un scénario inconnu était traité comme « normal » mais renvoyé tel quel). */
export class ForecastQuery {
  @IsOptional() @OneOf(FORECAST_SCENARIOS, 'Scénario') scenario?: string;
  @IsOptional() @Text({ label: 'Période', max: 20 }) period?: string;
}
