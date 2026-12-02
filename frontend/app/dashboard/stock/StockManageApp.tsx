"use client";
/**
 * Gestion du stock : niveaux par dépôt, dépôts, mouvements, lots, inventaires, alertes, rotation, valorisation,
 * avec les opérations d'ajustement et de transfert. Chaque page a son adresse (/dashboard/stock/levels, /warehouses…) et
 * s'ouvre depuis la barre latérale (pages du module, voir lib/moduleNav.ts) ; l'écran est monté par layout.tsx et reste
 * en place d'une page à l'autre (dépôts et produits chargés une seule fois).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useLanguage } from "@/contexts/LanguageContext";
import { api, Btn, ErrorBox, Loading, Page, useLoad, useNotice, useRequireAuth } from "@/components/erp/kit";
import { STOCK_TAB_PATHS } from "@/components/stock/StockNav";
import { useRouteTab } from "@/lib/useRouteTab";
import { moduleMenuById, pickLabel } from "@/lib/moduleNav";
import { makeTr } from "@/components/stock/i18n";
import type { StockProduct, Warehouse } from "@/components/stock/shared";
import type { TabProps } from "@/components/stock/TabsA";

// ⚡ Chaque onglet et chaque fenêtre ne se télécharge qu'à l'ouverture : la page « Inventaires » n'embarque plus le code des
// sept autres onglets ni des fenêtres d'ajustement et de transfert.
const tabLoading = () => <Loading />;
const LevelsTab = dynamic(() => import("@/components/stock/TabsA").then((m) => m.LevelsTab), { loading: tabLoading });
const WarehousesTab = dynamic(() => import("@/components/stock/TabsA").then((m) => m.WarehousesTab), { loading: tabLoading });
const MovementsTab = dynamic(() => import("@/components/stock/TabsA").then((m) => m.MovementsTab), { loading: tabLoading });
const LotsTab = dynamic(() => import("@/components/stock/TabsA").then((m) => m.LotsTab), { loading: tabLoading });
const CountsTab = dynamic(() => import("@/components/stock/TabsB").then((m) => m.CountsTab), { loading: tabLoading });
const AlertsTab = dynamic(() => import("@/components/stock/TabsB").then((m) => m.AlertsTab), { loading: tabLoading });
const RotationTab = dynamic(() => import("@/components/stock/TabsB").then((m) => m.RotationTab), { loading: tabLoading });
const ValuationTab = dynamic(() => import("@/components/stock/TabsB").then((m) => m.ValuationTab), { loading: tabLoading });
const AdjustModal = dynamic(() => import("@/components/stock/Modals").then((m) => m.AdjustModal));
const TransferModal = dynamic(() => import("@/components/stock/Modals").then((m) => m.TransferModal));

/** Onglets qui choisissent un produit dès l'ouverture : la liste des produits est alors chargée tout de suite. */
const TABS_NEEDING_PRODUCTS: readonly string[] = ["movements"];

export default function StockManageApp() {
  useRequireAuth();
  const { language } = useLanguage();
  const tr = useMemo(() => makeTr(language), [language]);
  const [tab] = useRouteTab(STOCK_TAB_PATHS, "levels");
  const [notice, notify] = useNotice();
  const [refresh, setRefresh] = useState(0);
  const bump = useCallback(() => setRefresh((n) => n + 1), []);
  const [adjust, setAdjust] = useState<{ productId?: number } | null>(null);
  const [transfer, setTransfer] = useState(false);

  const wh = useLoad(() => api<Warehouse[]>("/stock/warehouses"), [refresh]);
  // La liste des produits (parfois des milliers de lignes) ne sert qu'aux sélecteurs de produit : elle n'est plus demandée
  // avec la première image de la page. Elle part dès qu'un onglet ou une fenêtre en a besoin, sinon quand le navigateur
  // est au repos (2,5 s après l'ouverture), pour être prête avant le premier clic.
  const [idle, setIdle] = useState(false);
  const [asked, setAsked] = useState(false);
  const needProducts = useCallback(() => setAsked(true), []);
  useEffect(() => {
    const id = window.setTimeout(() => setIdle(true), 2500);
    return () => window.clearTimeout(id);
  }, []);
  const wantProducts = idle || asked || TABS_NEEDING_PRODUCTS.includes(tab) || !!adjust || transfer;
  const prod = useLoad(() => (wantProducts ? api<StockProduct[]>("/products") : Promise.resolve(null)), [refresh, wantProducts]);
  const warehouses = wh.data || [];
  // Les services n'ont pas de stock : ils ne se choisissent ni dans un ajustement, ni dans un transfert, ni dans un inventaire.
  const products = useMemo(() => (Array.isArray(prod.data) ? prod.data : []).filter((p) => p.isStockable !== false), [prod.data]);

  const subtitles: Record<string, string> = {
    levels: tr("Stock de chaque produit, réparti par dépôt, avec coût moyen et valeur.", "Each product's stock by warehouse, with average cost and value.", "Stock de cada producto por almacén, con costo medio y valor."),
    warehouses: tr("Vos lieux de stockage : création, dépôt par défaut, activation.", "Your storage locations: creation, default warehouse, activation.", "Sus lugares de almacenamiento: creación, almacén predeterminado, activación."),
    movements: tr("Journal complet des entrées, sorties, transferts et ajustements.", "Full log of receipts, issues, transfers and adjustments.", "Registro completo de entradas, salidas, transferencias y ajustes."),
    lots: tr("Lots en stock et dates de péremption.", "Lots in stock and expiry dates.", "Lotes en stock y fechas de caducidad."),
    counts: tr("Comptage physique d'un dépôt et correction automatique des écarts.", "Physical count of a warehouse and automatic correction of differences.", "Conteo físico de un almacén y corrección automática de diferencias."),
    alerts: tr("Ruptures, stocks bas et lots à surveiller.", "Stock-outs, low stock and lots to watch.", "Agotados, stock bajo y lotes a vigilar."),
    rotation: tr("Vitesse d'écoulement du stock et produits dormants.", "How fast stock moves, and dormant products.", "Velocidad de salida del stock y productos inactivos."),
    valuation: tr("Valeur du stock au coût moyen pondéré et contrôle de cohérence.", "Stock value at weighted average cost, and consistency check.", "Valor del stock a costo medio ponderado y control de coherencia."),
  };

  // Titre : la page ouverte, sous le nom du module (comme dans la barre latérale).
  const pageLabel = moduleMenuById("stock")?.pages.find((p) => p.key === tab)?.label;

  const productsReady = !!(prod.data || prod.error);
  const common: TabProps = { tr, warehouses, products, needProducts, productsReady, notify, refresh, bump };
  const done = (message: string) => { setAdjust(null); setTransfer(false); notify(message); bump(); };

  return (
    <Page
      eyebrow={tr("Inventaire", "Inventory", "Inventario")}
      title={pageLabel ? pickLabel(pageLabel, language) : tr("Stock", "Stock", "Stock")}
      subtitle={subtitles[tab]}
      actions={<>
        <Btn onClick={() => setAdjust({})} disabled={wh.loading && !wh.data}>{tr("Ajustement", "Adjustment", "Ajuste")}</Btn>
        <Btn onClick={() => setTransfer(true)} disabled={wh.loading && !wh.data}>{tr("Transfert", "Transfer", "Transferencia")}</Btn>
      </>}
    >
      {notice}
      {wh.error && <ErrorBox message={wh.error} onRetry={wh.reload} />}
      {tab === "levels" && <LevelsTab {...common} onAdjust={(productId) => setAdjust({ productId })} />}
      {tab === "warehouses" && <WarehousesTab {...common} />}
      {tab === "movements" && <MovementsTab {...common} />}
      {tab === "lots" && <LotsTab {...common} />}
      {tab === "counts" && <CountsTab {...common} />}
      {tab === "alerts" && <AlertsTab {...common} onAdjust={(productId) => setAdjust({ productId })} />}
      {tab === "rotation" && <RotationTab {...common} />}
      {tab === "valuation" && <ValuationTab {...common} />}
      {adjust && productsReady && (
        <AdjustModal
          tr={tr} products={products} warehouses={warehouses} product={adjust.productId ? products.find((p) => p.id === adjust.productId) || { id: adjust.productId, name: String(adjust.productId) } : null}
          onClose={() => setAdjust(null)} onDone={done}
        />
      )}
      {transfer && productsReady && <TransferModal tr={tr} products={products} warehouses={warehouses} onClose={() => setTransfer(false)} onDone={done} />}
    </Page>
  );
}
