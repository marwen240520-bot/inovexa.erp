import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildTypeOrmOptions } from './typeorm.config';

/**
 * Source de données pour la ligne de commande TypeORM (migrations) :
 *   npm run migration:run       applique les migrations en attente
 *   npm run migration:revert    annule la dernière
 *   npm run migration:show      liste l'état
 *
 * Row-Level Security en refus par défaut : les migrations travaillent pour TOUTES les sociétés. Chaque connexion ouverte ici
 * déclare donc le contexte système dès l'ouverture (paramètre de démarrage PostgreSQL « app.user_id=* »).
 */
export default new DataSource(
  buildTypeOrmOptions({ synchronize: false, migrationsRun: false, extra: { options: '-c app.user_id=*' } } as any),
);
