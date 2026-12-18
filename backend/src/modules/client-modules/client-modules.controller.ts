import { Controller, Get, Put, Delete, Body, Param, UseGuards, Request, ForbiddenException } from '@nestjs/common';
import { isPlatformAdmin } from '../saas/account-access';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ClientModulesService } from './client-modules.service';

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
import { ClientModulesDto } from './client-modules.dto';
@ApiTags('Modules clients')
@ApiBearerAuth()
@Controller('client-modules')
@UseGuards(JwtAuthGuard)
export class ClientModulesController {
  constructor(private readonly clientModulesService: ClientModulesService) {}

  @Get('my-modules')
  async getMyModules(@Request() req: AuthedRequest) {
    return this.clientModulesService.getModulesByClient(req.user.userId);
  }

  @Get('client/:clientId')
  async getClientModules(@Param('clientId') clientId: string, @Request() req: AuthedRequest) {
    if (!isPlatformAdmin(req.user.role)) throw new ForbiddenException('Accès réservé à l’administrateur de la plateforme.');
    return this.clientModulesService.getModulesByClient(parseInt(clientId));
  }

  @Put('client/:clientId')
  async updateClientModules(@Param('clientId') clientId: string, @Request() req: AuthedRequest, @Body() body: ClientModulesDto) {
    if (!isPlatformAdmin(req.user.role)) throw new ForbiddenException('Accès réservé à l’administrateur de la plateforme.');
    const result = await this.clientModulesService.updateModules(parseInt(clientId), body);
    return { success: true, data: result };
  }

  @Delete('client/:clientId/reset')
  async resetClientModules(@Param('clientId') clientId: string, @Request() req: AuthedRequest) {
    if (!isPlatformAdmin(req.user.role)) throw new ForbiddenException('Accès réservé à l’administrateur de la plateforme.');
    return this.clientModulesService.resetModules(parseInt(clientId));
  }

  @Get('all/config')
  async getAllConfig(@Request() req: AuthedRequest) {
    if (!isPlatformAdmin(req.user.role)) throw new ForbiddenException('Accès réservé à l’administrateur de la plateforme.');
    return this.clientModulesService.getAllModulesConfig();
  }

  @Get('check/:module')
  async checkModule(@Param('module') module: string, @Request() req: AuthedRequest) {
    return this.clientModulesService.getModuleStatus(req.user.userId, module);
  }
}
