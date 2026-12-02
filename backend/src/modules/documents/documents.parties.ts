import { BadRequestException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Document } from './entities/document.entity';
import { Client } from '../clients/entities/client.entity';
import { Supplier } from '../suppliers/supplier.entity';
import { validateTaxId } from '../../common/fiscal';

// Fiche client / fournisseur d'un document, extraite de documents.service.ts (fonctions sans état : tout passe par `em`).

export interface PartyInfo {
  id: number | null;
  name: string;
  taxId: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  discountPct: number;
  withholdingRate: number;
  paymentTermsDays: number | null;
  priceListId: number | null;
  creditLimit: number | null;
}

export async function partyOfDoc(em: EntityManager, userId: number, doc: Document): Promise<PartyInfo> {
  if (doc.partyId) {
    const p = await loadParty(em, userId, doc.partyType, doc.partyId);
    if (p) return { ...p, name: doc.partyName, taxId: doc.partyTaxId, address: doc.partyAddress, email: doc.partyEmail, phone: doc.partyPhone };
  }
  return { id: doc.partyId, name: doc.partyName, taxId: doc.partyTaxId, address: doc.partyAddress, email: doc.partyEmail, phone: doc.partyPhone, discountPct: 0, withholdingRate: 0, paymentTermsDays: null, priceListId: null, creditLimit: null };
}

export async function loadParty(em: EntityManager, userId: number, type: 'client' | 'supplier', id: number): Promise<PartyInfo | null> {
  if (type === 'client') {
    const c = await em.getRepository(Client).findOne({ where: { id, userId } });
    if (!c) return null;
    return { id: c.id, name: c.name, taxId: c.taxId, address: c.address || null, email: c.email || null, phone: c.phone || null, discountPct: c.discountPct || 0, withholdingRate: c.withholdingRate || 0, paymentTermsDays: c.paymentTermsDays, priceListId: c.priceListId, creditLimit: c.creditLimit };
  }
  const s = await em.getRepository(Supplier).findOne({ where: { id, userId } });
  if (!s) return null;
  return { id: s.id, name: s.name, taxId: s.taxId, address: s.address || null, email: s.email || null, phone: s.phone || null, discountPct: 0, withholdingRate: s.withholdingRate || 0, paymentTermsDays: s.paymentTermsDays, priceListId: null, creditLimit: null };
}

export async function resolveParty(
  em: EntityManager,
  userId: number,
  type: 'client' | 'supplier',
  dto: { partyId?: number; partyName?: string; partyTaxId?: string; partyAddress?: string; partyEmail?: string; partyPhone?: string },
  fallback?: Document,
  companyCountry?: string,
): Promise<PartyInfo> {
  let party: PartyInfo | null = null;
  const partyId = dto.partyId ?? fallback?.partyId ?? undefined;
  if (partyId) {
    party = await loadParty(em, userId, type, partyId);
    if (!party) throw new BadRequestException(type === 'client' ? 'Client introuvable.' : 'Fournisseur introuvable.');
  } else {
    const name = (dto.partyName ?? fallback?.partyName ?? '').trim();
    if (!name) throw new BadRequestException(type === 'client' ? 'Sélectionnez un client ou saisissez son nom.' : 'Sélectionnez un fournisseur ou saisissez son nom.');
    party = { id: null, name, taxId: null, address: null, email: null, phone: null, discountPct: 0, withholdingRate: 0, paymentTermsDays: null, priceListId: null, creditLimit: null };
  }
  // Les champs saisis sur le document l'emportent sur la fiche (adresse de livraison particulière, par ex.)
  const fb = !dto.partyId && fallback && !dto.partyName ? fallback : null;
  const pick = <K extends 'taxId' | 'address' | 'email' | 'phone'>(key: K, value: string | undefined, fbValue: string | null | undefined) =>
    value !== undefined ? value || null : party![key] ?? (fb ? fbValue ?? null : null);
  if (!partyId && dto.partyName) party.name = dto.partyName.trim();
  party.taxId = pick('taxId', dto.partyTaxId, fb?.partyTaxId);
  party.address = pick('address', dto.partyAddress, fb?.partyAddress);
  party.email = pick('email', dto.partyEmail, fb?.partyEmail);
  party.phone = pick('phone', dto.partyPhone, fb?.partyPhone);
  if (party.taxId) {
    const check = validateTaxId(party.taxId, { country: companyCountry, party: true });
    if (!check.valid) throw new BadRequestException(check.message);
    party.taxId = check.normalized || null;
  }
  return party;
}
