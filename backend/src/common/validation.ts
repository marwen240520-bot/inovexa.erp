import 'reflect-metadata';
import { ArgumentMetadata, Injectable, ValidationPipe } from '@nestjs/common';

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

@Injectable()
export class AppValidationPipe extends ValidationPipe {
  private readonly strict = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });

  constructor() {
    super({ transform: true, whitelist: true });
  }

  transform(value: unknown, metadata: ArgumentMetadata) {
    return isStrictDto(metadata.metatype) ? this.strict.transform(value, metadata) : super.transform(value, metadata);
  }
}
