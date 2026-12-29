// components/setup/flagSelectStyles.ts
// Styles de la liste déroulante à drapeaux (components/setup/FlagSelect.tsx) et du drapeau lui-même (components/ui/CountryFlag.tsx).
// Ils reprennent les variables --lg-* des écrans d'accès (même thème clair/sombre) et les classes « lg-input », « lg-select » des champs.
export const FLAG_SELECT_STYLES = `
.fl { display: block; flex: none; width: 24px; height: 16px; border-radius: 3px; object-fit: cover; background: rgba(128,128,128,.18); box-shadow: 0 0 0 1px rgba(128,128,128,.45); }
.lg-input.fs-control { display: flex; align-items: center; padding-inline-start: 52px; user-select: none; -webkit-user-select: none; }
.fs-control[aria-disabled="true"] { opacity: .6; cursor: not-allowed; }
.fs-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fs-list { position: absolute; inset-inline: 0; z-index: 40; margin: 0; padding: 6px; list-style: none; overflow-y: auto; overscroll-behavior: contain; border-radius: 14px; border: 1px solid var(--lg-input-border, rgba(255,255,255,.16)); background: var(--lg-autofill, #140d24); box-shadow: 0 22px 48px -14px var(--lg-card-shadow, rgba(0,0,0,.7)); }
.fs-list[data-up="false"] { top: calc(100% + 6px); }
.fs-list[data-up="true"] { bottom: calc(100% + 6px); }
.fs-list[data-size="l"] { max-height: 330px; }
.fs-list[data-size="m"] { max-height: 250px; }
.fs-list[data-size="s"] { max-height: 168px; }
.fs-opt { display: flex; align-items: center; gap: 12px; min-height: 42px; padding: 6px 10px; border-radius: 10px; cursor: pointer; font-size: 15px; line-height: 1.3; color: var(--lg-text, #fff); }
.fs-opt[data-active="true"] { background: rgba(139,92,246,.18); }
.fs-opt[aria-selected="true"] { font-weight: 700; }
.fs-label { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.fs-check { display: flex; flex: none; color: var(--lg-accent, #C4B5FD); }
@media (max-width: 520px) { .fs-opt { min-height: 48px; font-size: 16px; } }
`;
