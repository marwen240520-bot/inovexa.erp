import { Controller, Get, Post, Put, Patch, Delete, Body, Param, ParseIntPipe, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PageQuery } from '../../common/pagination';
import { ClientsService } from './clients.service';
import { ClientStatusDto, CreateClientDto, UpdateClientDto } from './clients.dto';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
import { ImportClientsDto } from '../../common/import-dtos';
@ApiTags('Clients')
@ApiBearerAuth()
@Controller('clients')
@UseGuards(JwtAuthGuard)
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()
  async findAll(@Request() req: AuthedRequest, @Query() q: PageQuery) {
    return this.clientsService.list(req.user.userId, q);
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.clientsService.findOne(id, req.user.userId);
  }

  // ⚠️ Route d'import : le front appelle POST /clients/import
  @Post('import')
  async importClients(@Request() req: AuthedRequest, @Body() body: ImportClientsDto) {
    return this.clientsService.importClients(req.user.userId, body.clients);
  }

  @Post()
  async create(@Request() req: AuthedRequest, @Body() body: CreateClientDto) {
    return this.clientsService.create(req.user.userId, body);
  }

  @Put(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest, @Body() body: UpdateClientDto) {
    return this.clientsService.update(id, req.user.userId, body);
  }

  @Patch(':id/status')
  async updateStatus(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest, @Body() body: ClientStatusDto) {
    return this.clientsService.updateStatus(id, req.user.userId, body.status);
  }

  @Delete(':id')
  async delete(@Param('id', ParseIntPipe) id: number, @Request() req: AuthedRequest) {
    return this.clientsService.delete(id, req.user.userId);
  }
}
