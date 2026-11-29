import { Controller, Get, Post, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { IaService } from './ia.service';
import { PermissionsService } from '../auth/permissions.service';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
@ApiTags('Assistant IA')
@ApiBearerAuth()
@Controller('ia')
@UseGuards(JwtAuthGuard)
export class IaController {
  constructor(private readonly iaService: IaService, private readonly permissions: PermissionsService) {}

  @Get('chat/history')
  async getChatHistory(@Request() req: any) {
    // Conversation personnelle : chacun relit la sienne. Les messages d'avant (sans auteur) ne reviennent qu'au propriétaire.
    return this.iaService.getChatHistory(req.user.userId, req.user.actorId ?? req.user.userId, this.permissions.isOwnerLike(req.user.role, !!req.user.isTeamMember));
  }

  @Post('chat/save')
  async saveChatMessage(@Request() req: any, @Body() body: { role: string; content: string }) {
    return this.iaService.saveChatMessage(req.user.userId, req.user.actorId ?? req.user.userId, body?.role, body?.content);
  }

  @Get('alerts')
  async getAlerts(@Request() req: any) {
    const can = (p: string) => this.permissions.allows(req.user, p);
    return this.iaService.getAlerts(req.user.userId, { stock: can('stock:view') || can('products:view'), orders: can('orders:view'), invoices: can('documents:view') });
  }

  @Get('stats/compare')
  async getComparisonStats(@Request() req: any) {
    return this.iaService.getComparisonStats(req.user.userId);
  }

  @Get('export/analytics')
  async exportAnalytics(@Request() req: any) {
    return this.iaService.exportAnalytics(req.user.userId);
  }

  @Get('predictions')
  async getPredictions(@Request() req: any) {
    return this.iaService.getPredictions(req.user.userId);
  }

  @Get('forecast')
  async getForecast(@Request() req: any, @Query('period') period?: string, @Query('scenario') scenario?: string) {
    return this.iaService.getForecast(req.user.userId, period, scenario);
  }
}
