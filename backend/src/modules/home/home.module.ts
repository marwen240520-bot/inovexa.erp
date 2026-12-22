import { Module } from '@nestjs/common';
import { PermissionsService } from '../auth/permissions.service';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';

/** Accueil : indicateurs par module ouvert et activité récente (lecture seule, aucune table propre). */
@Module({
  controllers: [HomeController],
  providers: [HomeService, PermissionsService],
})
export class HomeModule {}
