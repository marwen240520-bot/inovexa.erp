'use strict';

const IS_DEV = process.env.NODE_ENV === 'development';
const IS_PROD = process.env.NODE_ENV === 'production';

const { normaliseSiteUrl, hostRedirects, twinHost } = require('./lib/site/siteHost');
const { legacyHtmlRedirects } = require('./lib/site/legacyUrls');

// Pages publiques traduites (voir lib/site/paths.ts) : elles existent aussi sous /en/… et /es/… ; le français n'a pas de préfixe.
const PUBLIC_PAGES = ['products', 'about', 'contact', 'privacy', 'terms', 'blog', 'sectors', 'markets'];
const PUBLIC_LANGS_WITH_PREFIX = ['en', 'es'];

// Écrans privés ou sans contenu à référencer : « noindex » dans l'en-tête de réponse (en plus de la balise meta des layouts).
// Ils ne sont pas interdits dans robots.txt : un moteur doit pouvoir les lire pour obéir à « noindex » (voir app/robots.ts).
const NOINDEX_SOURCES = [
  '/auth/login',
  '/auth/forgot-password',
  '/auth/verify-email',
  '/reset-password',
  '/setup',
  '/account/:path*',
  '/dashboard/:path*',
  '/admin/:path*',
  '/transporteur/:path*',
];

// Pas d'adresse d'API « par défaut » en production : un build sans NEXT_PUBLIC_API_URL parlerait au mauvais serveur.
// Les déploiements d'APERÇU de Vercel (VERCEL_ENV=preview) sont tolérés : ils ne servent pas de vrais clients.
if (IS_PROD && !process.env.NEXT_PUBLIC_API_URL && process.env.VERCEL_ENV !== 'preview') {
  throw new Error('NEXT_PUBLIC_API_URL est obligatoire pour construire l’interface en production (ex. https://api.votre-domaine.tn).');
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const API_HOST = (() => {
  try {
    return new URL(API_URL).host;
  } catch {
    return 'localhost:3001';
  }
})();

const API_PROTOCOL = (() => {
  try {
    return new URL(API_URL).protocol;
  } catch {
    return 'http:';
  }
})();

const SECURITY_HEADERS = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
  {
    key: 'X-XSS-Protection',
    value: '1; mode=block',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    // microphone=(self) : la recherche vocale du tableau de bord utilise le micro (demande d'autorisation au clic).
    value: 'camera=(), microphone=(self), geolocation=(), interest-cohort=()',
  },
  ...(IS_PROD
    ? [
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=63072000; includeSubDomains; preload',
        },
      ]
    : []),
];

const nextConfig = {
  reactStrictMode: true,
  compress: true,
  output: 'standalone',
  // Le dépôt contient aussi un package-lock.json à la racine : on fixe la racine sur ce dossier
  // (comportement de Next 14) au lieu de laisser Next.js 16 la deviner.
  outputFileTracingRoot: __dirname,
  generateEtags: true,
  poweredByHeader: false,

  experimental: {
    // Les pages sont dynamiques (nonce CSP) mais leurs données sont chargées dans le navigateur :
    // la structure d'une page déjà visitée peut être réutilisée 3 min sans repasser par le serveur
    // (retour sur une page = instantané). Valeur par défaut de Next 14 : 30 s.
    staleTimes: {
      dynamic: 180,
      static: 300,
    },
  },
  staticPageGenerationTimeout: 120,
  pageExtensions: ['tsx', 'ts', 'jsx', 'js'],

  env: {
    NEXT_PUBLIC_API_URL: API_URL,
    NEXT_PUBLIC_APP_NAME: 'Inovexa ERP',
    NEXT_PUBLIC_APP_VERSION: '2.0.0',
    NEXT_PUBLIC_APP_DESCRIPTION: 'Solution ERP nouvelle génération',
  },

  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 64, 128, 256, 384],
    minimumCacheTTL: IS_PROD ? 3600 : 60,
    dangerouslyAllowSVG: true,

    remotePatterns: [
      {
        protocol: API_PROTOCOL.replace(':', ''),
        hostname: API_HOST.split(':')[0],
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '3000',
      },
      {
        protocol: 'https',
        hostname: 'flagcdn.com',
      },
    ],
  },

  webpack(config, { isServer, dev }) {
    config.module.exprContextCritical = false;

    config.devtool = dev
      ? 'cheap-module-source-map'
      : false;

    if (!isServer) {
      config.resolve.fallback = {
        fs: false,
        net: false,
        tls: false,
        path: false,
        os: false,
        crypto: false,
      };
    }

    if (!dev && !isServer) {
      config.optimization = {
        ...config.optimization,
        moduleIds: 'deterministic',
        chunkIds: 'deterministic',
      };
    }

    return config;
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: SECURITY_HEADERS,
      },
      // /_next/static : Next.js envoie déjà « public, max-age=31536000, immutable » en production.
      // Next.js 16 déconseille de redéfinir cet en-tête (il perturbe le mode développement).
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, max-age=0',
          },
        ],
      },
      ...NOINDEX_SOURCES.map((source) => ({
        source,
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      })),
      // Images et traductions de /public : gardées en cache par le navigateur au lieu d'être
      // revalidées à chaque visite (le logo apparaît sur toutes les pages).
      {
        source: '/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      // Image de fond de l'accueil (scripts/generate-seo-images.mjs) : le nom contient l'empreinte du fichier, il change si l'image change :
      // un an, sans revalidation. Placée APRÈS la règle « /images/:path* » pour que sa valeur l'emporte.
      {
        source: '/images/hero/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      // Vidéos de démonstration (public/videos, 25 Mo chacune, noms sans empreinte) : une semaine en cache navigateur, puis revalidation en
      // arrière-plan pendant un jour. Sans cette règle, Next.js envoie « max-age=0 » et chaque lecture repose la question au serveur.
      {
        source: '/videos/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=604800, stale-while-revalidate=86400',
          },
        ],
      },
      // Drapeaux des pays (public/flags, 250 petits SVG de moins de 6 Ko, un par code ISO) : une semaine en cache navigateur, puis revalidation
      // en arrière-plan. Les noms ne portent pas d'empreinte : un an « immutable » garderait un fichier corrigé invisible trop longtemps.
      {
        source: '/flags/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=604800, stale-while-revalidate=2592000',
          },
        ],
      },
      {
        source: '/logo.png',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/locales/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, stale-while-revalidate=86400',
          },
        ],
      },
    ];
  },

  // /en/products et /es/products affichent la page /products dans la langue de l'adresse : proxy.ts pose l'en-tête « x-lang »
  // d'après le préfixe et lib/requestLanguage.ts le lit. Seules les pages publiques existent sous un préfixe (le reste donne une 404).
  async rewrites() {
    const rules = [];
    for (const lang of PUBLIC_LANGS_WITH_PREFIX) {
      rules.push({ source: `/${lang}`, destination: '/' });
      for (const page of PUBLIC_PAGES) rules.push({ source: `/${lang}/${page}`, destination: `/${page}` });
      rules.push({ source: `/${lang}/blog/:slug`, destination: '/blog/:slug' });
      rules.push({ source: `/${lang}/sectors/:slug`, destination: '/sectors/:slug' });
      rules.push({ source: `/${lang}/markets/:slug`, destination: '/markets/:slug' });
    }
    return { beforeFiles: rules };
  },

  // Inovexa ERP est gratuit et 100 % en ligne : les anciennes pages de tarifs et d'abonnement n'existent plus.
  // Redirections permanentes pour les liens déjà partagés, les favoris et les moteurs de recherche.
  async redirects() {
    return [
      // Anciennes adresses « .html » de l'ancien site (/products.html, /blog-best-open-source-erp.html…), toujours dans l'index de Google :
      // 301 vers la page qui les remplace (voir lib/site/legacyUrls.js). Placées AVANT la redirection d'hôte : sur « inovexa-erp.com » (sans www),
      // elles mènent directement à l'adresse finale en www, en une seule étape. Seules les adresses connues sont redirigées : le fichier de
      // vérification de la Search Console (public/google….html) n'est jamais touché.
      ...legacyHtmlRedirects(
        IS_PROD && String(process.env.SITE_HOST_REDIRECT || '').trim().toLowerCase() !== 'off'
          ? (() => {
              const origin = normaliseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
              return { canonicalOrigin: origin, twinHost: twinHost(new URL(origin).hostname) };
            })()
          : {},
      ),
      // Une seule adresse par page : « inovexa-erp.com » → « www.inovexa-erp.com » (301, chemin et paramètres conservés). Les deux hôtes
      // répondaient 200 : Google voyait deux copies du site. Seulement en production, jamais pour localhost ni pour une adresse IP.
      // SITE_HOST_REDIRECT=off au build la désactive (voir docs/SEO.md).
      ...(IS_PROD ? hostRedirects(normaliseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL), process.env.SITE_HOST_REDIRECT) : []),
      // Le français n'a pas de préfixe d'adresse : « /fr/products » → « /products » (une seule adresse par page).
      { source: '/fr', destination: '/', permanent: true },
      { source: '/fr/:path*', destination: '/:path*', permanent: true },
      { source: '/pricing', destination: '/', permanent: true },
      { source: '/subscription', destination: '/account', permanent: true },
      { source: '/dashboard/billing', destination: '/dashboard/modules', permanent: true },
      { source: '/admin/plans', destination: '/admin', permanent: true },
      { source: '/admin/payments', destination: '/admin', permanent: true },
      // Le tableau de bord du secteur n'existe plus à part : il est le bloc « métier » du tableau de bord unique. Les e-mails d'alertes, les
      // favoris et l'ancien menu y mènent toujours (redirection temporaire : c'est un emplacement, pas un déménagement définitif des pages
      // /dashboard/sector/<module>, qui restent là où elles sont).
      { source: '/dashboard/sector', destination: '/dashboard#metier', permanent: false },
    ];
  },
};

module.exports = nextConfig;