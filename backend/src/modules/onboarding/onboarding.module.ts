import { BadRequestException, Body, Controller, Get, Injectable, Module, NotFoundException, Patch, Query, Request, UseGuards } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { isPlatformAdmin } from '../saas/account-access';
import {
  Checklist, CompanyFacts, CoreTaskKey, MAX_TASK_MARKS, ModuleTaskKey, OnboardingState, StepKey, TaskKey, applyPatch, buildChecklist, cleanPatch,
  isSectorTaskKey, newlyReached, pendingSteps, pickLang, readState, sectorTaskKey, welcomeMessages,
} from './onboarding';
import {
  SectorModuleInfo, TaskChecklist, TaskFacts, TaskPick, buildTaskChecklist, newlyReachedTasks, pendingTasks, selectTasks,
} from './onboarding-tasks';
import { packFor } from '../sector-modules/sector-modules.defs';
import type { AuthedRequest } from '../../common/authed-request';

/** Ce que reçoit le navigateur (GET et PATCH /onboarding). */
export interface OnboardingView {
  /** false : personne sans espace ERP (administrateur de la plateforme, transporteur) — rien à afficher. */
  enabled: boolean;
  /** Propriétaire du compte (le guide de démarrage et les messages de bienvenue sont les siens). */
  isOwner: boolean;
  name: string;
  /** Première ouverture : la visite guidée s'ouvre toute seule. */
  showWelcome: boolean;
  /**
   * Guide de démarrage du tableau de bord (propriétaire seulement). Sans `v=2` : la liste d'origine (7 étapes au plus, Checklist).
   * Avec `v=2` : la liste dynamique, 6 tâches au plus choisies d'après les modules ouverts, sinon d'après les modules du métier
   * (TaskChecklist, voir onboarding-tasks.ts).
   */
  checklist: Checklist | TaskChecklist | null;
  tips: { enabled: boolean; seen: string[] };
  /** Compte ouvert avant l'arrivée de l'accueil. */
  legacy: boolean;
}

/** Ce que JwtStrategy met dans req.user. */
interface Holder {
  userId: number;
  actorId: number;
  role: string;
  isTeamMember?: boolean;
  modules?: Record<string, boolean>;
}

/** Une ligne au plus par étape : EXISTS s'arrête à la première ligne trouvée. $1 = la société. */
const FACT_SQL: Record<StepKey, string> = {
  // Photo de profil du propriétaire (téléversée depuis « Mon profil »).
  avatar: `EXISTS (SELECT 1 FROM "users" WHERE "id" = $1 AND btrim(coalesce("avatar", '')) <> '')`,
  // Mentions obligatoires des factures : raison sociale, identifiant fiscal et adresse.
  company: `EXISTS (SELECT 1 FROM "companies" c WHERE c."userId" = $1 AND btrim(c."legalName") <> '' AND btrim(coalesce(c."taxId", '')) <> '' AND btrim(coalesce(c."address", '')) <> '')`,
  client: `EXISTS (SELECT 1 FROM "clients" WHERE "userId" = $1)`,
  product: `EXISTS (SELECT 1 FROM "products" WHERE "userId" = $1)`,
  document: `EXISTS (SELECT 1 FROM "documents" WHERE "userId" = $1)`,
  sale: `EXISTS (SELECT 1 FROM "sales" WHERE "userId" = $1)`,
  ai: `EXISTS (SELECT 1 FROM "ia_chats" WHERE "userId" = $1)`,
};

/**
 * Tâches des autres modules ERP du guide dynamique (v=2). Chaque requête cherche UNE trace laissée par la société dans le module ;
 * `userId` est la société (`shipments` la nomme `clientId`). Une création automatique ne compte pas : ni le dépôt principal, ni le
 * stock initial d'un produit, ni les mouvements d'une vente ou d'un achat (le module Stock lui-même doit avoir servi).
 */
const TASK_FACT_SQL: Record<ModuleTaskKey, string> = {
  category: `EXISTS (SELECT 1 FROM "categories" WHERE "userId" = $1)`,
  supplier: `EXISTS (SELECT 1 FROM "suppliers" WHERE "userId" = $1)`,
  purchase: `EXISTS (SELECT 1 FROM "purchases" WHERE "userId" = $1)`,
  order: `EXISTS (SELECT 1 FROM "orders" WHERE "userId" = $1)`,
  stock: `(EXISTS (SELECT 1 FROM "stock_movements" WHERE "userId" = $1 AND "reason" IN ('manual', 'loss', 'damage', 'found', 'inventory', 'production', 'transfer')) OR EXISTS (SELECT 1 FROM "stock_counts" WHERE "userId" = $1))`,
  finance: `EXISTS (SELECT 1 FROM "expenses" WHERE "userId" = $1)`,
  hr: `EXISTS (SELECT 1 FROM "employees" WHERE "userId" = $1)`,
  appointment: `EXISTS (SELECT 1 FROM "appointments" WHERE "userId" = $1)`,
  project: `EXISTS (SELECT 1 FROM "projects" WHERE "userId" = $1)`,
  shipment: `EXISTS (SELECT 1 FROM "shipments" WHERE "clientId" = $1)`,
  objective: `EXISTS (SELECT 1 FROM "objectives" WHERE "userId" = $1)`,
  report: `EXISTS (SELECT 1 FROM "saved_reports" WHERE "userId" = $1)`,
};

/** Toutes les tâches à clé fixe du guide dynamique : les 7 étapes d'origine (mêmes requêtes) et celles des autres modules. */
export const CORE_TASK_FACT_SQL: Record<CoreTaskKey, string> = { ...FACT_SQL, ...TASK_FACT_SQL };

/** Modules du métier ayant au moins un enregistrement (archivé ou non) : la tâche « premier enregistrement » est faite. */
const SECTOR_FACT_SQL = `SELECT DISTINCT "module" FROM "sector_records" WHERE "userId" = $1 AND "module" = ANY($2::text[])`;

const DISABLED: OnboardingView = { enabled: false, isOwner: false, name: '', showWelcome: false, checklist: null, tips: { enabled: false, seen: [] }, legacy: false };

/**
 * Accueil des nouveaux clients à la première ouverture de l'ERP : visite guidée, guide de démarrage dont les étapes se
 * cochent d'après les données de la société, astuces de page, messages de bienvenue dans la cloche (une seule fois, dans
 * la langue de l'écran). Les règles sont dans onboarding.ts ; ici, seulement la lecture et l'écriture en base.
 */
@Injectable()
export class OnboardingService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** L'administrateur de la plateforme et les transporteurs n'ont pas d'espace ERP : aucun accueil. */
  static concerned(role: string | null | undefined): boolean {
    return !!role && !isPlatformAdmin(role) && role !== 'transporteur';
  }

  private async actor(id: number, em: EntityManager | DataSource = this.ds, lock = false) {
    const [row] = await em.query(`SELECT "id", "name", "language", "onboarding" FROM "users" WHERE "id" = $1${lock ? ' FOR UPDATE' : ''}`, [id]);
    return row as { id: number; name: string | null; language: string | null; onboarding: unknown } | undefined;
  }

  /** Étapes constatées dans les données de la société, pour les seules étapes encore ouvertes. */
  async facts(companyId: number, steps: StepKey[]): Promise<CompanyFacts> {
    if (!steps.length) return {};
    const [row] = await this.ds.query(`SELECT ${steps.map((k) => `${FACT_SQL[k]} AS "${k}"`).join(', ')}`, [companyId]);
    const out: CompanyFacts = {};
    for (const k of steps) out[k] = row?.[k] === true;
    return out;
  }

  /** Modules du métier de la société : le jeu de son secteur (un secteur absent ou inconnu reçoit le jeu polyvalent). */
  async sectorModules(companyId: number): Promise<SectorModuleInfo[]> {
    const rows: Array<{ sector: string | null }> = await this.ds.query(`SELECT "sector" FROM "users" WHERE "id" = $1`, [companyId]);
    return packFor(rows[0]?.sector ?? null).modules.map((m) => ({ key: m.key, code: m.code, label: m.label, one: m.one }));
  }

  /** Tâches de la liste dynamique constatées dans les données de la société, pour les seules tâches encore ouvertes. */
  async taskFacts(companyId: number, picks: TaskPick[]): Promise<TaskFacts> {
    const out: TaskFacts = {};
    const fixed = picks.filter((p) => p.kind !== 'sector');
    if (fixed.length) {
      const [row] = await this.ds.query(`SELECT ${fixed.map((p) => `${CORE_TASK_FACT_SQL[p.key as CoreTaskKey]} AS "${p.key}"`).join(', ')}`, [companyId]);
      for (const p of fixed) out[p.key] = row?.[p.key] === true;
    }
    const sector = picks.filter((p) => p.kind === 'sector' && p.code);
    if (sector.length) {
      const rows: Array<{ module: string }> = await this.ds.query(SECTOR_FACT_SQL, [companyId, sector.map((p) => p.code)]);
      const used = new Set(rows.map((r) => r.module));
      for (const p of sector) out[p.key] = used.has(p.code as string);
    }
    return out;
  }

  /**
   * Messages de bienvenue : déposés une seule fois, même si deux onglets s'ouvrent en même temps (la ligne de la personne
   * est « réservée » par une mise à jour conditionnelle, dans la même transaction que les messages).
   */
  private async deliverWelcome(user: Holder, lang: string | undefined) {
    await this.ds.transaction(async (em) => {
      const [claimed] = await em.query(
        `UPDATE "users" SET "onboarding" = coalesce("onboarding", '{}'::jsonb) || jsonb_build_object('messagesAt', now())
          WHERE "id" = $1 AND NOT (coalesce("onboarding", '{}'::jsonb) ? 'messagesAt') RETURNING "name", "language"`,
        [user.actorId],
      );
      const row = claimed?.[0];
      if (!row) return;
      const messages = welcomeMessages(pickLang(lang, row.language), { name: row.name, modules: user.modules });
      for (const [i, m] of messages.entries()) {
        // Une seconde d'écart entre deux messages : la cloche trie par date, le message d'accueil arrive en tête.
        await em.query(
          `INSERT INTO "notifications" ("userId", "type", "severity", "title", "body", "link", "dedupeKey", "createdAt")
           VALUES ($1, 'welcome', 'info', $2, $3, $4, $5, now() - ($6::int * interval '1 second'))
           ON CONFLICT ("userId", "dedupeKey") DO NOTHING`,
          [user.userId, m.title, m.body, m.link, m.key, i],
        );
      }
    });
  }

  /** Garde dans l'état les tâches que la base vient de constater : elles restent faites (même si on supprime ensuite la donnée). */
  private async keepReached(user: Holder, state: OnboardingState, reached: TaskKey[]): Promise<OnboardingState> {
    const next: OnboardingState = { ...state, reached: [...(state.reached || []), ...reached].slice(-MAX_TASK_MARKS) };
    await this.ds.query(`UPDATE "users" SET "onboarding" = coalesce("onboarding", '{}'::jsonb) || jsonb_build_object('reached', $2::jsonb) WHERE "id" = $1`, [user.actorId, JSON.stringify(next.reached)]);
    return next;
  }

  async view(user: Holder, lang?: string, version: 1 | 2 = 1): Promise<OnboardingView> {
    if (!OnboardingService.concerned(user?.role)) return DISABLED;
    const isOwner = !user.isTeamMember;
    let actor = await this.actor(user.actorId);
    if (!actor) throw new NotFoundException('Compte introuvable');
    let state = readState(actor.onboarding);

    // Première ouverture du propriétaire : les messages de bienvenue arrivent dans la cloche.
    if (isOwner && !state.messagesAt) {
      await this.deliverWelcome(user, lang);
      actor = (await this.actor(user.actorId)) ?? actor;
      state = readState(actor.onboarding);
    }

    let checklist: Checklist | TaskChecklist | null = null;
    if (isOwner && version === 2) {
      // Liste dynamique : les tâches suivent les modules ouverts, puis les modules du métier.
      const picks = selectTasks(user.modules, await this.sectorModules(user.userId));
      // Guide masqué : la base n'est pas interrogée (il suffit de savoir qu'il est masqué).
      const facts = state.checklistHiddenAt ? {} : await this.taskFacts(user.userId, pendingTasks(state, picks));
      const reached = newlyReachedTasks(state, picks, facts);
      if (reached.length) state = await this.keepReached(user, state, reached);
      checklist = buildTaskChecklist(state, facts, picks);
    } else if (isOwner) {
      // Guide masqué : la base n'est pas interrogée (il suffit de savoir qu'il est masqué).
      const facts = state.checklistHiddenAt ? {} : await this.facts(user.userId, pendingSteps(state, user.modules));
      const reached = newlyReached(state, facts);
      if (reached.length) state = await this.keepReached(user, state, reached);
      checklist = buildChecklist(state, facts, user.modules);
    }

    return {
      enabled: true,
      isOwner,
      name: actor.name || '',
      showWelcome: !state.welcomeSeenAt,
      checklist,
      tips: { enabled: !state.tipsOff, seen: state.tips || [] },
      legacy: !!state.legacy,
    };
  }

  async update(user: Holder, body: unknown, lang?: string, version: 1 | 2 = 1): Promise<OnboardingView> {
    if (!OnboardingService.concerned(user?.role)) return DISABLED;
    const patch = cleanPatch(body, { owner: !user.isTeamMember });
    if (!patch) throw new BadRequestException('Rien à modifier.');
    // Une tâche d'un module du métier doit exister dans le jeu de modules du secteur de la société (« sector:pirate » : 400).
    for (const key of [patch.check, patch.uncheck]) {
      if (key && isSectorTaskKey(key) && !(await this.sectorModules(user.userId)).some((m) => sectorTaskKey(m.key) === key)) {
        throw new BadRequestException('Cette tâche n’existe pas pour votre secteur d’activité.');
      }
    }
    await this.ds.transaction(async (em) => {
      const actor = await this.actor(user.actorId, em, true);
      if (!actor) throw new NotFoundException('Compte introuvable');
      const next: OnboardingState = applyPatch(readState(actor.onboarding), patch, new Date().toISOString());
      await em.query(`UPDATE "users" SET "onboarding" = $2::jsonb WHERE "id" = $1`, [user.actorId, JSON.stringify(next)]);
    });
    return this.view(user, lang, version);
  }
}

/** `?v=2` demande la liste dynamique ; sans lui (anciens écrans), la liste d'origine, inchangée. */
const versionOf = (v?: string): 1 | 2 => (v === '2' ? 2 : 1);

@ApiTags('Accueil')
@ApiBearerAuth()
@Controller('onboarding')
@UseGuards(JwtAuthGuard)
export class OnboardingController {
  constructor(private readonly svc: OnboardingService) {}

  @Get()
  @ApiOperation({ summary: 'Accueil de la personne connectée : visite guidée à afficher, guide de démarrage (étapes cochées d’après les données), astuces de page. À la première ouverture du propriétaire, dépose les messages de bienvenue dans la cloche (lang = langue de l’écran). v=2 : guide 100 % dynamique — 6 tâches au plus, choisies d’après les modules ouverts, sinon d’après les modules du métier ; sans v, la liste d’origine.' })
  view(@Request() req: AuthedRequest, @Query('lang') lang?: string, @Query('v') v?: string) {
    return this.svc.view(req.user, lang, versionOf(v));
  }

  @Patch()
  @ApiOperation({ summary: 'Visite vue (welcomeSeen), guide de démarrage masqué ou réaffiché (checklistHidden), étape passée ou reprise (check / uncheck), première conversation avec l’assistant IA (aiUsed), astuce lue (tipSeen), astuces désactivées (tipsOff) ou réaffichées (tipsReset)' })
  update(@Request() req: AuthedRequest, @Body() body: any, @Query('lang') lang?: string, @Query('v') v?: string) {
    return this.svc.update(req.user, body, lang, versionOf(v));
  }
}

@Module({
  controllers: [OnboardingController],
  providers: [OnboardingService],
  exports: [OnboardingService],
})
export class OnboardingModule {}
