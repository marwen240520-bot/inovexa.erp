"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { useResponsive } from "@/hooks/useResponsive";
import { useTheme } from "@/contexts/ThemeContext";
import ThemeToggle from "@/components/ui/ThemeToggle";
import GlobalSearch from "@/components/GlobalSearch";
import NotificationBell from "@/components/erp/NotificationBell";
import GettingStarted from "@/components/onboarding/GettingStarted";
import HomeDashboard from "@/components/dashboard/HomeDashboard";
import RoleHome from "@/components/dashboard/RoleHome";
import Spinner from "@/components/ui/Spinner";
import { Caveat } from "next/font/google";
import { USER_KEY, clearSession, getStoredUser, isPlatformAdmin } from "@/lib/session";
import { getToken } from "@/lib/token";

// Seuls ces champs du profil sont gardés dans le navigateur : la réponse complète de /users/profile (dates, état du
// compte, réglages internes) n'a rien à y faire. Les champs posés à la connexion (secteur, droits…) sont conservés,
// et tout le reste d'un ancien enregistrement est écarté.
const PROFILE_FIELDS = ["id", "email", "name", "role", "companyName", "phone", "avatar", "modules"] as const;
const SESSION_FIELDS = ["isTeamMember", "ownerId", "sector", "twoFactorEnabled", "permissions"] as const;
function storeProfile(profile: Record<string, any>) {
  const previous: Record<string, any> = getStoredUser() || {};
  const next: Record<string, any> = {};
  for (const key of SESSION_FIELDS) if (previous[key] !== undefined) next[key] = previous[key];
  for (const key of PROFILE_FIELDS) if (profile[key] !== undefined) next[key] = profile[key];
  try { localStorage.setItem(USER_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
}

// ✅ Police manuscrite — même police que « Votre ERP, partout avec vous. » sur la home
const handwriting = Caveat({
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
  variable: "--font-caveat",
});

// --- SVG ICONS (en-tête) -----------------------------------------------------
const Icons = {
  Sun: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
      <line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
    </svg>
  ),
  Cloud: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>
    </svg>
  ),
  Moon: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
    </svg>
  ),
  Calendar: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
    </svg>
  ),
  User: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
    </svg>
  ),
  Settings: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"/>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>
  ),
  LogOut: () => (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
  ),
};

const Icon = ({ name, size = "1em", color = "currentColor", style = {} }: { name: keyof typeof Icons; size?: string; color?: string; style?: React.CSSProperties }) => {
  const Comp = Icons[name];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: size, color, lineHeight: 1, ...style }}>
      <Comp />
    </span>
  );
};

/**
 * Page d'accueil de l'espace (« /dashboard ») : l'en-tête (salutation, recherche, notifications, thème, profil), le guide de démarrage,
 * puis LE tableau de bord (components/dashboard/HomeDashboard.tsx) : chiffres clés, tableau de bord du métier et indicateurs des modules
 * ouverts de la société. Il n'y a plus de « vue générale » séparée ni de tableau de bord du secteur à part : tout est ici.
 */
export default function DashboardPage() {
  const router = useRouter();
  const { t, language } = useLanguage();
  const { theme } = useTheme();
  const { isMobile, isTablet, isDesktop } = useResponsive();
  const [user, setUser] = useState<any>(null);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [imageTimestamp, setImageTimestamp] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    return Number(localStorage.getItem("avatarVersion")) || 0;
  });
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [imageError, setImageError] = useState(false);
  // Le HTML du serveur est un spinner : la page (qui lit le profil gardé dans le navigateur) apparaît au montage.
  const [booted, setBooted] = useState(false);
  const clientHome = !isPlatformAdmin(user?.role) && user?.role !== "transporteur";

  const getTempTranslation = (key: string): string => {
    const translations: Record<string, Record<string, string>> = {
      "common.profile": { fr: "Profil", en: "Profile", es: "Perfil" },
      "common.settings": { fr: "Paramètres", en: "Settings", es: "Ajustes" }
    };
    if (translations[key] && translations[key][language]) return translations[key][language];
    const translated = t(key);
    return translated !== key ? translated : key;
  };

  const getResponsiveStyle = () => {
    if (isMobile) {
      return { headerTitleSize: "18px", headerEmojiSize: "20px", headerNameSize: "14px", dateSize: "9px", profileImageSize: "40px", profileImageRadius: "12px", sectionMargin: "16px" };
    } else if (isTablet) {
      return { headerTitleSize: "22px", headerEmojiSize: "24px", headerNameSize: "18px", dateSize: "11px", profileImageSize: "60px", profileImageRadius: "20px", sectionMargin: "20px" };
    }
    return { headerTitleSize: "24px", headerEmojiSize: "28px", headerNameSize: "20px", dateSize: "12px", profileImageSize: "75px", profileImageRadius: "25px", sectionMargin: "24px" };
  };

  const responsive = getResponsiveStyle();

  const loadUserFromBackend = async () => {
    const token = getToken();
    if (!token) return null;
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/users/profile`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const userData = await res.json();
        storeProfile(userData);
        return userData;
      }
    } catch(e) { console.error("Erreur chargement utilisateur:", e); }
    return null;
  };

  const refreshUserData = async () => {
    const freshUser = await loadUserFromBackend();
    if (freshUser) {
      setUser(freshUser);
      const fresh = freshUser.avatar || freshUser.profileImage;
      if (fresh) {
        setProfileImage(fresh);
        setImageError(false);
        setImageTimestamp(Number(localStorage.getItem("avatarVersion")) || 0);
      } else { setProfileImage(null); }
    } else {
      const userData = localStorage.getItem("user");
      if (userData) {
        const u = JSON.parse(userData);
        setUser(u);
        const img = u.avatar || u.profileImage; if (img) { setProfileImage(img); setImageError(false); setImageTimestamp(Number(localStorage.getItem("avatarVersion")) || 0); }
      }
    }
  };

  const avatarSrc = (img: string | null) => {
    if (!img) return "";
    const base = process.env.NEXT_PUBLIC_API_URL;
    if (img.startsWith("http")) return `${img}?t=${imageTimestamp}`;
    if (img.includes("/uploads/")) return `${base}${img}?t=${imageTimestamp}`;
    return `${base}/uploads/avatars/${img}?t=${imageTimestamp}`;
  };

  const getLocale = () => {
    switch(language) {
      case 'fr': return 'fr-FR';
      case 'es': return 'es-ES';
      default: return 'en-US';
    }
  };

  const getCurrentDate = () => {
    const now = new Date();
    const locale = getLocale();
    const options: Intl.DateTimeFormatOptions = isMobile ?
      { weekday: "short", day: "numeric", month: "short" } :
      { weekday: "long", year: "numeric", month: "long", day: "numeric" };
    let dateStr = now.toLocaleDateString(locale, options);
    if (language === 'fr' && dateStr) dateStr = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
    return dateStr;
  };

  const getWeatherIcon = (): keyof typeof Icons => {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 12) return "Sun";
    if (hour >= 12 && hour < 18) return "Cloud";
    return "Moon";
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t("dashboard.goodMorning") || "Bonjour";
    if (hour < 18) return t("dashboard.goodAfternoon") || "Bon après-midi";
    return t("dashboard.goodEvening") || "Bonsoir";
  };

  useEffect(() => {
    const token = getToken();
    if (!token) router.push("/auth/login");
    const initPage = async () => {
      const userData = localStorage.getItem("user");
      if (userData) { try { const u = JSON.parse(userData); setUser(u); const ui = u.avatar || u.profileImage; if (ui) { setProfileImage(ui); setImageError(false); setImageTimestamp(Number(localStorage.getItem("avatarVersion")) || 0); } } catch { /* profil local illisible */ } }
      // Ancien cache local : supprimé (le tableau de bord charge désormais comme la page Ventes)
      try { Object.keys(localStorage).filter(k => k.startsWith("dashboardCache:")).forEach(k => localStorage.removeItem(k)); } catch { /* stockage indisponible */ }
      const freshUser = await loadUserFromBackend();
      if (freshUser) { setUser(freshUser); const fi = freshUser.avatar || freshUser.profileImage; if (fi) { setProfileImage(fi); setImageError(false); setImageTimestamp(Number(localStorage.getItem("avatarVersion")) || 0); } }
    };
    initPage();
    setBooted(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    window.addEventListener("storage", refreshUserData);
    window.addEventListener("focus", refreshUserData);
    return () => { window.removeEventListener("storage", refreshUserData); window.removeEventListener("focus", refreshUserData); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getInitials = (name: string) => {
    if (!name) return "?";
    return name.charAt(0).toUpperCase();
  };

  const mainContainerStyle = {
    flex: 1,
    margin: 0,
    marginLeft: isMobile ? "0" : "0px",
    padding: isMobile ? "10px" : "16px",
    paddingBottom: isMobile ? "70px" : "16px",
    width: isMobile ? "100%" : "auto",
    minHeight: "100vh",
    overflowX: "hidden" as const,
    background: theme.background
  };

  const innerContainerStyle = {
    maxWidth: isMobile ? "100%" : "1400px",
    margin: "0 auto",
    width: "100%",
    padding: isMobile ? "0" : "20px",
    // Tableau de bord affiché à 90 % (plus de contenu visible) sur bureau et tablette
    zoom: isMobile ? 1 : 0.9,
  };

  // Bloc profil (photo + menu) : à droite de la barre d'outils sur ordinateur, en haut à droite du header sur mobile
  const profileBlock = (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
                  <div style={{ position: "relative" }}>
                    <div 
                      onClick={() => setShowProfileMenu(!showProfileMenu)} 
                      style={{ cursor: "pointer", transition: "transform 0.3s ease", transform: showProfileMenu ? "scale(1.05)" : "scale(1)", WebkitTapHighlightColor: "transparent" }}
                    >
                      {profileImage && !imageError ? (
                        <img 
                          src={avatarSrc(profileImage)} 
                          alt="Profile" 
                          style={{ width: responsive.profileImageSize, height: responsive.profileImageSize, borderRadius: responsive.profileImageRadius, objectFit: "cover" }}
                          onError={() => { setImageError(true); refreshUserData(); }} 
                          loading="lazy" 
                        />
                      ) : (
                        <div style={{ width: isMobile ? "40px" : responsive.profileImageSize, height: isMobile ? "40px" : responsive.profileImageSize, borderRadius: isMobile ? "12px" : responsive.profileImageRadius, background: theme.gradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: isMobile ? "16px" : "20px", fontWeight: "bold", color: "white" }}>
                          {getInitials(user?.name)}
                        </div>
                      )}
                    </div>

                    {showProfileMenu && (
                      <div className="profile-menu" style={{ position: "absolute", top: isMobile ? "45px" : "60px", right: "0", background: theme.surface, borderRadius: "16px", border: `1px solid ${theme.border}`, minWidth: isMobile ? "160px" : "200px", overflow: "hidden", zIndex: 1000, boxShadow: "0 10px 40px rgba(17,24,39,0.18)" }}>
                        <div style={{ padding: "12px", borderBottom: `1px solid ${theme.border}`, display: "flex", alignItems: "center", gap: "10px" }}>
                          {profileImage && !imageError ? (
                            <img src={avatarSrc(profileImage)} alt="Profile" style={{ width: "35px", height: "35px", borderRadius: "17px", objectFit: "cover" }} onError={() => setImageError(true)} />
                          ) : (
                            <div style={{ width: "35px", height: "35px", borderRadius: "17px", background: theme.gradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "16px", fontWeight: "bold", color: "white" }}>{getInitials(user?.name)}</div>
                          )}
                          <div>
                            <div style={{ color: theme.text, fontWeight: "bold", fontSize: isMobile ? "11px" : "13px" }}>{user?.name}</div>
                            <div style={{ color: theme.textSecondary, fontSize: isMobile ? "8px" : "10px" }}>{user?.email}</div>
                          </div>
                        </div>
                        <div onClick={() => { router.push("/dashboard/profile"); setShowProfileMenu(false); setTimeout(() => refreshUserData(), 500); }} style={{ padding: "10px 16px", color: theme.textSecondary, cursor: "pointer", fontSize: isMobile ? "11px" : "12px", display: "flex", alignItems: "center", gap: "8px", transition: "background 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.background = theme.surfaceHover} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                          <Icon name="User" size="0.9em" /> {getTempTranslation("common.profile")}
                        </div>
                        <div onClick={() => { router.push("/dashboard/settings"); setShowProfileMenu(false); }} style={{ padding: "10px 16px", color: theme.textSecondary, cursor: "pointer", fontSize: isMobile ? "11px" : "12px", display: "flex", alignItems: "center", gap: "8px", transition: "background 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.background = theme.surfaceHover} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                          <Icon name="Settings" size="0.9em" /> {getTempTranslation("common.settings")}
                        </div>
                        <div style={{ height: "1px", background: theme.border }} />
                        <div onClick={() => { clearSession(); router.push("/"); setShowProfileMenu(false); }} style={{ padding: "10px 16px", color: "#f87171", cursor: "pointer", fontSize: isMobile ? "11px" : "12px", display: "flex", alignItems: "center", gap: "8px", transition: "background 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.background = theme.surfaceHover} onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                          <Icon name="LogOut" size="0.9em" color="#f87171" /> {t("common.logout")}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
  );

  // Chargement : spinner plein écran jusqu'au montage de la page (le HTML du serveur reste le même : un spinner).
  if (!booted) {
    return <Spinner fullScreen />;
  }

  return (
    <div style={{ display: "flex", minHeight: "100vh", width: "100%", background: theme.background, padding: 0, margin: 0 }}>
      <div style={mainContainerStyle}>
        <div style={innerContainerStyle}>
          <style>{`
            @keyframes fadeInDown { from { opacity: 0; transform: translateY(-20px); } to { opacity: 1; transform: translateY(0); } }
            /* ✅ Nom d'utilisateur en Caveat — CORRECTION : suppression du background-clip
               qui coupait la dernière lettre, ajout de padding et line-height adaptés */
            .greeting-text {
              font-family: var(--font-caveat), "Segoe Script", "Brush Script MT", cursive;
              font-weight: 700;
              font-size: 1.15em;
              letter-spacing: 0.5px;
              color: ${theme.primary};
              display: inline-block;
              padding-right: 2px;
              padding-bottom: 1px;
              line-height: 1.4;
            }
            .profile-menu { animation: fadeInDown 0.15s ease; background: ${theme.surface}; border: 1px solid ${theme.border}; box-shadow: 0 10px 40px rgba(0,0,0,0.3); }
            @media (max-width: 768px) { * { -webkit-tap-highlight-color: transparent; } }
          `}</style>

          {/* Header — barre de recherche déplacée à droite */}
          <div style={{ marginBottom: responsive.sectionMargin, animation: "fadeInDown 0.15s ease" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
              {/* Partie gauche : salutation + date */}
              <div style={{ flex: isMobile ? "1 1 auto" : "0 1 auto", minWidth: isMobile ? "180px" : "auto" }}>
                <h1 className={handwriting.variable} style={{ color: theme.text, fontSize: responsive.headerTitleSize, display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                  <Icon name={getWeatherIcon()} size={responsive.headerEmojiSize} color={theme.primary} />
                  <span style={{ fontSize: responsive.headerNameSize }}>
                    {getGreeting()}, <span className="greeting-text">{user?.name || "Utilisateur"}</span> !
                  </span>
                </h1>
                <p style={{ color: theme.textSecondary, marginTop: "4px", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", fontSize: responsive.dateSize }}>
                  <Icon name="Calendar" size="0.9em" />
                  {getCurrentDate()}
                </p>
              </div>

              {/* Mobile : photo de profil en haut à droite, sur la même ligne que la salutation */}
              {isMobile && <div style={{ order: 2, flexShrink: 0, marginLeft: "auto" }}>{profileBlock}</div>}

              {/* Partie droite : barre de recherche + thème + profil */}
              <div style={{ 
                flex: isMobile ? "1 1 100%" : "1 1 auto", 
                order: isMobile ? 3 : 0, 
                minWidth: 0, 
                display: "flex", 
                alignItems: "center", 
                gap: "10px",
                justifyContent: "flex-end",
                width: isMobile ? "100%" : "auto"
              }}>
                {/* Barre de recherche — maintenant à droite, avant le toggle thème */}
                <div style={{ 
                  flex: 1, 
                  minWidth: 0, 
                  maxWidth: isMobile ? "100%" : "600px",
                  width: isMobile ? "100%" : "600px",
                  // Barre collée au bouton de notification (la recherche fait 560 px max dans 600 px)
                  display: "flex",
                  justifyContent: "flex-end"
                }}>
                  <GlobalSearch isMobile={isMobile} />
                </div>
                
                <NotificationBell isMobile={isMobile} size={isMobile ? 46 : 48} />

                <ThemeToggle size={isMobile ? 46 : 48} />

                {!isMobile && profileBlock}
              </div>
            </div>
          </div>


          {/* Guide de démarrage d'un nouveau compte (propriétaire) : étapes cochées d'après les données, masquable */}
          <GettingStarted isMobile={isMobile} />

          {/* Le tableau de bord unique : chiffres clés, métier, activité et indicateurs des modules ouverts. Administrateur de la plateforme
              et transporteur n'ont pas de société : une page d'accueil à leur mesure. */}
          {clientHome ? <HomeDashboard showLauncher={isDesktop} /> : <RoleHome role={user?.role} />}
        </div>
      </div>
    </div>
  );
}
