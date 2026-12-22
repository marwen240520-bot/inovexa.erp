"use client";
// components/account/ModulesCard.tsx
// « Mon activité et mes modules » : le client choisit lui-même son secteur et les modules affichés dans son ERP.
// Inovexa ERP est gratuit : TOUS les modules sont disponibles, aucune formule ne les limite. Aucune intervention de
// l'administrateur. C'est le serveur qui ouvre ou ferme réellement chaque module ; ici on ne fait qu'enregistrer le choix.
// Les modules sont regroupés comme dans la barre latérale, en groupes REPLIÉS à l'ouverture de la page (components/modules/ModulePicker.tsx,
// le même sélecteur que l'étape « Modules » de l'assistant de configuration).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/components/erp/kit";
import ModulePicker from "@/components/modules/ModulePicker";
import { useLanguage } from "@/contexts/LanguageContext";
import { moduleBlurb, moduleName, pickerLayout } from "@/lib/modulePicker";
import { modulePickerTextsFor } from "@/lib/modulePickerTexts";
import { fill } from "@/lib/saasTexts";
import { sectorName, type ModulesView } from "@/lib/saas";
import { useOnlineTexts } from "@/lib/onlineTexts";
import { applyModulesChange } from "@/lib/session";

/** Configuration de modules telle que la barre latérale la lit : chaque module à vrai ou faux, les modules de base à vrai. */
const toMap = (view: ModulesView): Record<string, boolean> => {
  const map: Record<string, boolean> = { dashboard: true, profile: true, settings: true };
  for (const m of view.modules) map[m.key] = m.enabled;
  return map;
};

export default function ModulesCard({ canManage, notify, errorText }: {
  canManage: boolean;
  notify: (text: string, tone?: "ok" | "err") => void;
  errorText: (error: unknown) => string;
}) {
  const o = useOnlineTexts();
  const m = o.modules;
  const { language } = useLanguage();
  const [view, setView] = useState<ModulesView | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sector, setSector] = useState("");
  const [busy, setBusy] = useState<"modules" | "sector" | null>(null);
  const alive = useRef(true);

  /** Reprend l'état renvoyé par le serveur. */
  const adopt = useCallback((next: ModulesView) => {
    setView(next);
    setSelected(new Set(next.modules.filter((x) => x.enabled).map((x) => x.key)));
    setSector(next.sector || "");
  }, []);

  useEffect(() => {
    alive.current = true;
    api<ModulesView>("/account/modules")
      .then((data) => { if (alive.current) adopt(data); })
      .catch(() => { if (alive.current) setFailed(true); });
    return () => { alive.current = false; };
  }, [adopt]);

  const dirty = useMemo(() => !!view && view.modules.some((x) => x.enabled !== selected.has(x.key)), [view, selected]);
  const sectorChanged = !!view && sector !== (view.sector || "");
  // Groupes de la barre latérale et modules conseillés pour le secteur (les modules de base ne se choisissent pas : le serveur ne les liste pas).
  const layout = useMemo(() => pickerLayout((view?.modules || []).map((x) => x.key), language), [view, language]);
  const recommended = useMemo(() => new Set((view?.modules || []).filter((x) => x.recommended).map((x) => x.key)), [view]);

  if (failed || !view) return null;

  const useRecommended = () => setSelected(new Set(view.modules.filter((x) => x.recommended).map((x) => x.key)));
  const selectAll = () => setSelected(new Set(view.modules.map((x) => x.key)));

  const saveModules = async () => {
    if (busy || !canManage) return;
    setBusy("modules");
    try {
      const next = await api<ModulesView>("/account/modules", { method: "PUT", body: { modules: Array.from(selected) } });
      if (!alive.current) return;
      adopt(next);
      applyModulesChange(toMap(next), next.sector);
      notify(m.saved);
    } catch (e) {
      notify(errorText(e), "err");
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const saveSector = async (applyModules: boolean) => {
    if (busy || !canManage || !sector) return;
    setBusy("sector");
    try {
      const next = await api<ModulesView>("/account/sector", { method: "PUT", body: { sector, applyModules } });
      if (!alive.current) return;
      adopt(next);
      applyModulesChange(toMap(next), next.sector);
      notify(m.sectorSaved);
    } catch (e) {
      notify(errorText(e), "err");
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  return (
    <section className="sub-card" id="modules">
      <div className="sub-card-head">
        <h2>{m.title}</h2>
        <span className="sub-muted">{fill(m.count, { n: selected.size })}</span>
      </div>
      <p className="sub-muted" style={{ marginBottom: 14 }}>{m.intro}</p>
      {!canManage ? <p className="sub-empty" style={{ marginBottom: 14 }}>{m.ownerOnly}</p> : null}

      <div className="sub-sector">
        <div className="sub-field">
          <label htmlFor="sub-sector">{m.sector}</label>
          <select id="sub-sector" value={sector} onChange={(e) => setSector(e.target.value)} disabled={!canManage || busy !== null}>
            {view.sector ? null : <option value="">—</option>}
            {view.sectors.map((s) => <option key={s.code} value={s.code}>{sectorName(s, language)}</option>)}
          </select>
          <p className="sub-field-hint">{m.sectorHint}</p>
        </div>
        {sectorChanged && canManage ? (
          <div className="sub-sector-actions">
            <button type="button" className="sub-btn sub-btn-primary" onClick={() => void saveSector(true)} disabled={busy !== null} aria-busy={busy === "sector"}>{m.applySector}</button>
            <button type="button" className="sub-btn sub-btn-ghost" onClick={() => void saveSector(false)} disabled={busy !== null}>{m.keepModules}</button>
          </div>
        ) : null}
      </div>

      <p className="sub-tip" style={{ marginBottom: 14 }}>{m.allFree}</p>

      <ModulePicker
        idPrefix="sub-mod"
        skin="app"
        layout={layout}
        selected={selected}
        recommended={recommended}
        disabled={!canManage || busy !== null}
        labelOf={(key) => moduleName(key, sector || view.sector, language)}
        descOf={(key) => moduleBlurb(key, language)}
        texts={{ ...modulePickerTextsFor(language), recommended: m.recommended }}
        onChange={(next) => { if (canManage) setSelected(next); }}
      />
      <div style={{ height: 14 }} />

      {canManage ? (
        <div className="sub-mod-actions">
          <button type="button" className="sub-btn sub-btn-primary" onClick={() => void saveModules()} disabled={!dirty || busy !== null} aria-busy={busy === "modules"}>{m.save}</button>
          <button type="button" className="sub-btn sub-btn-ghost" onClick={useRecommended} disabled={busy !== null}>{m.useRecommended}</button>
          <button type="button" className="sub-btn sub-btn-ghost" onClick={selectAll} disabled={busy !== null}>{m.selectAll}</button>
          {dirty ? <span className="sub-muted" role="status">{m.unsaved}</span> : null}
        </div>
      ) : null}
      <p className="sub-muted sub-small" style={{ marginTop: 10 }}>{m.always}</p>
    </section>
  );
}
