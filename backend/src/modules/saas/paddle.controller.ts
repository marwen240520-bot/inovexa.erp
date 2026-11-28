import { Controller, ForbiddenException, Headers, HttpCode, Post, Req, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PaddleBillingService } from './paddle-billing.service';

const actorId = (req: any): number => req.user.actorId ?? req.user.userId;

/**
 * Notification de Paddle (serveur à serveur) : POST signé par l'en-tête Paddle-Signature (HMAC-SHA256 du corps brut avec
 * la clé secrète de la destination). Sans signature valide, rien n'est lu ni enregistré. C'est la seule route qui peut
 * ouvrir ou prolonger un abonnement payé par Paddle. Réponse 200 = notification prise en compte (ou déjà traitée) ;
 * toute autre réponse fait renvoyer la notification par Paddle.
 */
@ApiTags('Site public')
@Controller('public/payments/paddle')
export class PaddleWebhookController {
  constructor(private readonly paddle: PaddleBillingService) {}

  @Post('webhook')
  @HttpCode(200)
  // Toutes les notifications viennent des mêmes adresses de Paddle : la limite est large, la signature fait le tri.
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({ summary: 'Notification Paddle Billing, signée Paddle-Signature (transaction.*, subscription.*, adjustment.*)' })
  webhook(@Req() req: any, @Headers('paddle-signature') signature: string) {
    // Corps brut conservé par main.ts pour cette route : la signature porte sur les octets reçus, pas sur le JSON relu.
    return this.paddle.receive(Buffer.isBuffer(req.rawBody) ? req.rawBody : undefined, signature);
  }
}

/** Renouvellement automatique (Paddle) du compte connecté : espace client, arrêt et reprise du renouvellement. */
@ApiTags('Abonnement')
@ApiBearerAuth()
@Controller('billing')
@UseGuards(JwtAuthGuard)
export class PaddleBillingController {
  constructor(private readonly paddle: PaddleBillingService) {}

  private assertOwner(req: any) {
    if (req.user.isTeamMember || req.user.role !== 'client') throw new ForbiddenException('Seul le propriétaire du compte gère l’abonnement.');
  }

  @Post('portal')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Lien vers l’espace client Paddle : moyen de paiement, factures, résiliation' })
  portal(@Request() req: any) {
    this.assertOwner(req);
    return this.paddle.portal(req.user.userId);
  }

  @Post('renewal/resume')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Annule une résiliation programmée : le renouvellement automatique reprend' })
  resume(@Request() req: any) {
    this.assertOwner(req);
    return this.paddle.resumeRenewal(req.user.userId, actorId(req));
  }
}
