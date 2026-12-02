import { Controller, Get, Patch, Param, Body, UseGuards, Request, ForbiddenException, ParseIntPipe } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TransporteurService } from './transporteur.service';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';

/** Compte de connexion du transporteur (jamais l'identifiant d'une société). */
const account = (req: AuthedRequest): number => req.user.actorId ?? req.user.userId;

/**
 * API du TRANSPORTEUR lui-même (rôle « transporteur ») : ses livraisons et ses statistiques. Distinct de `transporteurs`
 * (/transporteurs), qui est la gestion de ses transporteurs par la société. Deux publics, deux jeux de routes : ne pas les fusionner.
 */
@ApiTags('Transporteur')
@ApiBearerAuth()
@Controller('transporteur')
@UseGuards(JwtAuthGuard)
export class TransporteurController {
  constructor(private readonly transporteurService: TransporteurService) {}

  private assertTransporteur(req: AuthedRequest) {
    if (req.user.role !== 'transporteur') throw new ForbiddenException('Accès réservé aux transporteurs.');
  }

  @Get('shipments')
  async getMyShipments(@Request() req: AuthedRequest) {
    this.assertTransporteur(req);
    return this.transporteurService.getMyShipments(account(req));
  }

  @Get('stats')
  async getStats(@Request() req: AuthedRequest) {
    this.assertTransporteur(req);
    return this.transporteurService.getStats(account(req));
  }

  @Patch('shipments/:id/status')
  async updateShipmentStatus(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest, @Body() body: { status: string }) {
    this.assertTransporteur(req);
    return this.transporteurService.updateShipmentStatus(id, account(req), body?.status);
  }
}
