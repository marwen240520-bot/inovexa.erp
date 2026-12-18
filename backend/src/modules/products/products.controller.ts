import { Controller, Get, Post, Put, Patch, Delete, Body, Param, ParseIntPipe, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ProductsService } from './products.service';
import { CreateProductDto, ProductListQuery, UpdateProductDto } from './products.dto';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
import { ImportProductsDto } from '../../common/import-dtos';
@ApiTags('Produits')
@ApiBearerAuth()
@Controller('products')
@UseGuards(JwtAuthGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  async findAll(@Request() req: AuthedRequest, @Query() q: ProductListQuery) {
    return this.productsService.list(req.user.userId, q);
  }

  // ⚠️ DOIT être AVANT ':id' sinon NestJS capture "import" comme :id
  @Post('import')
  async importProducts(@Request() req: AuthedRequest, @Body() body: ImportProductsDto) {
    return this.productsService.importProducts(req.user.userId, body.products);
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.productsService.findOne(id, req.user.userId);
  }

  @Post()
  async create(@Request() req: AuthedRequest, @Body() body: CreateProductDto) {
    return this.productsService.create(req.user.userId, body);
  }

  @Put(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest, @Body() body: UpdateProductDto) {
    return this.productsService.update(id, req.user.userId, body);
  }

  /** Archive : le produit disparaît des listes et des choix de vente, l'historique reste intact (alternative à la suppression). */
  @Patch(':id/archive')
  async archive(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.productsService.setActive(id, req.user.userId, false);
  }

  @Patch(':id/restore')
  async restore(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.productsService.setActive(id, req.user.userId, true);
  }

  @Delete(':id')
  async delete(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.productsService.delete(id, req.user.userId);
  }
}