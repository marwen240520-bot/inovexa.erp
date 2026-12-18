import { Controller, Get, Post, Put, Patch, Delete, Body, Param, ParseIntPipe, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PageQuery } from '../../common/pagination';
import { SuppliersService } from './suppliers.service';
import { CreateSupplierDto, SupplierStatusDto, UpdateSupplierDto } from './suppliers.dto';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
import { ImportSuppliersDto } from '../../common/import-dtos';
@ApiTags('Fournisseurs')
@ApiBearerAuth()
@Controller('suppliers')
@UseGuards(JwtAuthGuard)
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Get()
  async findAll(@Request() req: AuthedRequest, @Query() q: PageQuery) {
    return this.suppliersService.list(req.user.userId, q);
  }

  @Get('stats')
  async getStats(@Request() req: AuthedRequest) {
    return this.suppliersService.getStats(req.user.userId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.suppliersService.findOne(id, req.user.userId);
  }

  // ⚠️ Route d'import : le front appelle POST /suppliers/import
  @Post('import')
  async importSuppliers(@Request() req: AuthedRequest, @Body() body: ImportSuppliersDto) {
    return this.suppliersService.importSuppliers(req.user.userId, body.suppliers);
  }

  @Post()
  async create(@Request() req: AuthedRequest, @Body() body: CreateSupplierDto) {
    return this.suppliersService.create(req.user.userId, body);
  }

  @Put(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest, @Body() body: UpdateSupplierDto) {
    return this.suppliersService.update(id, req.user.userId, body);
  }

  // Activer / désactiver : le site appelait cette route, qui n'existait pas (il retombait sur un repli silencieux).
  @Patch(':id/status')
  async updateStatus(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest, @Body() body: SupplierStatusDto) {
    return this.suppliersService.updateStatus(id, req.user.userId, body.status);
  }

  @Delete(':id')
  async delete(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.suppliersService.delete(id, req.user.userId);
  }
}
