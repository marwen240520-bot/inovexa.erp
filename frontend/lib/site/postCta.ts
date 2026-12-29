// lib/site/postCta.ts — bloc d'appel à l'action en fin d'article : chaque article propose aussi l'inscription gratuite.
//
// Avant : 35 des 70 articles se terminaient seulement par « Réserver un appel » (/contact) ou par un lien vers les marchés ; 29 d'entre eux
// n'avaient aucun lien vers l'inscription dans leur contenu (seul le bouton de l'en-tête y menait). L'ERP est gratuit et se crée en ligne
// sans carte bancaire : le lecteur qui a fini l'article doit pouvoir s'inscrire sans remonter en haut de la page.
// Fonction pure (testée dans tests/post-cta.test.ts) : le texte des articles (content/site/posts/*.json) n'est pas modifié.

export type PostCtaAction = { href: string; label: string };

/** Vrai pour « /auth/register » et « /auth/register?sector=… ». */
export function isRegisterHref(href: string): boolean {
  return href === "/auth/register" || href.startsWith("/auth/register?") || href.startsWith("/auth/register#");
}

/**
 * Les actions de l'article, avec « inscription gratuite » en dernier si aucune n'y mène déjà.
 * L'ordre existant est conservé : la première action reste le bouton principal, les suivantes les boutons secondaires.
 */
export function withRegisterAction(actions: readonly PostCtaAction[], registerLabel: string): PostCtaAction[] {
  if (actions.some((action) => isRegisterHref(action.href))) return [...actions];
  return [...actions, { href: "/auth/register", label: registerLabel }];
}
