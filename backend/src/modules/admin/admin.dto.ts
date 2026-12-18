import { IsOptional } from 'class-validator';
import { Flag, Secret, Text } from '../../common/dto';

/** Création d'un compte client par l'administrateur (ancienne API /admin/clients, toujours utilisée par les scripts). */
export class AdminCreateClientDto {
  @Text({ label: 'Email', required: true, max: 160 }) email: string;
  @Secret('Mot de passe') password: string;
  @Text({ label: 'Nom', required: true, max: 160 }) name: string;
  @Text({ label: 'Société', required: true, max: 160 }) companyName: string;
  @IsOptional() @Text({ label: 'Téléphone', max: 40 }) phone?: string;
  @IsOptional() @Text({ label: 'Secteur', max: 60 }) sector?: string;
  @IsOptional() @Flag('Données de démonstration') seedDemoData?: boolean;
}

export class AdminUpdateClientDto {
  @IsOptional() @Text({ label: 'Nom', max: 160 }) name?: string;
  @IsOptional() @Text({ label: 'Société', max: 160 }) companyName?: string;
  @IsOptional() @Text({ label: 'Téléphone', max: 40 }) phone?: string;
  @IsOptional() @Flag('Actif') isActive?: boolean;
}
