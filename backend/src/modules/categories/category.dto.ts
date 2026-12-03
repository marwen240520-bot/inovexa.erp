import { IsOptional } from 'class-validator';
import { Text } from '../../common/dto';

/**
 * Création et modification d'une catégorie : SEULS ces champs peuvent venir du client (liste blanche : tout autre champ
 * envoyé — id, userId, dates… — est retiré par le ValidationPipe avant d'atteindre le service).
 */
export class CategoryDto {
  /** Obligatoire à la création : le service répond 409 avec un message clair s'il manque. */
  @IsOptional() @Text({ label: 'Nom', max: 255 }) name?: string;
  @IsOptional() @Text({ label: 'Description', max: 2000 }) description?: string | null;
}
