/**
 * Génère frontend/lib/editionModules.ts (catalogue public des éditions : noms, accroches, modules métier en trois langues).
 *   npx ts-node -T scripts/docs/edition-modules.ts
 */
import { writeFileSync } from 'fs';
import { join } from 'path';
import { renderEditionModules } from '../../src/modules/sector-modules/sector-modules.editions';

const target = join(__dirname, '..', '..', '..', 'frontend', 'lib', 'editionModules.ts');
writeFileSync(target, renderEditionModules(), 'utf8');
console.log(`écrit : ${target}`);
