import { BadRequestException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Document } from './entities/document.entity';
import { DocumentLine } from './entities/document-line.entity';
import { Client } from '../clients/entities/client.entity';
import { round } from '../../common/money';

// Avoirs et plafond d'encours, extraits de documents.service.ts (fonctions sans état : tout passe par `em`).
const EPS = 0.0005;

export async function checkCreditLimits(em: EntityManager, doc: Document, lines: DocumentLine[]) {
  const credited = await em.getRepository(Document).findOne({ where: { id: doc.creditedDocumentId!, userId: doc.userId } });
  if (!credited || !credited.lockedAt) throw new BadRequestException('La facture d’origine de cet avoir est introuvable ou non validée.');
  if (doc.issueDate < credited.issueDate) throw new BadRequestException(`La date de l’avoir ne peut pas précéder celle de la facture (${credited.issueDate}).`);
  const [row] = await em.query(
    `SELECT COALESCE(SUM("totalTTC"),0) AS total FROM "documents" WHERE "userId" = $1 AND "creditedDocumentId" = $2 AND "lockedAt" IS NOT NULL AND "status" <> 'cancelled' AND "id" <> $3`,
    [doc.userId, credited.id, doc.id],
  );
  const already = Number(row.total);
  if (round(already + doc.totalTTC, 3) - credited.totalTTC > EPS) {
    throw new BadRequestException(`Avoirs cumulés (${round(already + doc.totalTTC, 3)}) supérieurs au montant TTC de la facture ${credited.number} (${credited.totalTTC}).`);
  }
  const unlinked = lines.filter((l) => !l.sourceLineId);
  if (unlinked.length && lines.some((l) => l.sourceLineId)) throw new BadRequestException('Un avoir ne peut pas mélanger des lignes issues de la facture et des lignes libres.');
}

export async function creditLimitWarning(em: EntityManager, userId: number, doc: Document): Promise<string | null> {
  const client = await em.getRepository(Client).findOne({ where: { id: doc.partyId!, userId } });
  if (!client || client.creditLimit === null || client.creditLimit === undefined) return null;
  const [row] = await em.query(
    `SELECT COALESCE(SUM(CASE WHEN "type" = 'credit_note' THEN -"balanceDue" ELSE "balanceDue" END),0) AS due
       FROM "documents" WHERE "userId" = $1 AND "partyType" = 'client' AND "partyId" = $2 AND "type" IN ('invoice','credit_note') AND "lockedAt" IS NOT NULL AND "paymentStatus" IN ('unpaid','partial')`,
    [userId, doc.partyId],
  );
  const exposure = round(Number(row.due) + doc.netToPay, 3);
  return exposure > client.creditLimit + EPS ? `Plafond d’encours dépassé pour ${client.name} : ${exposure} DT dus pour une limite de ${client.creditLimit} DT.` : null;
}
