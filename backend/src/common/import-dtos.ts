import { applyDecorators } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsObject } from 'class-validator';

/**
 * Corps des imports (CSV / Excel lus par le site) : { clients: [ {…}, {…} ] }.
 * Contrôle de FORME seulement : une liste d'objets, 10 000 lignes au plus. Chaque ligne est ensuite validée une par une
 * par le service, qui renvoie le détail des lignes refusées (numéro de ligne et motif) sans bloquer les autres.
 */
export const MAX_IMPORT_ROWS = 10_000;
const rows = (label: string) =>
  applyDecorators(
    IsArray({ message: `${label} : liste attendue.` }),
    ArrayMaxSize(MAX_IMPORT_ROWS, { message: `${label} : ${MAX_IMPORT_ROWS} lignes au plus par import.` }),
    IsObject({ each: true, message: `${label} : chaque ligne doit être un objet.` }),
  );

type Row = Record<string, unknown>;
export class ImportClientsDto { @rows('clients') clients: Row[]; }
export class ImportSuppliersDto { @rows('suppliers') suppliers: Row[]; }
export class ImportEmployeesDto { @rows('employees') employees: Row[]; }
export class ImportProductsDto { @rows('products') products: Row[]; }
export class ImportSalesDto { @rows('sales') sales: Row[]; }
export class ImportPurchasesDto { @rows('purchases') purchases: Row[]; }
export class ImportInvoicesDto { @rows('invoices') invoices: Row[]; }
