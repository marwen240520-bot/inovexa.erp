import { Controller, Get, Post, Patch, Delete, Body, Param, ParseIntPipe, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PeriodPageQuery } from '../../common/pagination';
import { SalesService } from './sales.service';
import { CreateSaleDto, SaleStatusDto } from './sales.dto';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
import { ImportSalesDto } from '../../common/import-dtos';
@ApiTags('Ventes (historique)')
@ApiBearerAuth()
@Controller('sales')
@UseGuards(JwtAuthGuard)
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get()
  async findAll(@Request() req: AuthedRequest, @Query() q: PeriodPageQuery) {
    return this.salesService.list(req.user.userId, q);
  }

  @Get('stats')
  async getStats(@Request() req: AuthedRequest) {
    return this.salesService.getStats(req.user.userId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.salesService.findOne(id, req.user.userId);
  }

  @Post()
  async create(@Request() req: AuthedRequest, @Body() body: CreateSaleDto) {
    return this.salesService.create(req.user.userId, body);
  }

  @Patch(':id/status')
  async updateStatus(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest, @Body() body: SaleStatusDto) {
    return this.salesService.updateStatus(id, req.user.userId, body.status);
  }

  @Delete(':id')
  async delete(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.salesService.delete(id, req.user.userId);
  }

  @Post('import')
  async importSales(@Request() req: AuthedRequest, @Body() body: ImportSalesDto) {
    return this.salesService.importSales(req.user.userId, body.sales);
  }
}
