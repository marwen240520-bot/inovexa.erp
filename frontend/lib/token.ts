// lib/token.ts
// LE seul endroit qui lit ou écrit la copie du jeton de session dans le navigateur.
//
// Module « feuille » (aucun import) : session.ts, cookieAuth.ts, company-profile.ts, routeData.ts et api.ts l'utilisent tous
// sans créer de dépendance circulaire. Une règle ESLint interdit `localStorage.getItem("token")` partout ailleurs.
//
// Avec la session par cookie HttpOnly confirmée, la valeur gardée ici est la valeur factice « cookie-session » : elle dit
// seulement « une session existe » ; le vrai jeton voyage dans le cookie, illisible par JavaScript.

export const TOKEN_KEY = "token";

/** Jeton (ou valeur factice) de la session ouverte dans ce navigateur, ou null. Ne lève jamais d'erreur. */
export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

/** Remplace la copie du jeton (connexion, passage au cookie seul). */
export function setToken(value: string): void {
  try { localStorage.setItem(TOKEN_KEY, value); } catch { /* stockage indisponible */ }
}

/** Efface la copie du jeton (déconnexion). */
export function clearToken(): void {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* stockage indisponible */ }
}

/** En-tête Authorization prêt à fusionner dans les en-têtes d'un appel (vide sans session). */
export function authHeader(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
