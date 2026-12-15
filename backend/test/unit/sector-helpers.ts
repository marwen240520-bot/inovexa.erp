import { ALL_PACKS } from '../../src/modules/sector-modules/sector-modules.defs';

export const findModuleByCode = (code: string) => ALL_PACKS.flatMap((p) => p.modules).find((m) => m.code === code);
