import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { WorkspaceSearchService } from './workspace-search.service';
import { PermissionsService } from '../auth/permissions.service';

/** Type de résultat → ressource dont il faut le droit de lecture (mêmes ressources que les pages correspondantes). */
const RESOURCE_OF: Record<string, string> = {
  clients: 'clients', suppliers: 'suppliers', products: 'products', categories: 'products', invoices: 'documents', sales: 'sales',
  purchases: 'purchases', orders: 'orders', employees: 'hr', shipments: 'logistics',
};

import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import type { AuthedRequest } from '../../common/authed-request';
@ApiTags('Recherche globale')
@ApiBearerAuth()
@Controller('workspace-search')
@UseGuards(JwtAuthGuard)
export class WorkspaceSearchController {
  private readonly permissions = new PermissionsService();

  constructor(private readonly searchService: WorkspaceSearchService) {}

  /** GET /workspace-search?q=alpha&limit=5 */
  @Get()
  async search(@Request() req: AuthedRequest, @Query('q') q: string, @Query('limit') limit?: string) {
    // Le propriétaire voit tout ; un membre d'équipe ne voit que ce que son rôle lui ouvre (sinon la recherche contournait
    // les droits : un vendeur y trouvait salariés, fournisseurs et achats).
    const { role, permissions: extra, isTeamMember } = req.user;
    const allow = (type: string) => this.permissions.can(role, extra, `${RESOURCE_OF[type] || type}:view`, !!isTeamMember);
    return this.searchService.search(req.user.userId, q, limit ? parseInt(limit, 10) : undefined, allow);
  }
}
