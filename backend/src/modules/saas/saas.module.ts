import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../../common/audit/audit-log.entity';
import { ProductsModule } from '../products/products.module';
import { PlatformSettings, SupportMessage } from './entities/saas.entity';
import { Sector, SectorCategory, SectorItem, ServiceOffer } from './entities/sector.entity';
import { SaasSettingsService } from './saas-settings.service';
import { AccountService } from './account.service';
import { AccountSetupService } from './account-setup.service';
import { SectorsService } from './sectors.service';
import { AdminGuard } from './admin.guard';
import { AccountController, AccountSetupController, AdminSaasController, PublicController, SuggestionsController } from './saas.controllers';

/**
 * Couche SaaS d'Inovexa ERP — gratuit et 100 % en ligne : inscription en libre-service, secteurs d'activité, modules
 * choisis par le client, administration de la plateforme. Aucun essai à durée limitée, aucun abonnement, aucun paiement.
 * Global : l'authentification (JwtStrategy, AccessGuard) lit l'état du compte à chaque requête.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([User, AuditLog, PlatformSettings, SupportMessage, Sector, SectorCategory, SectorItem, ServiceOffer]),
    ProductsModule,
  ],
  controllers: [PublicController, AccountController, AccountSetupController, SuggestionsController, AdminSaasController],
  providers: [SaasSettingsService, AccountService, AccountSetupService, SectorsService, AdminGuard],
  exports: [SaasSettingsService, AccountService, SectorsService, AdminGuard],
})
export class SaasModule {}
