import type { Response } from 'express';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Request, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SectorToolsService } from './sector-modules.tools.service';
import { ManufacturingService } from './manufacturing.service';
import { ListQuery, SectorModulesService } from './sector-modules.service';
import { DateRangeQuery } from '../../common/query-dtos';

/**
 * Modules métier du secteur de la société (« Inovexa ERP Industrie », « Inovexa ERP Commerce »…).
 * Droits : ressource « sector » au garde global (la méthode HTTP décide de l'action), PUIS par module et par action dans le service
 * (finance, rémunérations, données personnelles : voir sector-modules.access.ts). DELETE archive ; rien n'est supprimé.
 */
@ApiTags('Modules métier par secteur')
@ApiBearerAuth()
@Controller('sector')
@UseGuards(JwtAuthGuard)
export class SectorModulesController {
  constructor(private readonly service: SectorModulesService, private readonly manufacturing: ManufacturingService, private readonly tools: SectorToolsService) {}

  /** Modules, champs et statuts du secteur de la société. */
  @Get('pack')
  pack(@Request() req: AuthedRequest) { return this.service.definitions(req.user); }

  /** Sélecteur : fiches du cœur (clients, fournisseurs, produits, employés) que la personne peut lire. */
  @Get('lookup/:kind')
  lookup(@Request() req: AuthedRequest, @Param('kind') kind: string, @Query('q') q?: string) { return this.service.lookup(req.user, kind, q); }

  /** Tableau de bord du secteur. */
  @Get('dashboard')
  dashboard(@Request() req: AuthedRequest) { return this.service.dashboard(req.user, req.user.modules); }

  /** Alertes : échéances dépassées ou proches, stock du socle. */
  @Get('alerts')
  alerts(@Request() req: AuthedRequest) { return this.service.alerts(req.user, req.user.modules); }

  /** Export Excel d'un module (mêmes filtres et mêmes droits que la liste). */
  @Get('records/:module/export')
  async export(@Request() req: AuthedRequest, @Param('module') module: string, @Query() query: ListQuery & { lang?: string }, @Res() res: Response) {
    const out = await this.service.exportXlsx(req.user, module, query);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${out.filename}"`,
      'Content-Length': String(out.buffer.length),
      'Cache-Control': 'private, no-store',
    });
    res.end(out.buffer);
  }

  @Get('records/:module')
  list(@Request() req: AuthedRequest, @Param('module') module: string, @Query() query: ListQuery) { return this.service.list(req.user, module, query); }

  @Post('records/:module')
  create(@Request() req: AuthedRequest, @Param('module') module: string, @Body() body: unknown) { return this.service.create(req.user, module, body); }

  @Put('records/:module/:id')
  update(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.service.update(req.user, module, id, body);
  }

  @Delete('records/:module/:id')
  remove(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.remove(req.user, module, id);
  }

  /** Restaure un enregistrement archivé. */
  @Post('records/:module/:id/restore') @HttpCode(200)
  restore(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.restore(req.user, module, id);
  }

  /** Crée un BROUILLON de facture (module Documents) à partir de l'enregistrement. */
  @Post('records/:module/:id/invoice') @HttpCode(200)
  invoice(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.invoice(req.user, module, id);
  }

  /** Disponibilité des chambres sur une période (hôtellerie). */
  @Get('availability')
  availability(@Request() req: AuthedRequest, @Query() query: DateRangeQuery) { return this.tools.availability(req.user, query); }

  /** Fiche PDF d'un enregistrement. */
  @Get('records/:module/:id/pdf')
  async pdf(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number, @Query('lang') lang: string | undefined, @Res() res: Response) {
    const out = await this.tools.pdf(req.user, module, id, lang);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${out.filename}"`, 'Content-Length': String(out.buffer.length), 'Cache-Control': 'private, no-store' });
    res.end(out.buffer);
  }

  /** Génère les loyers à venir d'un bail (rejouable sans doublon). */
  @Post('records/:module/:id/schedule') @HttpCode(200)
  schedule(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) { return this.tools.scheduleRent(req.user, module, id, body); }

  /** Composants d'une nomenclature (produits du stock × quantités). */
  @Get('records/:module/:id/lines')
  lines(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number) {
    return this.manufacturing.lines(req.user, module, id);
  }

  @Put('records/:module/:id/lines')
  setLines(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.manufacturing.setLines(req.user, module, id, body);
  }

  /** Mouvemente le stock une seule fois (réception, retour, perte, périmé retiré). */
  @Post('records/:module/:id/stock') @HttpCode(200)
  stock(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.manufacturing.postStock(req.user, module, id, body);
  }

  /** Vente de plats : sort du stock les ingrédients de la fiche technique. */
  @Post('records/:module/:id/serve') @HttpCode(200)
  serve(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.manufacturing.serve(req.user, module, id, body);
  }

  /** BTP : budget, métrés et situations par chantier. */
  @Get('construction/budget')
  budget(@Request() req: AuthedRequest) { return this.tools.budgetSummary(req.user); }

  /** Agroalimentaire : traçabilité d'un lot (apports → transformation → export). */
  @Get('trace')
  trace(@Request() req: AuthedRequest, @Query('lot') lot: string) { return this.tools.trace(req.user, lot); }

  /** Textile : besoins en matières d'un ordre de production d'après la nomenclature du modèle. */
  @Get('records/:module/:id/needs')
  needs(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number) { return this.manufacturing.needs(req.user, module, id); }

  /** Rapprochement : enregistrements facturés ↔ brouillons/factures de Documents. */
  @Get('reconciliation')
  reconciliation(@Request() req: AuthedRequest) { return this.tools.reconciliation(req.user); }

  /** Termine un ordre de fabrication : sort les matières, entre le produit fini (une seule fois). */
  @Post('records/:module/:id/complete') @HttpCode(200)
  complete(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.manufacturing.complete(req.user, module, id, body);
  }

  /** Historique des changements d'un enregistrement. */
  @Get('records/:module/:id/history')
  history(@Request() req: AuthedRequest, @Param('module') module: string, @Param('id', ParseIntPipe) id: number) {
    return this.service.history(req.user, module, id);
  }
}
