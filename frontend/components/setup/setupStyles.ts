// components/setup/setupStyles.ts
// Styles propres à l'assistant de configuration (classes « su- »). Ils s'appuient sur les variables --lg-* du cadre des écrans d'accès
// (components/auth/AuthShell.tsx) : même thème clair/sombre, mêmes champs (« lg-field », « lg-input »…) et mêmes boutons que l'inscription.
// Les listes à drapeaux (langue, pays) ont leurs propres styles (flagSelectStyles.ts), ajoutés ici à la fin.
import { FLAG_SELECT_STYLES } from "./flagSelectStyles";

export const SETUP_STYLES = `
.su-root { display: flex; flex-direction: column; gap: 4px; }
.su-progress { margin: 4px 0 18px; }
.su-stepof { margin: 0 0 8px; text-align: center; font-size: 12.5px; font-weight: 600; letter-spacing: .3px; color: var(--lg-faint, rgba(233,227,255,.6)); }
.su-steps { list-style: none; margin: 0; padding: 0; display: flex; align-items: flex-start; gap: 0; }
.su-steps > li { position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; font-size: 12.5px; font-weight: 600; color: var(--lg-muted, #cfc8e8); }
.su-steps > li::before { content: ""; position: absolute; top: 14px; inset-inline-end: 50%; width: 100%; height: 2px; background: var(--lg-line, rgba(255,255,255,.16)); z-index: 0; }
.su-steps > li:first-child::before { display: none; }
.su-steps > li[data-done="true"]::before, .su-steps > li[aria-current="step"]::before { background: var(--lg-accent, #C4B5FD); }
.su-dot { position: relative; z-index: 1; width: 30px; height: 30px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; border: 2px solid var(--lg-line, rgba(255,255,255,.16)); background: var(--lg-card-solid, #1b1530); color: var(--lg-muted, #cfc8e8); }
.su-steps > li[aria-current="step"] { color: var(--lg-text, #fff); }
.su-steps > li[aria-current="step"] .su-dot { border-color: var(--lg-accent, #C4B5FD); color: var(--lg-text, #fff); box-shadow: 0 0 0 4px rgba(139, 92, 246, .22); }
.su-steps > li[data-done="true"] .su-dot { background: linear-gradient(135deg, #A855F7 0%, #6366F1 100%); border-color: transparent; color: #fff; }
.su-head { margin: 0 0 16px; }
.su-head h2 { margin: 0 0 4px; font-size: clamp(18px, 2.4vw, 21px); font-weight: 700; color: var(--lg-text, #fff); outline: none; }
.su-head p { margin: 0; font-size: 14px; line-height: 1.5; color: var(--lg-muted, #cfc8e8); }
.su-avatar { display: flex; align-items: center; gap: 16px; margin: 0 0 18px; padding: 14px; border-radius: 16px; background: var(--lg-chip-bg, rgba(255,255,255,.08)); border: 1px solid var(--lg-chip-border, rgba(255,255,255,.18)); }
.su-avatar-pic { position: relative; flex-shrink: 0; width: 84px; height: 84px; border-radius: 999px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #A855F7 0%, #6366F1 100%); color: #fff; font-size: 28px; font-weight: 700; letter-spacing: .5px; }
.su-avatar-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.su-avatar-busy { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.45); }
.su-avatar-body { flex: 1; min-width: 0; }
.su-avatar-title { display: block; font-size: 14px; font-weight: 700; color: var(--lg-text, #fff); }
.su-avatar-hint { display: block; margin: 2px 0 10px; font-size: 12.5px; line-height: 1.45; color: var(--lg-muted, #cfc8e8); }
.su-avatar-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
.su-pill { display: inline-flex; align-items: center; justify-content: center; min-height: 38px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--lg-input-border, rgba(255,255,255,.16)); background: var(--lg-chip-bg, rgba(255,255,255,.08)); color: var(--lg-text, #fff); font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; transition: border-color .2s; }
.su-pill:hover:not(:disabled) { border-color: #8b5cf6; }
.su-pill:focus-visible { outline: 2px solid var(--lg-accent, #C4B5FD); outline-offset: 2px; }
.su-pill:disabled { opacity: .6; cursor: not-allowed; }
.su-avatar-error { margin: 8px 0 0; font-size: 12.5px; color: var(--lg-error, #fca5a5); }
.su-fixed { display: flex; align-items: center; min-height: 48px; padding: 0 14px 0 44px; border-radius: 14px; border: 1px solid var(--lg-input-border, rgba(255,255,255,.16)); background: var(--lg-input-bg, rgba(0,0,0,.25)); color: var(--lg-text, #fff); font-size: 15px; opacity: .85; }
.su-core { margin: 0 0 12px; padding: 10px 14px; border-radius: 12px; font-size: 13.5px; line-height: 1.5; color: var(--lg-muted, #cfc8e8); background: var(--lg-chip-bg, rgba(255,255,255,.08)); border: 1px dashed var(--lg-chip-border, rgba(255,255,255,.18)); }
.su-core strong { color: var(--lg-text, #fff); }
.su-quick { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 10px; }
.su-count { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: var(--lg-muted, #cfc8e8); }
.su-actions { display: flex; align-items: center; gap: 10px; margin-top: 18px; }
.su-actions .lg-btn { flex: 1; width: auto; min-width: 0; }
.su-actions .lg-btn-ghost { flex: 0 0 auto; width: auto; min-width: 104px; min-height: clamp(48px, 6.2vh, 54px); }
.su-done { margin: 0 0 12px; text-align: center; color: var(--lg-text, #fff); }
@media (max-width: 480px) {
  .su-avatar { flex-direction: column; align-items: flex-start; }
  .su-quick .su-pill { flex: 1 1 100%; }
  .su-actions { flex-direction: column-reverse; align-items: stretch; }
  .su-actions .lg-btn-ghost { width: 100%; }
  .su-steps > li { font-size: 11.5px; }
}
@media (prefers-reduced-motion: reduce) { .su-pill { transition: none !important; } }
${FLAG_SELECT_STYLES}`;
