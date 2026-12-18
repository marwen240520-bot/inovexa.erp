import { Allow } from 'class-validator';
import { Text } from '../../common/dto';

/** Rapport enregistré : un nom, un type et le contenu produit par le site (JSON libre, borné en taille par le service). */
export class SavedReportDto {
  @Text({ label: 'Nom du rapport', required: true, max: 160 }) name: string;
  @Text({ label: 'Type de rapport', required: true, max: 40 }) type: string;
  @Allow() data?: unknown;
}
