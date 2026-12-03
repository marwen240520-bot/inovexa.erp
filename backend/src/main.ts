import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import {
  json,
  urlencoded,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import compression = require('compression');
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { JwtService } from '@nestjs/jwt';
import { allowedOrigins } from './common/origins';
import { trustProxyHops } from './common/security/proxy';
import { securityChecks, securitySummary } from './common/security/security-report';
import { collectSecurityFacts } from './common/security/security-facts';
import { SESSION_COOKIE_HEADER, csrfGuard, extractToken, sessionCookieUpgrade } from './common/security/session-cookie';
import { tenantRequestScope } from './common/security/tenant-context';
import { JsonLogger, PRODUCTION_LOG_LEVELS } from './common/json-logger';
import { AppValidationPipe } from './common/validation';
import { initSentry, reportError } from './common/observability/sentry';

async function bootstrap() {
  initSentry(); // inerte sans SENTRY_DSN
  const production = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, production ? { logger: new JsonLogger('Inovexa', { logLevels: PRODUCTION_LOG_LEVELS }) } : {});

  // Une erreur non rattrapée ne doit jamais disparaître en silence : elle est journalisée (et reprise par Sentry si vous l'ajoutez).
  process.on('unhandledRejection', (reason) => { console.error('unhandledRejection', reason); reportError(reason, { source: 'unhandledRejection' }); });

  // Derrière un reverse-proxy (Render, Railway, Vercel…) : l'adresse IP réelle vient de X-Forwarded-For.
  // Un seul relais par défaut ; TRUST_PROXY=2 derrière un CDN supplémentaire, TRUST_PROXY=0 sans relais (voir common/security/proxy.ts).
  app.set('trust proxy', trustProxyHops());
  app.enableShutdownHooks(); // arrêt propre : la file de tâches termine ce qu'elle a en cours

  // Express 5 lit les paramètres d'URL en mode « simple » : on garde le mode « extended » d'Express 4
  // (ex. ?filtre[statut]=payee → { filtre: { statut: 'payee' } } et ?ids[]=1&ids[]=2 → { ids: ['1', '2'] }).
  app.set('query parser', 'extended');

  // 🛡️ En-têtes de sécurité (HSTS, X-Content-Type-Options, X-Frame-Options…).
  // Les images /uploads sont affichées par le site (autre origine) : d'où cross-origin.
  const swaggerEnabled = process.env.ENABLE_SWAGGER === 'true' || process.env.NODE_ENV !== 'production';
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: swaggerEnabled ? false : undefined,
    }),
  );

  // ⚡ Compression gzip des réponses (listes JSON de ventes, produits, clients…) :
  // 5 à 10 fois moins de données à transférer vers le navigateur.
  // Les flux SSE (text/event-stream) ne sont pas compressés pour rester en temps réel.
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        const type = String(res.getHeader('Content-Type') || '');
        if (type.includes('text/event-stream')) return false;
        return compression.filter(req, res);
      },
    }),
  );

  // Taille des corps de requête (Express limite à 100 Ko par défaut).
  // Routes ouvertes sans connexion (inscription, connexion, site public) : 200 Ko suffisent largement.
  // La limite de 50 Mo ci-dessous ne sert qu'aux imports et aux photos des utilisateurs connectés.
  app.use(['/auth', '/public'], json({ limit: '200kb' }));
  // Ailleurs, le corps est lu AVANT que l'accès soit vérifié : sans session valide, 200 Ko aussi. Sinon n'importe qui pourrait faire
  // lire des corps de 50 Mo au serveur (mémoire et processeur) sur des routes qu'il n'a même pas le droit d'appeler.
  const sessions = app.get(JwtService, { strict: false });
  const hasValidSession = (req: Request): boolean => {
    const token = extractToken(req);
    if (!token) return false;
    try {
      sessions.verify(token);
      return true;
    } catch {
      return false;
    }
  };
  const parsers = {
    small: { json: json({ limit: '200kb' }), form: urlencoded({ extended: true, limit: '200kb' }) },
    large: { json: json({ limit: '50mb' }), form: urlencoded({ extended: true, limit: '50mb' }) },
  };
  app.use((req: Request, res: Response, next: NextFunction) => {
    const size = hasValidSession(req) ? parsers.large : parsers.small;
    size.json(req, res, (err?: any) => (err ? next(err) : size.form(req, res, next)));
  });

  // Express 5 laisse req.body à undefined quand la requête n'a pas de corps (Express 4 donnait {}) :
  // on garde l'ancien comportement pour les contrôleurs qui lisent body.xxx sans vérification.
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.body === undefined) req.body = {};
    next();
  });

  // Row-Level Security : chaque requête ouvre son propre contexte de société (« toutes » tant que personne n'est authentifié ;
  // JwtAuthGuard le restreint ensuite). Placé APRÈS la lecture des corps : le contexte ne se perd pas dans leurs flux.
  app.use(tenantRequestScope);

  // Anti-CSRF des requêtes qui n'ont que le cookie de session (actif avec la session par cookie, par défaut en production).
  app.use(csrfGuard);
  // Cookie de session confirmé pour ce navigateur → l'interface abandonne sa copie lisible du jeton (voir session-cookie.ts).
  app.use(sessionCookieUpgrade);

  app.enableCors({
    origin: allowedOrigins(),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
    // L'interface lit cet en-tête pour abandonner sa copie du jeton quand le cookie HttpOnly est confirmé.
    exposedHeaders: [SESSION_COOKIE_HEADER],
    // ⚡ Le navigateur garde la réponse de pré-vérification CORS (OPTIONS) pendant 2 h :
    // chaque appel avec en-tête Authorization ne fait plus qu'UN aller-retour au lieu de deux.
    maxAge: 7200,
  });

  // Liste blanche : dans un corps décrit par un DTO, tout champ NON déclaré est retiré avant d'atteindre le contrôleur
  // (id, userId, totaux, dates… envoyés par un client ne peuvent pas être écrits en base) — ou refusé (400) pour les DTO
  // marqués @StrictFields(). Voir common/validation.ts. Les quelques corps sans DTO passent par une liste blanche dans leur
  // service (clean(), EDITABLE, allowedFields…).
  app.useGlobalPipes(new AppValidationPipe());

  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });

  // 📘 Documentation interactive de l'API (OpenAPI / Swagger) : /api/docs
  if (swaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle('Inovexa ERP — API')
      .setDescription('API REST de l’ERP : ventes, achats, stock multi-dépôts, documents commerciaux, comptabilité, paie… Authentifiez-vous avec POST /auth/login puis « Authorize » avec le jeton.')
      .setVersion('2.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config), { swaggerOptions: { persistAuthorization: true } });
  }

  const port = process.env.PORT || 3001;
  await app.listen(port);
  console.log(`🚀 Server running on port ${port}`);

  // Rapport de sécurité au démarrage : ce qui est à corriger apparaît dans les journaux de l'hébergeur (jamais de secret).
  try {
    const checks = securityChecks(await collectSecurityFacts(app));
    const summary = securitySummary(checks);
    for (const c of checks.filter((x) => !x.ok)) console.warn(`${c.level === 'error' ? '🔴' : '🟠'} Sécurité [${c.key}] ${c.message}`);
    if (process.env.NODE_ENV === 'production') console.log(`🔒 Sécurité : ${summary.errors} erreur(s), ${summary.warnings} avertissement(s).`);
  } catch (e: any) {
    console.warn(`Rapport de sécurité indisponible : ${e?.message || e}`);
  }
}
bootstrap();
