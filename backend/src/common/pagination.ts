import { FindOptionsOrder, FindOptionsWhere, ILike, ObjectLiteral, Repository } from 'typeorm';
import { IsOptional } from 'class-validator';
import { Amount, Text } from './dto';

/**
 * Pagination et recherche des listes, en OPTION.
 *
 *  - Sans `limit` : la réponse est EXACTEMENT celle d'avant (un tableau, mêmes champs, même ordre). Rien ne change pour
 *    les écrans et les clients d'API existants.
 *  - Avec `limit` : réponse `{ total, limit, offset, items }`, la même enveloppe que la liste des documents.
 *  - `search` (texte, 100 caractères au plus) filtre côté serveur sur les champs propres à chaque liste, sans tenir
 *    compte de la casse, avec ou sans `limit`.
 *
 * `limit` est plafonné à MAX_PAGE_SIZE : une liste ne peut plus être demandée « en entier » par accident sur une société
 * qui a des dizaines de milliers de lignes.
 */
export const MAX_PAGE_SIZE = 200;

export class PageQuery {
  @IsOptional() @Amount({ label: 'limit', int: true, min: 1, max: MAX_PAGE_SIZE }) limit?: number;
  @IsOptional() @Amount({ label: 'offset', int: true, min: 0, max: 1_000_000_000 }) offset?: number;
  @IsOptional() @Text({ label: 'search', max: 100 }) search?: string;
}

export interface Page<T> {
  total: number;
  limit: number;
  offset: number;
  items: T[];
}

/** Échappe % _ \ pour qu'une recherche « 50% » cherche vraiment « 50% » et non un joker. */
export const escapeLike = (term: string): string => term.replace(/[\\%_]/g, (c) => `\\${c}`);

export interface ListOptions<T extends ObjectLiteral, R = T> {
  where: FindOptionsWhere<T>;
  order: FindOptionsOrder<T>;
  q: PageQuery;
  /** Champs texte parcourus par `search`. */
  searchFields: Array<keyof T & string>;
  relations?: string[];
  /** Enrichit les lignes de la page (totaux calculés, tâches…). Reçoit uniquement les lignes renvoyées. */
  decorate?: (items: T[]) => Promise<R[]> | R[];
}

/** Liste complète (comportement historique) ou page `{ total, limit, offset, items }` quand `limit` est fourni. */
export async function listOrPage<T extends ObjectLiteral, R = T>(repo: Repository<T>, o: ListOptions<T, R>): Promise<R[] | Page<R>> {
  const term = (o.q.search || '').trim();
  const where: FindOptionsWhere<T> | FindOptionsWhere<T>[] = term
    ? o.searchFields.map((f) => ({ ...o.where, [f]: ILike(`%${escapeLike(term)}%`) }) as FindOptionsWhere<T>)
    : o.where;
  const decorate = async (items: T[]): Promise<R[]> => (o.decorate ? o.decorate(items) : (items as unknown as R[]));

  if (o.q.limit === undefined) {
    return decorate(await repo.find({ where, order: o.order, relations: o.relations }));
  }
  const limit = Math.min(Math.max(1, Math.trunc(o.q.limit)), MAX_PAGE_SIZE);
  const offset = Math.max(0, Math.trunc(o.q.offset ?? 0));
  // Départage stable : sans identifiant en dernier critère, deux lignes de même date pourraient changer de page entre deux appels.
  const order = { ...o.order, id: (o.order as any).id ?? 'DESC' } as FindOptionsOrder<T>;
  const [items, total] = await repo.findAndCount({ where, order, relations: o.relations, take: limit, skip: offset });
  return { total, limit, offset, items: await decorate(items) };
}

/**
 * Filtre `?period=week|month` (ainsi que `year` quand `allowYear`) : depuis 7 jours / 1 mois / 1 an.
 * Toute autre valeur, ou l'absence de valeur, ne filtre rien (toute la période). Source unique pour les listes
 * ventes, achats et commandes, qu'elles soient paginées ou non.
 */
export function periodStart(period?: string, allowYear = false, now: Date = new Date()): Date | undefined {
  const start = new Date(now);
  if (period === 'week') start.setDate(start.getDate() - 7);
  else if (period === 'month') start.setMonth(start.getMonth() - 1);
  else if (allowYear && period === 'year') start.setFullYear(start.getFullYear() - 1);
  else return undefined;
  return start;
}

/** Paramètres d'une liste filtrée par période : ?period=week|month|year + pagination optionnelle. */
export class PeriodPageQuery extends PageQuery {
  @IsOptional() @Text({ label: 'period', max: 20 }) period?: string;
}
