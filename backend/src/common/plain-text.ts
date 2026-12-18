import { BadRequestException } from '@nestjs/common';

/**
 * Valeur saisie lue comme TEXTE.
 * Une chaîne, un nombre ou un booléen sont acceptés (champ de formulaire, import) ; un objet ou une liste est refusé en 400 :
 * `String({ a: 1 })` aurait enregistré « [object Object] » et `String(['x', 'y'])` « x,y » dans la fiche.
 * `null` et `undefined` donnent un texte vide.
 */
export function plainText(value: unknown, label?: string): string {
  if (value === null || value === undefined) return '';
  const t = typeof value;
  if (t === 'string') return value as string;
  if (t === 'number' || t === 'boolean' || t === 'bigint') return String(value);
  throw new BadRequestException(`${label ? `${label} : u` : 'U'}n texte est attendu.`);
}
