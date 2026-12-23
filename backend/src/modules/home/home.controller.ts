import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import type { AuthedRequest } from '../../common/authed-request';
import { OneOf } from '../../common/dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ACTIVITY_PERIODS, ActivityPeriod, HomeService } from './home.service';

export class ActivityQuery {
  @IsOptional() @OneOf(ACTIVITY_PERIODS, 'Période') period?: ActivityPeriod;
}

/**
 * Page d'accueil (tableau de bord unique). Ouverte à tout membre connecté : le service ne renvoie que les indicateurs des
 * modules OUVERTS pour la société que la personne a le droit de lire (voir HomeService). Le premier segment « home » n'est
 * volontairement pas une ressource protégée du garde global : le droit se vérifie indicateur par indicateur.
 */
@ApiTags('Accueil')
@ApiBearerAuth()
@Controller('home')
@UseGuards(JwtAuthGuard)
export class HomeController {
  constructor(private readonly service: HomeService) {}

  /** Indicateurs de chaque module ouvert (au moins un par page), avec le mois précédent pour l'évolution. */
  @Get('overview')
  overview(@Request() req: AuthedRequest) {
    return this.service.overview(req.user);
  }

  /** Un graphique au moins par module ouvert (barres, anneau, segments, classement, avancement) : points déjà agrégés par le serveur. */
  @Get('charts')
  charts(@Request() req: AuthedRequest) {
    return this.service.charts(req.user);
  }

  /** Ventes et achats par période, meilleurs produits et clients, dernières pièces. */
  @Get('activity')
  activity(@Request() req: AuthedRequest, @Query() query: ActivityQuery) {
    return this.service.activity(req.user, query.period ?? 'month');
  }
}
