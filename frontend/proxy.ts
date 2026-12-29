import { NextRequest, NextResponse } from 'next/server';
import { LANG_COOKIE } from '@/lib/i18n';
import { MISSING_PAGE_PATH, canonicalPostLocation, isMissingSitePage } from '@/lib/site/knownPaths';
import { LANG_REQUEST_HEADER, decideSiteLanguage } from '@/lib/site/langRouting';
import { GA_MEASUREMENT_ID, analyticsCspSources } from '@/lib/site/analytics';
import { isPublicPath, splitLangPrefix } from '@/lib/site/paths';

const IS_DEV = process.env.NODE_ENV === 'development';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function apiOrigins(): { origin: string; ws: string } {
  try {
    const u = new URL(API_URL);

    let ws: string;

    if (u.protocol === 'https:') {
      ws = 'wss://' + u.host;
    } else {
      ws = 'ws://' + u.host;
    }

    return {
      origin: u.protocol + '//' + u.host,
      ws,
    };
  } catch {
    return {
      origin: 'http://localhost:3001',
      ws: 'ws://localhost:3001',
    };
  }
}

/** Durée du cookie de langue : un an (même valeur que contexts/LanguageContext.tsx). */
const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// Next.js 16 : l'ancien middleware.ts s'appelle désormais proxy.ts (exécuté par Node.js).
export function proxy(request: NextRequest) {
  // Langue des pages publiques (/, /products, /en/…, /es/…) : voir lib/site/langRouting.ts. Une redirection n'a pas besoin de nonce.
  const decision = decideSiteLanguage({
    pathname: request.nextUrl.pathname,
    method: request.method,
    cookieLang: request.cookies.get(LANG_COOKIE)?.value,
    acceptLanguage: request.headers.get('accept-language'),
    userAgent: request.headers.get('user-agent'),
  });
  if (decision.kind === 'redirect') {
    const target = request.nextUrl.clone();
    target.pathname = decision.location;
    const redirection = NextResponse.redirect(target, decision.status);
    if (decision.varies) redirection.headers.set('Vary', 'Accept-Language, Cookie, User-Agent');
    return redirection;
  }

  // Article demandé à une adresse qui n'est pas celle de sa langue (anciennes adresses /blog/<article-anglais>, /blog/<x>-es…) :
  // vraie redirection définitive (308) vers la bonne adresse, que les moteurs de recherche suivent (voir lib/site/knownPaths.ts).
  if (request.method === 'GET' || request.method === 'HEAD') {
    const moved = canonicalPostLocation(request.nextUrl.pathname);
    if (moved) {
      const target = request.nextUrl.clone();
      target.pathname = moved;
      return NextResponse.redirect(target, 308);
    }
  }

  const nonce = Buffer.from(
    crypto.randomUUID()
  ).toString('base64');

  const {
    origin: API_ORIGIN,
    ws: API_WS,
  } = apiOrigins();

  const ALLOW_EVAL =
    process.env.CSP_ALLOW_EVAL === '1';

  let scriptSrc: string[];

  if (IS_DEV) {
    scriptSrc = [
      "'self'",
      "'unsafe-inline'",
      "'unsafe-eval'",
    ];
  } else {
    scriptSrc = [
      "'self'",
      "'nonce-" + nonce + "'",
      "'strict-dynamic'",
    ];

    if (ALLOW_EVAL) {
      scriptSrc.push("'unsafe-eval'");
    }
  }

  // « Continuer avec Google » (Google Identity Services) : script, cadre du bouton et feuille de style servis par Google.
  // Sans GOOGLE_CLIENT_ID côté API, le bouton n'est pas affiché et rien n'est chargé depuis Google.
  const GOOGLE_GSI = 'https://accounts.google.com/gsi/';
  scriptSrc.push(GOOGLE_GSI + 'client');

  // Mesure d'audience Google Analytics 4 : seulement si un identifiant de mesure existe ET seulement pour les pages publiques (jamais pour les
  // écrans connectés). Sans identifiant, la politique ci-dessous est exactement celle d'avant (voir lib/site/analytics.ts et docs/ANALYTICS.md).
  const analytics = analyticsCspSources(Boolean(GA_MEASUREMENT_ID) && isPublicPath(splitLangPrefix(request.nextUrl.pathname).path));
  scriptSrc.push(...analytics.script);

  // Inovexa ERP est gratuit : aucun script ni aucune fenêtre de prestataire de paiement n'est autorisé.

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],

    'script-src': scriptSrc,

    'style-src': [
      "'self'",
      "'unsafe-inline'",
      GOOGLE_GSI + 'style',
    ],

    'img-src': [
      "'self'",
      'data:',
      'blob:',
      'https://flagcdn.com',
      // Photos des produits de démonstration (liens Unsplash, voir backend/src/modules/admin/demo-product-images.ts)
      'https://images.unsplash.com',
      API_ORIGIN,
      ...analytics.img,
    ],

    'font-src': [
      "'self'",
      'data:',
    ],

    'connect-src': [
      "'self'",
      'data:',
      'blob:',
      API_ORIGIN,
      API_WS,
      GOOGLE_GSI,
      ...analytics.connect,
    ],

    'media-src': ["'self'"],

    'object-src': ["'none'"],

    'frame-src': ["'self'", GOOGLE_GSI],

    'frame-ancestors': ["'self'"],

    'worker-src': [
      "'self'",
      'blob:',
    ],

    'base-uri': ["'self'"],

    'form-action': ["'self'"],

    // Relevé des violations (fichier + ligne responsables) : voir app/api/csp-report/route.ts
    'report-uri': ['/api/csp-report'],
  };

  if (IS_DEV) {
    directives['connect-src'].push('ws:');
  } else {
    directives['upgrade-insecure-requests'] = [];
  }

  const csp = Object.entries(directives)
    .map(([key, values]) => {
      if (values.length > 0) {
        return key + ' ' + values.join(' ');
      }

      return key;
    })
    .join('; ');

  const requestHeaders = new Headers(
    request.headers
  );

  // Un client ne peut pas imposer la langue : l'en-tête n'est posé que d'après l'adresse (jamais recopié de la requête).
  requestHeaders.delete(LANG_REQUEST_HEADER);
  if (decision.lang) requestHeaders.set(LANG_REQUEST_HEADER, decision.lang);

  requestHeaders.set(
    'x-nonce',
    nonce
  );

  requestHeaders.set(
    'Content-Security-Policy',
    csp
  );

  // Édition ou article inexistant : la réponse porte le vrai statut 404 (voir lib/site/knownPaths.ts). La page 404 s'affiche à l'adresse
  // demandée, dans la langue de cette adresse, avec le même nonce et les mêmes règles de sécurité que les autres pages.
  const response = isMissingSitePage(request.nextUrl.pathname)
    ? NextResponse.rewrite(new URL(MISSING_PAGE_PATH, request.url), { request: { headers: requestHeaders } })
    : NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      });

  response.headers.set(
    'Content-Security-Policy',
    csp
  );

  if (decision.setCookie) {
    response.cookies.set(LANG_COOKIE, decision.setCookie, { path: '/', maxAge: LANG_COOKIE_MAX_AGE, sameSite: 'lax' });
  }
  if (decision.varies) response.headers.set('Vary', 'Accept-Language, Cookie, User-Agent');

  return response;
}

export const config = {
  matcher: [
    {
      source:
        '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|avif|ico|txt|xml|mp4|webm|webmanifest)$).*)',

      missing: [
        {
          type: 'header',
          key: 'next-router-prefetch',
        },
        {
          type: 'header',
          key: 'purpose',
          value: 'prefetch',
        },
      ],
    },
  ],
};