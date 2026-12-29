
import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { LanguageProvider } from "@/contexts/LanguageContext";
import PageTitle from "@/components/ui/PageTitle";
import NavProgress from "@/components/ui/NavProgress";
import ResponsiveTables from "@/components/ui/ResponsiveTables";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { DeviceProvider } from "@/contexts/DeviceContext";
import AppBoot from "@/components/AppBoot";
import { deepMerge, type Lang } from "@/lib/i18n";
import { getRequestLanguage } from "@/lib/requestLanguage";
import { THEMES, THEME_COOKIE, normalizeThemeId, themeCssVars } from "@/lib/themes";
import { HOME_SEO } from "@/components/home/homeSeo";
import { SITE_URL } from "@/lib/site/siteUrl";

const poppins = localFont({
  src: [
    { path: "./fonts/poppins-regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/poppins-medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/poppins-semibold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/poppins-bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/poppins-extrabold.woff2", weight: "800", style: "normal" },
  ],
  display: "swap",
  variable: "--font-poppins",
});

const orbitron = localFont({
  src: [
    { path: "./fonts/orbitron-bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/orbitron-extrabold.woff2", weight: "800", style: "normal" },
    { path: "./fonts/orbitron-black.woff2", weight: "900", style: "normal" },
  ],
  display: "swap",
  variable: "--font-orbitron",
});

import fr from "@/public/locales/fr.json";
import en from "@/public/locales/en.json";
import es from "@/public/locales/es.json";

// @ts-ignore
import "./globals.css";
import "./theme-remap.css";
import "./mobile.css";

const RAW_MESSAGES: Record<Lang, any> = { fr, en, es };
const MERGED_MESSAGES: Partial<Record<Lang, any>> = {};

function messagesFor(lang: Lang) {
  if (!MERGED_MESSAGES[lang]) {
    MERGED_MESSAGES[lang] =
      lang === "en"
        ? RAW_MESSAGES.en
        : deepMerge(RAW_MESSAGES.en, RAW_MESSAGES[lang]);
  }
  return MERGED_MESSAGES[lang];
}

/**
 * Mesures d'audience Vercel : leurs scripts (`/_vercel/insights`, `/_vercel/speed-insights`) n'existent que sur Vercel. Ailleurs
 * (Docker, serveur à soi, intégration continue, développement) ils répondaient 404 à chaque page et laissaient deux erreurs dans la
 * console du navigateur. On ne les charge donc que sur Vercel (variables système `VERCEL` / `VERCEL_ENV`) ou si
 * `ENABLE_VERCEL_ANALYTICS=1` les réclame.
 */
const VERCEL_ANALYTICS = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.ENABLE_VERCEL_ANALYTICS === "1");

const API_ORIGIN = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").origin;
  } catch {
    return "";
  }
})();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f4f6",
};

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getRequestLanguage();

  return {
    metadataBase: new URL(SITE_URL),
    applicationName: "Inovexa ERP",
    title: "Inovexa ERP",
    description: HOME_SEO[lang].description,
    // Icône du site : /favicon.ico (adresse que les navigateurs et les outils demandent d'eux-mêmes), un PNG 96×96 (multiple de 48, taille
    // conseillée par Google pour l'icône affichée dans les résultats) et le PNG d'origine. Les trois sont générés à partir du même logo.
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48" },
        { url: "/images/icons/favicon-96.png", sizes: "96x96", type: "image/png" },
        { url: "/images/favicon.png", sizes: "256x256", type: "image/png" },
      ],
      apple: [{ url: "/images/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    openGraph: { siteName: "Inovexa ERP", type: "website" },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const h = await headers();
  h.get("x-nonce");

  const jar = await cookies();
  // Pages publiques : la langue de l'adresse (/en/…, /es/…, sinon français) ; autres pages : cookie puis navigateur.
  const language = await getRequestLanguage();
  const themeId = normalizeThemeId(jar.get(THEME_COOKIE)?.value);
  const theme = THEMES[themeId];
  const ua = h.get("user-agent") || "";
  const isMobileHint =
    h.get("sec-ch-ua-mobile") === "?1" ||
    /Mobi|Android.+Mobile|iPhone|iPod/i.test(ua);

  const htmlStyle = {
    ...themeCssVars(theme),
    colorScheme: theme.mode === "light" ? "light" : "dark",
  } as React.CSSProperties;

  return (
    <html
      lang={language}
      data-theme={themeId}
      data-mode={theme.mode === "light" ? "light" : "dark"}
      className={`${poppins.variable} ${orbitron.variable}`}
      style={htmlStyle}
      suppressHydrationWarning
    >
      <head>
        <link rel="icon" href="/images/favicon.png" />
        {API_ORIGIN && (
          <link rel="preconnect" href={API_ORIGIN} crossOrigin="anonymous" />
        )}
        {API_ORIGIN && <link rel="dns-prefetch" href={API_ORIGIN} />}
      </head>

      <body>
        <AppBoot />

        <DeviceProvider isMobileHint={isMobileHint}>
          <LanguageProvider
            initialLanguage={language}
            initialMessages={messagesFor(language)}
          >
            <ThemeProvider initialThemeId={themeId}>
              <PageTitle />
              <NavProgress />
              <ResponsiveTables />
              {children}
            </ThemeProvider>
          </LanguageProvider>
        </DeviceProvider>

        {VERCEL_ANALYTICS && (
          <>
            <Analytics />
            <SpeedInsights />
          </>
        )}
      </body>
    </html>
  );
}