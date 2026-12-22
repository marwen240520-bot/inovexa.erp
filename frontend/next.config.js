'use strict';

const IS_DEV = process.env.NODE_ENV === 'development';
const IS_PROD = process.env.NODE_ENV === 'production';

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

  // Inovexa ERP est gratuit et 100 % en ligne : les anciennes pages de tarifs et d'abonnement n'existent plus.
  // Redirections permanentes pour les liens déjà partagés, les favoris et les moteurs de recherche.
  async redirects() {
    return [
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