import { BadRequestException, Body, Controller, Get, Injectable, Module, NotFoundException, Patch, Query, Request, UseGuards } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { isPlatformAdmin } from '../saas/account-access';
import {
  Checklist, CompanyFacts, OnboardingState, StepKey, applyPatch, buildChecklist, cleanPatch, newlyReached, pendingSteps, pickLang, readState,
  welcomeMessages,
} from './onboarding';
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
  /** Guide de démarrage du tableau de bord (propriétaire seulement). */
  checklist: Checklist | null;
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

  async view(user: Holder, lang?: string): Promise<OnboardingView> {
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

    let checklist: Checklist | null = null;
    if (isOwner) {
      // Guide masqué : la base n'est pas interrogée (il suffit de savoir qu'il est masqué).
      const facts = state.checklistHiddenAt ? {} : await this.facts(user.userId, pendingSteps(state, user.modules));
      const reached = newlyReached(state, facts);
      if (reached.length) {
        state = { ...state, reached: [...(state.reached || []), ...reached] };
        await this.ds.query(`UPDATE "users" SET "onboarding" = coalesce("onboarding", '{}'::jsonb) || jsonb_build_object('reached', $2::jsonb) WHERE "id" = $1`, [user.actorId, JSON.stringify(state.reached)]);
      }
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

  async update(user: Holder, body: unknown, lang?: string): Promise<OnboardingView> {
    if (!OnboardingService.concerned(user?.role)) return DISABLED;
    const patch = cleanPatch(body, { owner: !user.isTeamMember });
    if (!patch) throw new BadRequestException('Rien à modifier.');
    await this.ds.transaction(async (em) => {
      const actor = await this.actor(user.actorId, em, true);
      if (!actor) throw new NotFoundException('Compte introuvable');
      const next: OnboardingState = applyPatch(readState(actor.onboarding), patch, new Date().toISOString());
      await em.query(`UPDATE "users" SET "onboarding" = $2::jsonb WHERE "id" = $1`, [user.actorId, JSON.stringify(next)]);
    });
    return this.view(user, lang);
  }
}

@ApiTags('Accueil')
@ApiBearerAuth()
@Controller('onboarding')
@UseGuards(JwtAuthGuard)
export class OnboardingController {
  constructor(private readonly svc: OnboardingService) {}

  @Get()
  @ApiOperation({ summary: 'Accueil de la personne connectée : visite guidée à afficher, guide de démarrage (étapes cochées d’après les données), astuces de page. À la première ouverture du propriétaire, dépose les messages de bienvenue dans la cloche (lang = langue de l’écran).' })
  view(@Request() req: AuthedRequest, @Query('lang') lang?: string) {
    return this.svc.view(req.user, lang);
  }

  @Patch()
  @ApiOperation({ summary: 'Visite vue (welcomeSeen), guide de démarrage masqué ou réaffiché (checklistHidden), étape passée ou reprise (check / uncheck), première conversation avec l’assistant IA (aiUsed), astuce lue (tipSeen), astuces désactivées (tipsOff) ou réaffichées (tipsReset)' })
  update(@Request() req: AuthedRequest, @Body() body: any, @Query('lang') lang?: string) {
    return this.svc.update(req.user, body, lang);
  }
}

@Module({
  controllers: [OnboardingController],
  providers: [OnboardingService],
  exports: [OnboardingService],
})
export class OnboardingModule {}
