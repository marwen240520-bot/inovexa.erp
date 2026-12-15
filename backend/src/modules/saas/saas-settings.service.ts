import { BadRequestException, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { PlatformSettings } from './entities/saas.entity';
import { Sector, SectorCategory, SectorItem, ServiceOffer } from './entities/sector.entity';
import { MailService } from '../../common/mail/mail.service';
import { User } from '../users/entities/user.entity';
import { CORE_MODULES } from './account-access';
import { runAsSystem } from '../../common/security/tenant-context';
import {
  CATALOG_V1, CATALOG_V2, CATALOG_V3, CATALOG_VERSION, DEFAULT_SECTORS, DEFAULT_SERVICE_OFFERS, DefaultCategory, DefaultSector, basisFor, newSectorOffersV2, newSectorOffersV5,
} from './saas-defaults';

const CACHE_MS = 30_000;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Réglages de la plateforme (code de vérification par email, contacts du support) + création du contenu de départ.
 * Inovexa ERP est gratuit : aucun réglage d'essai, de formule ou de paiement.
 */
@Injectable()
export class SaasSettingsService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Saas');
  private cache: { at: number; value: PlatformSettings } | null = null;

  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly mail: MailService) {}

  async onApplicationBootstrap() {
    // Tâche de la plateforme, hors de toute requête : contexte système déclaré (Row-Level Security en refus par défaut).
    await runAsSystem(async () => {
      try {
        await this.seedDefaults();
      } catch (e: any) {
        // Le serveur doit démarrer même si le contenu de départ n'a pas pu être créé (il sera retenté au prochain démarrage).
        this.logger.warn(`Contenu de départ non créé : ${e?.message || e}`);
      }
      try {
        await this.upgradeDefaults();
      } catch (e: any) {
        this.logger.warn(`Mise à niveau du contenu de départ non faite : ${e?.message || e}`);
      }
    });
  }

  async get(fresh = false): Promise<PlatformSettings> {
    if (!fresh && this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    const repo = this.ds.getRepository(PlatformSettings);
    let row = await repo.findOne({ where: { id: 1 } });
    if (!row) {
      await this.ds.query(`INSERT INTO "platform_settings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING`);
      row = (await repo.findOne({ where: { id: 1 } }))!;
    }
    this.cache = { at: Date.now(), value: row };
    return row;
  }

  /**
   * Le code de vérification par email est-il exigé à l'inscription ? Oui si le réglage est actif ET si le serveur sait
   * envoyer des emails : sans serveur d'envoi, personne ne recevrait son code et tous les nouveaux comptes resteraient
   * fermés. Dès que le SMTP est configuré, la règle s'applique d'elle-même.
   */
  verificationRequired(settings: Pick<PlatformSettings, 'requireEmailVerification'>): boolean {
    return settings.requireEmailVerification === true && this.mail.isConfigured();
  }

  /** Identifiant client Google (public par nature) ; null = connexion Google non configurée. */
  googleClientId(): string | null {
    return (process.env.GOOGLE_CLIENT_ID || '').trim() || null;
  }

  /**
   * Seuls le code de vérification par email et les contacts du support se règlent ici. Tout autre champ (anciens réglages
   * d'essai, de formules ou de paiement) est ignoré.
   */
  async update(patch: Record<string, any>): Promise<PlatformSettings> {
    const current = await this.get(true);
    const next: Partial<PlatformSettings> = {};
    const text = (key: 'supportEmail' | 'supportPhone' | 'supportWhatsapp', max: number) => {
      if (patch[key] === undefined) return;
      const v = patch[key] === null ? '' : String(patch[key]).trim();
      if (v.length > max) throw new BadRequestException(`Texte trop long pour ${key} (${max} caractères maximum).`);
      next[key] = v || null;
    };
    text('supportEmail', 160);
    text('supportPhone', 40);
    text('supportWhatsapp', 40);
    if (next.supportEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next.supportEmail)) throw new BadRequestException('Email de support invalide.');
    // Sans serveur d'envoi la règle reste simplement sans effet (voir verificationRequired) : aucun compte n'est bloqué.
    if (patch.requireEmailVerification !== undefined) next.requireEmailVerification = patch.requireEmailVerification === true;
    if (Object.keys(next).length) await this.ds.getRepository(PlatformSettings).update({ id: current.id }, next);
    this.cache = null;
    return this.get(true);
  }

  /** Crée une seule fois les secteurs, suggestions et prestations de départ (voir saas-defaults.ts). */
  async seedDefaults(): Promise<{ seeded: boolean }> {
    await this.get(true);
    return this.ds.transaction(async (em) => {
      // Verrou sur la ligne des réglages : deux instances qui démarrent ensemble ne créent pas le contenu en double.
      const [row] = await em.query(`SELECT "defaultsSeeded" FROM "platform_settings" WHERE "id" = 1 FOR UPDATE`);
      if (!row || row.defaultsSeeded) return { seeded: false };

      for (let i = 0; i < DEFAULT_SECTORS.length; i++) {
        const s = DEFAULT_SECTORS[i];
        if (await em.findOne(Sector, { where: { code: s.code } })) continue;
        await this.insertSector(em, s, i + 1);
      }
      for (let i = 0; i < DEFAULT_SERVICE_OFFERS.length; i++) {
        const o = DEFAULT_SERVICE_OFFERS[i];
        await em.save(ServiceOffer, em.create(ServiceOffer, {
          ...o, isPublic: false, isActive: true, sortOrder: i + 1,
          basis: o.price === null ? 'Sur devis, selon le volume de données.' : 'Proposition de tarif à valider par l’administrateur.',
        } as any));
      }
      // Une base neuve reçoit directement le contenu courant : rien à mettre à niveau ensuite.
      await em.update(PlatformSettings, { id: 1 }, { defaultsSeeded: true, catalogVersion: CATALOG_VERSION });
      this.cache = null;
      this.logger.log('Contenu de départ créé : secteurs, suggestions, prestations (brouillon).');
      return { seeded: true };
    });
  }

  private async insertSector(em: EntityManager, s: DefaultSector, sortOrder: number): Promise<Sector> {
    const sector = await em.save(Sector, em.create(Sector, {
      code: s.code, name: s.name, nameEn: s.nameEn, description: s.description,
      modules: s.modules, recommendations: s.recommendations, isActive: true, sortOrder,
    }));
    await this.seedCategories(em, sector.id, s.categories, null);
    return sector;
  }

  /**
   * Reporte dans une base DÉJÀ installée les nouveautés du contenu de départ (saas-defaults.ts), une seule fois par
   * version. Règle : ne jamais écraser ce que l'administrateur a modifié.
   *
   * Version 2 :
   *  - modules par secteur : la liste d'un secteur est remplacée seulement si elle est restée celle de la version 1 ;
   *    les comptes de ce secteur reçoivent alors les modules AJOUTÉS (jamais retirés) ;
   *  - nouveaux secteurs (agroalimentaire, automobile, vente en ligne, textile, beauté) : créés avec leurs suggestions
   *    et leur prestation de mise en service (en brouillon), placés avant « Autre activité ».
   *
   * Version 3 :
   *  - nouveaux modules « Rendez-vous » et « Projets » : ajoutés aux secteurs restés à la liste de la version 2, et aux
   *    comptes de ces secteurs ;
   *  - code de vérification par email à l'inscription : activé (sans effet tant que l'envoi d'emails n'est pas configuré).
   *
   * Version 4 : le module Production est retiré (voir upgradeToV4).
   *
   * Version 5 : quatre nouveaux secteurs — hôtellerie, immobilier, énergie, associations (voir upgradeToV5).
   *
   * (Les anciennes étapes qui touchaient aux formules, aux prix d'abonnement et aux moyens de paiement ont été retirées :
   * l'ERP est gratuit.)
   */
  async upgradeDefaults(): Promise<{ upgraded: boolean; from?: number }> {
    await this.get(true);
    return this.ds.transaction(async (em) => {
      const [row] = await em.query(`SELECT "defaultsSeeded", "catalogVersion" FROM "platform_settings" WHERE "id" = 1 FOR UPDATE`);
      const from = Number(row?.catalogVersion) || 1;
      if (!row || !row.defaultsSeeded || from >= CATALOG_VERSION) return { upgraded: false };
      const notes: string[] = [];
      if (from < 2) notes.push(...(await this.upgradeToV2(em)));
      if (from < 3) notes.push(...(await this.upgradeToV3(em)));
      if (from < 4) notes.push(...(await this.upgradeToV4(em)));
      if (from < 5) notes.push(...(await this.upgradeToV5(em)));
      await em.update(PlatformSettings, { id: 1 }, { catalogVersion: CATALOG_VERSION });
      this.cache = null;
      this.logger.log(`Contenu de départ mis à niveau (version ${from} → ${CATALOG_VERSION})${notes.length ? ` : ${notes.join(' ; ')}` : ''}.`);
      return { upgraded: true, from };
    });
  }

  /**
   * Remplace la liste de modules d'un secteur quand elle est restée celle de la version précédente, et donne aux
   * comptes de ce secteur les modules ajoutés (jamais retirés). Tous les modules sont gratuits.
   */
  private async upgradeSectorModules(em: EntityManager, previous: Record<string, string[]>, target: (code: string) => { modules: string[]; recommendations?: string[] } | null): Promise<string[]> {
    const sameSet = (a: unknown, b: readonly string[]) => Array.isArray(a) && a.length === b.length && a.every((x) => b.includes(String(x)));
    const touched: string[] = [];
    for (const [code, before] of Object.entries(previous)) {
      const next = target(code);
      if (!next) continue;
      const sector = await em.findOne(Sector, { where: { code } });
      if (!sector || !sameSet(sector.modules, before)) continue; // absent, ou personnalisé par l'administrateur
      const added = next.modules.filter((m) => !before.includes(m));
      if (!added.length) continue;
      await em.update(Sector, { id: sector.id }, { modules: next.modules, ...(next.recommendations ? { recommendations: next.recommendations } : {}) });
      touched.push(code);
      const owners = await em.find(User, { where: { sector: code, role: 'client' }, select: ['id', 'modules', 'ownerId'] });
      for (const owner of owners) {
        // Compte jamais configuré (aucune clé) : tout est déjà ouvert pour lui, rien à ajouter.
        if (owner.ownerId || !owner.modules || !Object.keys(owner.modules).length) continue;
        const modules = { ...owner.modules };
        let changed = false;
        for (const key of added) {
          if (modules[key] === true || CORE_MODULES.includes(key)) continue;
          modules[key] = true;
          changed = true;
        }
        if (changed) await em.update(User, { id: owner.id }, { modules });
      }
    }
    return touched;
  }

  private async upgradeToV2(em: EntityManager): Promise<string[]> {
    const notes: string[] = [];

    // ── Modules par secteur (cible : la liste de la version 2 ; la version 3 s'applique ensuite) ──
    const recommendations = new Map(DEFAULT_SECTORS.map((d) => [d.code, d.recommendations]));
    await this.upgradeSectorModules(em, CATALOG_V1.sectorModules, (code) =>
      CATALOG_V2.sectorModules[code] ? { modules: CATALOG_V2.sectorModules[code], recommendations: recommendations.get(code) } : null);

    // ── Nouveaux secteurs ──
    const other = await em.findOne(Sector, { where: { code: 'other' } });
    const [{ max }] = await em.query(`SELECT COALESCE(MAX("sortOrder"), 0)::int AS max FROM "sectors" WHERE "code" <> 'other'`);
    let order = Number(max) || 0;
    const created: string[] = [];
    for (const def of DEFAULT_SECTORS) {
      if (CATALOG_V1.sectorModules[def.code] || (await em.findOne(Sector, { where: { code: def.code } }))) continue;
      await this.insertSector(em, def, ++order);
      created.push(def.code);
    }
    if (created.length && other) await em.update(Sector, { id: other.id }, { sortOrder: order + 1 });
    if (created.length) notes.push(`nouveaux secteurs ${created.join(', ')}`);
    const [{ maxOffer }] = await em.query(`SELECT COALESCE(MAX("sortOrder"), 0)::int AS "maxOffer" FROM "service_offers"`);
    let offerOrder = Number(maxOffer) || 0;
    for (const o of newSectorOffersV2()) {
      if (!o.sectorCode || !created.includes(o.sectorCode)) continue;
      await em.save(ServiceOffer, em.create(ServiceOffer, { ...o, isPublic: false, isActive: true, sortOrder: ++offerOrder, basis: 'Proposition de tarif à valider par l’administrateur.' } as any));
    }
    return notes;
  }

  /**
   * Version 4 : le module Production est retiré de l'ERP.
   *  - il disparaît de TOUS les secteurs, même modifiés par l'administrateur (un module qui n'existe plus ne peut pas
   *    rester dans une liste : l'enregistrement d'un secteur serait refusé) ;
   *  - il disparaît des modules activés des comptes (la table production_orders n'est pas touchée : aucune donnée perdue) ;
   *  - les textes de départ qui le citaient sont remplacés quand l'administrateur ne les a pas modifiés.
   */
  private async upgradeToV4(em: EntityManager): Promise<string[]> {
    const sameList = (a: unknown, b: readonly string[]) => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
    const notes: string[] = [];
    const defaults = new Map(DEFAULT_SECTORS.map((d) => [d.code, d]));

    // ── Secteurs ──
    let sectors = 0;
    for (const sector of await em.find(Sector)) {
      const patch: Partial<Sector> = {};
      if (Array.isArray(sector.modules) && sector.modules.includes('production')) {
        const next = sector.modules.filter((m) => m !== 'production');
        if (next.length) patch.modules = next; // une liste vide voudrait dire « tous les modules » : on ne la crée jamais
      }
      const before = CATALOG_V3.sectors[sector.code];
      const def = defaults.get(sector.code);
      if (before && def) {
        if (sector.description === before.description) patch.description = def.description;
        if (sameList(sector.recommendations, before.recommendations)) patch.recommendations = def.recommendations;
      }
      if (Object.keys(patch).length) {
        await em.update(Sector, { id: sector.id }, patch as any);
        sectors++;
      }
    }
    if (sectors) notes.push(`${sectors} secteur(s) sans le module Production`);

    // ── Prestations de mise en service qui citaient les ordres de fabrication ──
    const offers = await em.find(ServiceOffer);
    for (const old of CATALOG_V3.offers) {
      const row = offers.find((o) => o.name === old.name);
      const now = DEFAULT_SERVICE_OFFERS.find((o) => o.sectorCode === old.sectorCode && o.category === 'setup' && o.name !== old.name);
      if (!row || !now) continue;
      await em.update(ServiceOffer, { id: row.id }, { name: now.name, ...(row.description === old.description ? { description: now.description } : {}) } as any);
    }

    // ── Comptes : la clé « production » n'a plus de sens dans les modules activés ──
    const rows: Array<{ id: number; modules: Record<string, boolean> | string | null }> = await em.query(`SELECT "id", "modules" FROM "users" WHERE "modules"::text LIKE '%"production"%'`);
    for (const r of rows) {
      const modules = typeof r.modules === 'string' ? JSON.parse(r.modules) : { ...(r.modules || {}) };
      delete modules.production;
      await em.update(User, { id: r.id }, { modules });
    }
    if (rows.length) notes.push(`${rows.length} compte(s) nettoyé(s)`);
    return notes;
  }

  /**
   * Version 5 : quatre nouveaux secteurs (hôtellerie, immobilier, énergie, associations). Ajoutés avant « Autre activité »,
   * qui reste le dernier. Un secteur déjà présent (créé par l'administrateur sous le même code) n'est jamais touché.
   */
  private async upgradeToV5(em: EntityManager): Promise<string[]> {
    const wanted = ['hospitality', 'realestate', 'energy', 'nonprofit'];
    const other = await em.findOne(Sector, { where: { code: 'other' } });
    const [{ max }] = await em.query(`SELECT COALESCE(MAX("sortOrder"), 0)::int AS max FROM "sectors" WHERE "code" <> 'other'`);
    let order = Number(max) || 0;
    const created: string[] = [];
    for (const def of DEFAULT_SECTORS) {
      if (!wanted.includes(def.code) || (await em.findOne(Sector, { where: { code: def.code } }))) continue;
      await this.insertSector(em, def, ++order);
      created.push(def.code);
    }
    if (created.length && other) await em.update(Sector, { id: other.id }, { sortOrder: order + 1 });
    const [{ maxOffer }] = await em.query(`SELECT COALESCE(MAX("sortOrder"), 0)::int AS "maxOffer" FROM "service_offers"`);
    let offerOrder = Number(maxOffer) || 0;
    for (const o of newSectorOffersV5()) {
      if (!o.sectorCode || !created.includes(o.sectorCode)) continue;
      await em.save(ServiceOffer, em.create(ServiceOffer, { ...o, isPublic: false, isActive: true, sortOrder: ++offerOrder, basis: 'Proposition de tarif à valider par l’administrateur.' } as Partial<ServiceOffer>));
    }
    return created.length ? [`nouveaux secteurs ${created.join(', ')}`] : [];
  }

  private async upgradeToV3(em: EntityManager): Promise<string[]> {
    const notes: string[] = [];

    // ── Rendez-vous et Projets, par secteur (secteurs restés au contenu de la version 2 ; comptes concernés compris) ──
    const defaults = new Map(DEFAULT_SECTORS.map((d) => [d.code, d]));
    const touched = await this.upgradeSectorModules(em, CATALOG_V2.sectorModules, (code) => {
      const def = defaults.get(code);
      return def ? { modules: def.modules, recommendations: def.recommendations } : null;
    });
    if (touched.length) notes.push(`Rendez-vous / Projets ajoutés aux secteurs ${touched.join(', ')}`);

    // ── Code de vérification par email : activé (sans effet tant que le SMTP n'est pas configuré) ──
    await em.update(PlatformSettings, { id: 1 }, { requireEmailVerification: true });
    return notes;
  }

  private async seedCategories(em: EntityManager, sectorId: number, categories: DefaultCategory[], parentId: number | null) {
    for (let c = 0; c < categories.length; c++) {
      const cat = categories[c];
      const saved = await em.save(SectorCategory, em.create(SectorCategory, {
        sectorId, parentId, name: cat.name, description: cat.description || null, isActive: true, sortOrder: c + 1,
      }));
      for (let i = 0; i < cat.items.length; i++) {
        const item = cat.items[i];
        const kind = item.kind || 'product';
        const selling = item.price !== undefined ? item.price : item.cost !== undefined && item.margin !== undefined ? round3(item.cost * (1 + item.margin / 100)) : null;
        await em.save(SectorItem, em.create(SectorItem, {
          sectorId, categoryId: saved.id, kind, name: item.name, description: item.description || null, unit: item.unit || (kind === 'service' ? 'prestation' : 'pièce'),
          purchasePrice: item.cost ?? null, sellingPrice: selling, marginPct: item.margin ?? null, vatRate: null,
          trackLots: !!item.lots, basis: basisFor(item), isActive: true, sortOrder: i + 1,
        }));
      }
      if (cat.children?.length) await this.seedCategories(em, sectorId, cat.children, saved.id);
    }
  }
}
