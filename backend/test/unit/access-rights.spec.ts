/**
 * Droits appliqués par le garde global (missingRight, src/modules/auth/access.guard.ts) : ressource de l'URL, action déduite
 * de la méthode HTTP, et SOUS-ACTIONS sensibles décidées par la route (ROUTE_RULES : règlement, annulation, paie, congés,
 * conversion d'une commande). Aucun réseau, aucune base : PermissionsService et les règles réelles.
 */
import { missingRight } from '../../src/modules/auth/access.guard';
import { PermissionsService, ROUTE_RULES } from '../../src/modules/auth/permissions.service';

const permissions = new PermissionsService();
const seg = (path: string) => path.replace(/^\/+/, '').toLowerCase().split('/').filter(Boolean);
const member = (role: string, extra: string[] = []) => ({ role, permissions: extra, isTeamMember: true });
const check = (who: ReturnType<typeof member>, method: string, path: string) => missingRight(permissions, who, method, seg(path));

describe('Garde global : droits des membres d’équipe', () => {
  it('le propriétaire et l’administrateur ont tous les droits', () => {
    expect(missingRight(permissions, { role: 'client', permissions: [], isTeamMember: false }, 'POST', seg('/documents/12/payments'))).toBeNull();
    expect(missingRight(permissions, { role: 'admin', permissions: [], isTeamMember: false }, 'POST', seg('/hr/payroll/3/pay'))).toBeNull();
  });

  it('règlement, annulation d’un règlement ou d’un document : un droit à part, que « créer des documents » ne donne pas', () => {
    const sales = member('sales');
    expect(check(sales, 'POST', '/documents/12/payments')).toBe('documents:pay');
    expect(check(sales, 'POST', '/documents/12/apply')).toBe('documents:pay');
    expect(check(sales, 'POST', '/documents/payments/7/void')).toBe('documents:void_payment');
    expect(check(sales, 'POST', '/documents/12/cancel')).toBe('documents:cancel');
    expect(check(sales, 'PATCH', '/invoices/12/pay')).toBe('documents:pay');
    expect(check(sales, 'PATCH', '/invoices/number/FA-2026-001/pay')).toBe('documents:pay');
    // Le reste de son travail sur les documents passe.
    expect(check(sales, 'POST', '/documents')).toBeNull();
    expect(check(sales, 'POST', '/documents/12/validate')).toBeNull();
  });

  it('la casse de l’URL ne change rien (Express ignore la casse)', () => {
    expect(check(member('sales'), 'POST', '/Documents/12/PAYMENTS')).toBe('documents:pay');
  });

  it('le comptable règle, annule et paie ; un droit ajouté par le propriétaire ouvre la sous-action, un retrait la ferme', () => {
    const accountant = member('accountant');
    expect(check(accountant, 'POST', '/documents/12/payments')).toBeNull();
    expect(check(accountant, 'POST', '/documents/payments/7/void')).toBeNull();
    expect(check(accountant, 'POST', '/hr/payroll/3/pay')).toBeNull();
    expect(check(member('sales', ['documents:pay']), 'POST', '/documents/12/payments')).toBeNull();
    expect(check(member('accountant', ['-documents:void_payment']), 'POST', '/documents/payments/7/void')).toBe('documents:void_payment');
  });

  it('paie, congés et conversion d’une commande', () => {
    expect(check(member('sales'), 'POST', '/hr/payroll/3/pay')).toBe('payroll:pay');
    expect(check(member('accountant'), 'POST', '/hr/leave-requests/4/approve')).toBe('hr:validate');
    expect(check(member('manager'), 'POST', '/hr/leave-requests/4/reject')).toBeNull();
    // Conversion d'une commande : il faut créer des commandes ET des documents.
    expect(check(member('storekeeper'), 'POST', '/orders/9/convert')).toBe('orders:create');
    expect(check(member('sales'), 'POST', '/orders/9/convert')).toBeNull();
  });

  it('ressource déduite de l’URL : paie, fournisseurs du CRM, chiffres de l’assistant', () => {
    expect(check(member('sales'), 'GET', '/hr/payroll')).toBe('payroll:view');
    expect(check(member('sales'), 'GET', '/crm/suppliers/5')).toBe('suppliers:view');
    expect(check(member('sales'), 'GET', '/ia/stats')).toBeNull(); // le commercial lit les rapports
    expect(check(member('storekeeper'), 'GET', '/ia/forecast')).toBe('reports:view');
    expect(check(member('storekeeper'), 'GET', '/ia/history')).toBeNull(); // conversation : ouverte à toute l'équipe
  });

  it('chaque règle de sous-action est bien appliquée par le garde', () => {
    for (const [first, rules] of Object.entries(ROUTE_RULES)) {
      for (const rule of rules) {
        const sample = rule.path.source.replace(/^\^|\$$/g, '').replace(/\[\^\/\]\+/g, '1').replace(/\\\//g, '/').replace(/\((\w+)\|[^)]*\)/g, '$1');
        expect(check(member('viewer'), rule.method, `/${first}/${sample}`)).toBe(rule.require.find((p) => !permissions.can('viewer', [], p, true)) ?? null);
      }
    }
  });
});
