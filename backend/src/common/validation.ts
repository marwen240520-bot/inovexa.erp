import 'reflect-metadata';
import { ArgumentMetadata, BadRequestException, Injectable, ValidationPipe } from '@nestjs/common';

/**
 * Validation des corps de requête (pipe global, voir main.ts) : LISTE BLANCHE partout.
 *
 *  - DTO ordinaire : tout champ non déclaré est RETIRÉ en silence avant d'atteindre le contrôleur. Un formulaire qui renvoie
 *    toute la fiche (id, createdAt, total…) continue de fonctionner, mais rien de non déclaré n'atteint la base.
 *  - DTO marqué @StrictFields() (inscription, connexion Google, équipe, stock…) : un champ en trop est REFUSÉ (400). Pour les
 *    routes où envoyer « role » ou « modules » ne peut être qu'une tentative d'abus.
 *
 * La règle « fermé » est portée par le DTO lui-même : elle s'applique quelle que soit la route qui l'utilise. (Un pipe posé
 * sur la route ne suffirait plus : le pipe global passe avant et aurait déjà retiré les champs en trop.)
 */
const STRICT_FIELDS = Symbol('inovexa:strict-fields');

/** Liste de champs FERMÉE : un champ non déclaré est refusé (400) au lieu d'être retiré. */
export const StrictFields = (): ClassDecorator => (target) => {
  Reflect.defineMetadata(STRICT_FIELDS, true, target);
};

export const isStrictDto = (metatype: unknown): boolean =>
  typeof metatype === 'function' && Reflect.getMetadata(STRICT_FIELDS, metatype) === true;

/**
 * Garde de STRUCTURE pour les corps et paramètres de requête qui n'ont pas de DTO (type `any`, `unknown` ou écrit en ligne
 * dans le contrôleur) : le pipe de validation ne peut pas les vérifier champ par champ, le service le fait selon la route.
 * Ce garde ajoute ce qui est vrai pour TOUTES ces routes :
 *  - les clés « __proto__ », « constructor » et « prototype » sont refusées à tout niveau (pollution de prototype : un
 *    `Object.assign(entité, corps)` oublié ailleurs ne pourrait plus en être victime) ;
 *  - profondeur d'imbrication limitée (une structure de 50 000 niveaux fait tomber le serveur avant toute validation) ;
 *  - tableaux limités à MAX_ARRAY éléments (les imports CSV en ont des milliers, pas des millions) ;
 *  - nombre de clés par objet limité.
 */
export const STRUCTURE_LIMITS = { maxDepth: 12, maxArray: 20_000, maxKeys: 500 } as const;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function assertSafeStructure(value: unknown, depth = 0): void {
  if (value === null || typeof value !== 'object') return;
  if (depth > STRUCTURE_LIMITS.maxDepth) throw new BadRequestException('Requête refusée : structure trop imbriquée.');
  if (Array.isArray(value)) {
    if (value.length > STRUCTURE_LIMITS.maxArray) throw new BadRequestException(`Requête refusée : liste trop longue (${STRUCTURE_LIMITS.maxArray} éléments au plus).`);
    for (const item of value) assertSafeStructure(item, depth + 1);
    return;
  }
  const keys = Object.keys(value as object);
  if (keys.length > STRUCTURE_LIMITS.maxKeys) throw new BadRequestException('Requête refusée : trop de champs.');
  for (const key of keys) {
    if (FORBIDDEN_KEYS.has(key)) throw new BadRequestException(`Requête refusée : le champ « ${key} » n'est pas autorisé.`);
    assertSafeStructure((value as Record<string, unknown>)[key], depth + 1);
  }
}

/** Vrai pour un paramètre sans classe DTO : `any`, `unknown`, objet ou tableau écrit en ligne. */
const isUntypedShape = (metatype: unknown): boolean => metatype === undefined || metatype === Object || metatype === Array;

@Injectable()
export class AppValidationPipe extends ValidationPipe {
  private readonly strict = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });

  constructor() {
    super({ transform: true, whitelist: true });
  }

  transform(value: unknown, metadata: ArgumentMetadata) {
    if ((metadata.type === 'body' || metadata.type === 'query') && isUntypedShape(metadata.metatype)) assertSafeStructure(value);
    return isStrictDto(metadata.metatype) ? this.strict.transform(value, metadata) : super.transform(value, metadata);
  }
}
