// components/site/SiteBlocks.tsx
// Affiche les blocs de contenu des pages publiques (content/site/**.json). Composant serveur.
import React from "react";
import Link from "next/link";
import type { Block, Inline } from "@/lib/site/content";
import { isSupportedLanguage, type Lang } from "@/lib/i18n";
import { localizeHref, splitLangPrefix, isPublicPath } from "@/lib/site/paths";
import { CatalogStats, FreeBlock, ModulesBlock, StepsBlock } from "@/components/site/CatalogBlocks";
import { EditionsBlock } from "@/components/site/EditionsBlock";
import { Nero, NeroAvatar } from "@/components/ui/Nero";
import type { NeroPose } from "@/lib/nero";

export interface BlockExtras {
  /** Rendu du bloc « contact » (formulaire + coordonnées). */
  contact?: React.ReactNode;
  /** Langue de la page : utilisée par les blocs tirés du catalogue de l'ERP (modules, secteurs, ERP gratuit). */
  lang?: string;
}

export function SiteLink({
  href,
  className,
  children,
  lang,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
  /** Langue de la page : un lien interne mène à la page dans cette langue (« /products » → « /en/products » en anglais). */
  lang?: string;
}) {
  if (href.startsWith("/")) {
    const pageLang: Lang = isSupportedLanguage(lang) ? (lang as Lang) : "fr";
    const target = localizeHref(href, pageLang);
    // Un lien vers une page publique d'une AUTRE langue (un article anglais depuis une page française…) est un lien ordinaire : le
    // navigateur recharge la page, donc l'en-tête, le pied de page et <html lang> sont rendus dans la langue de la page d'arrivée.
    const { prefix, path } = splitLangPrefix(target.replace(/[?#].*$/, ""));
    const targetLang: Lang | null = isPublicPath(path) ? prefix ?? "fr" : null;
    if (targetLang && targetLang !== pageLang) {
      return (
        <a href={target} hrefLang={targetLang} className={className}>
          {children}
        </a>
      );
    }
    return (
      <Link href={target} className={className}>
        {children}
      </Link>
    );
  }
  const external = /^https?:/.test(href);
  return (
    <a href={href} className={className} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
    </a>
  );
}

export function Inlines({ nodes, lang }: { nodes?: Inline[]; lang?: string }) {
  if (!nodes) return null;
  return (
    <>
      {nodes.map((node, i) => (
        <InlineNode key={i} node={node} lang={lang} />
      ))}
    </>
  );
}

function InlineNode({ node, lang }: { node: Inline; lang?: string }) {
  if (typeof node === "string") return <>{node}</>;
  const kids = <Inlines nodes={node.c} lang={lang} />;
  switch (node.t) {
    case "b":
      return <strong>{kids}</strong>;
    case "i":
      return <em>{kids}</em>;
    case "s":
      return <s>{kids}</s>;
    case "code":
      return <code>{kids}</code>;
    case "br":
      return <br />;
    case "img":
      return node.src ? <img src={node.src} alt={node.alt || ""} loading="lazy" className="st-inline-img" /> : null;
    case "a":
      return (
        <SiteLink href={node.href || "#"} lang={lang}>
          {kids}
        </SiteLink>
      );
    default:
      return kids;
  }
}

export function Blocks({ blocks, extras }: { blocks?: Block[]; extras?: BlockExtras }) {
  if (!blocks) return null;
  return (
    <>
      {blocks.map((block, i) => (
        <BlockNode key={i} block={block} extras={extras} />
      ))}
    </>
  );
}

/** Élément de liste : un seul paragraphe → texte direct, sinon blocs. */
function ListItem({ blocks, extras }: { blocks: Block[]; extras?: BlockExtras }) {
  if (blocks.length === 1 && blocks[0].t === "p") return <Inlines nodes={blocks[0].c} lang={extras?.lang} />;
  return (
    <>
      {blocks.map((block, i) =>
        i === 0 && block.t === "p" ? (
          <Inlines key={i} nodes={block.c} lang={extras?.lang} />
        ) : (
          <BlockNode key={i} block={block} extras={extras} />
        )
      )}
    </>
  );
}

function BlockNode({ block: b, extras }: { block: Block; extras?: BlockExtras }) {
  const lang = extras?.lang;
  switch (b.t) {
    case "hero":
      return (
        <section className={"st-hero" + (b.nero ? " st-hero-has-nero" : "")}>
          <div className="st-wrap">
            {b.eyebrow ? <p className="st-eyebrow">{b.eyebrow}</p> : null}
            <h1 className="st-h1">
              <Inlines nodes={b.title} lang={lang} />
            </h1>
            <div className="st-hero-body">
              <Blocks blocks={b.blocks} extras={extras} />
            </div>
          </div>
          {/* « nero » : la pose de Nero (lib/nero.ts) qui se tient en bas à droite du hero ; un décor, sans texte */}
          {b.nero ? <Nero pose={b.nero as NeroPose} size={280} className="st-hero-nero" fetchPriority="low" /> : null}
        </section>
      );
    case "section":
      return (
        <section className="st-section" id={b.id}>
          <div className="st-wrap">
            <header className="st-section-head">
              {b.eyebrow ? <p className="st-eyebrow">{b.eyebrow}</p> : null}
              <h2 className="st-h2">
                <Inlines nodes={b.title} lang={lang} />
              </h2>
              {b.lead ? (
                <p className="st-lead">
                  <Inlines nodes={b.lead} lang={lang} />
                </p>
              ) : null}
            </header>
            <Blocks blocks={b.blocks} extras={extras} />
          </div>
        </section>
      );
    case "cards":
      return (
        <div className={"st-cards" + (b.items.length === 2 || b.items.length === 4 ? " st-cards-even" : "")}>
          {b.items.map((item: any, i: number) => (
            <article key={i} className="st-card">
              {item.badge ? <span className="st-badge">{item.badge}</span> : null}
              <h3 className={"st-card-title" + (item.icon === "nero" ? " st-card-title-nero" : "")}>
                {/* « icon: nero » : le visage de Nero devant le titre (la carte de l'assistant IA) */}
                {item.icon === "nero" ? <NeroAvatar size={32} className="st-card-nero" /> : null}
                {item.href ? (
                  <SiteLink href={item.href} lang={lang}>
                    <Inlines nodes={item.title} lang={lang} />
                  </SiteLink>
                ) : (
                  <Inlines nodes={item.title} lang={lang} />
                )}
              </h3>
              <Blocks blocks={item.body} extras={extras} />
            </article>
          ))}
        </div>
      );
    case "stats":
      return (
        <dl className="st-stats">
          {b.items.map((item: any, i: number) => (
            <div key={i} className="st-stat">
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      );
    case "actions": {
      const links = (b.links as { href: string; label: string }[]).filter((l) => l.label && l.label !== "→");
      if (!links.length) return null;
      return (
        <p className="st-actions">
          {links.map((link, i) => (
            <SiteLink key={i} href={link.href} lang={lang} className={i === 0 ? "st-btn" : "st-btn st-btn-ghost"}>
              {link.label}
            </SiteLink>
          ))}
        </p>
      );
    }
    case "chips":
      return (
        <ul className="st-chips">
          {b.items.map((item: string, i: number) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    case "faq":
      return (
        <div className="st-faq">
          {b.items.map((item: any, i: number) => (
            <details key={i}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      );
    case "contact":
      return <>{extras?.contact ?? null}</>;
    // ── Blocs tirés du catalogue réel de l'ERP (lib/catalog.ts) ──
    case "catalogStats":
      return <CatalogStats lang={extras?.lang || "fr"} labels={b.labels} />;
    case "modules":
      return <ModulesBlock lang={extras?.lang || "fr"} />;
    case "sectors":
      return <EditionsBlock lang={extras?.lang || "fr"} labels={b.labels} />;
    case "free":
      return <FreeBlock lang={extras?.lang || "fr"} />;
    case "steps":
      return <StepsBlock items={b.items} />;
    case "table":
      return (
        <div className="st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                {b.head.map((cell: Inline[], i: number) => (
                  <th key={i} scope="col">
                    <Inlines nodes={cell} lang={lang} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row: Inline[][], i: number) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>
                      <Inlines nodes={cell} lang={lang} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "h":
      return React.createElement(
        "h" + Math.min(6, Math.max(2, Number(b.l) || 2)),
        { className: "st-h" },
        <Inlines nodes={b.c} lang={lang} />
      );
    case "p":
      return (
        <p>
          <Inlines nodes={b.c} lang={lang} />
        </p>
      );
    case "ul":
      return (
        <ul className="st-list">
          {b.items.map((item: Block[], i: number) => (
            <li key={i}>
              <ListItem blocks={item} extras={extras} />
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol className="st-list" start={b.start}>
          {b.items.map((item: Block[], i: number) => (
            <li key={i}>
              <ListItem blocks={item} extras={extras} />
            </li>
          ))}
        </ol>
      );
    case "quote":
      return (
        <blockquote className="st-quote">
          <Blocks blocks={b.c} extras={extras} />
        </blockquote>
      );
    case "hr":
      return <hr className="st-hr" />;
    default:
      return null;
  }
}
