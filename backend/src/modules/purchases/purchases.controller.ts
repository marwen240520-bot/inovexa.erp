import { Controller, Get, Post, Delete, Patch, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PeriodPageQuery } from '../../common/pagination';
import { PurchasesService } from './purchases.service';
import { CreatePurchaseDto, PurchaseStatusDto } from './purchases.dto';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
import { ImportPurchasesDto } from '../../common/import-dtos';
@ApiTags('Achats (historique)')
@ApiBearerAuth()
@Controller('purchases')
@UseGuards(JwtAuthGuard)
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  @Get()
  async findAll(@Request() req: AuthedRequest, @Query() q: PeriodPageQuery) {
    return this.purchasesService.list(req.user.userId, q);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Request() req: AuthedRequest) {
    return this.purchasesService.findOne(parseInt(id), req.user.userId);
  }

  // ⚠️ Route d'import : le front appelle POST /purchases/import
  @Post('import')
  async importPurchases(@Request() req: AuthedRequest, @Body() body: ImportPurchasesDto) {
    return this.purchasesService.importPurchases(req.user.userId, body.purchases);
  }

  @Post()
  async create(@Request() req: AuthedRequest, @Body() body: CreatePurchaseDto) {
    return this.purchasesService.create(req.user.userId, body);
  }

  @Patch(':id/status')
  async updateStatus(@Param('id') id: string, @Request() req: AuthedRequest, @Body() body: PurchaseStatusDto) {
    return this.purchasesService.updateStatus(parseInt(id), req.user.userId, body.status);
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Request() req: AuthedRequest) {
    return this.purchasesService.delete(parseInt(id), req.user.userId);
  }
}
