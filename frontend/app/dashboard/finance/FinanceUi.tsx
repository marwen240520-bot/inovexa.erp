"use client";
// Petits composants d'affichage de l'écran Finance (cartes, fenêtres, champs, filtres). Extrait de FinanceApp.tsx.
import { useState, useEffect, useId, useRef } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDialog } from "@/components/ui/useDialog";
import { Icon } from "./FinanceIcons";
// --- REUSABLE CARD COMPONENT --------------------------------------------------
export interface KpiCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  accentColor: string;
  index: number;
  theme: any;
  isMobile: boolean;
}

export const KpiCard = ({ icon, label, value, detail, accentColor, index, theme, isMobile }: KpiCardProps) => {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: theme.surface,
        borderRadius: "18px",
        padding: "20px 16px",
        textAlign: "center",
        border: `1px solid ${hovered ? accentColor + "60" : theme.border}`,
        animation: `fadeInUp 0.15s ease both`,
        transition: "transform 0.25s, box-shadow 0.25s, border-color 0.25s",
        transform: hovered ? "translateY(-6px)" : "translateY(0)",
        boxShadow: hovered ? `0 16px 40px ${accentColor}22` : "none",
        cursor: "pointer",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div style={{ position: "absolute", top: -20, right: -20, width: "70px", height: "70px", background: `${accentColor}0d`, borderRadius: "50%", pointerEvents: "none" }} />
      <div style={{
        width: "46px", height: "46px", borderRadius: "14px",
        background: `${accentColor}18`, display: "flex", alignItems: "center",
        justifyContent: "center", margin: "0 auto 12px", color: accentColor
      }}>
        {icon}
      </div>
      <div style={{ fontSize: isMobile ? "18px" : "22px", color: accentColor, fontWeight: "700", letterSpacing: "-0.5px" }}>{value}</div>
      <div style={{ fontSize: "12px", fontWeight: "600", color: theme.textSecondary, marginTop: "5px" }}>{label}</div>
      <div style={{ fontSize: "11px", color: theme.textSecondary, marginTop: "4px" }}>{detail}</div>
    </div>
  );
};

// --- STAT BADGE ---------------------------------------------------------------
export const StatBadge = ({ icon, value, label, theme }: any) => (
  <div style={{ display: "flex", alignItems: "center", gap: "8px", background: theme.surfaceHover, padding: "7px 14px", borderRadius: "20px" }}>
    <span style={{ color: theme.textSecondary, display: "flex" }}>{icon}</span>
    <span style={{ fontSize: "12px", color: theme.textSecondary }}>{value}</span>
    <span style={{ fontSize: "12px", color: theme.textSecondary }}>{label}</span>
  </div>
);

// --- SECTION CARD -------------------------------------------------------------
export const SectionCard = ({ title, children, theme, style = {} }: any) => (
  <div style={{
    background: theme.surface, borderRadius: "22px", padding: "22px",
    border: `1px solid ${theme.border}`, ...style
  }}>
    {title && typeof title === 'string' ? (
      <h3 style={{ color: theme.text, marginBottom: "18px", fontSize: "15px", fontWeight: "600", display: "flex", alignItems: "center", gap: "8px" }}>{title}</h3>
    ) : title ? (
      <div style={{ color: theme.text, marginBottom: "18px", fontSize: "15px", fontWeight: "600", display: "flex", alignItems: "center", gap: "8px" }}>{title}</div>
    ) : null}
    {children}
  </div>
);

// --- MODAL WRAPPER ------------------------------------------------------------
export const Modal = ({ open, onClose, title, children, theme, isMobile, onSubmit }: any) => {
  const { language } = useLanguage();
  // role="dialog", Échap pour fermer, focus piégé dans la fenêtre puis rendu au bouton d'origine.
  const dlg = useDialog(open, onClose, typeof title === "string" ? title : "");
  if (!open) return null;
  const closeLabel = language === "en" ? "Close" : language === "es" ? "Cerrar" : "Fermer";
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}>
      <div ref={dlg.ref} {...dlg.props} style={{
        background: theme.surface, padding: isMobile ? "20px" : "28px", borderRadius: isMobile ? "20px" : "28px",
        width: isMobile ? "95%" : "500px", maxHeight: isMobile ? "85vh" : "88vh", overflowY: "auto",
        border: `1px solid ${theme.border}`, boxShadow: "0 32px 80px rgba(17,24,39,0.18)",
        animation: "scaleIn 0.2s ease"
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "24px" }}>
          <h2 style={{ color: theme.text, fontSize: isMobile ? "18px" : "20px", fontWeight: "700", }}>{title}</h2>
          <button type="button" aria-label={closeLabel} onClick={onClose} style={{ background: theme.surfaceHover, border: "none", color: theme.textSecondary, cursor: "pointer", padding: "8px", borderRadius: "10px", display: "flex" }}>
            <Icon.Close />
          </button>
        </div>
        {onSubmit
          ? <form noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>{children}</form>
          : children}
      </div>
    </div>
  );
};

// --- FORM INPUT ---------------------------------------------------------------
// `label` : étiquette visible reliée au champ (avant : des champs sans nom, annoncés « champ de saisie » par les lecteurs d'écran).
export const FormField = ({ as: Tag = "input", theme, style = {}, label, id, error, ...props }: any) => {
  const autoId = useId();
  const fieldId = id || autoId;
  const { marginBottom, ...fieldStyle } = style as React.CSSProperties;
  return (
    <div style={{ marginBottom: marginBottom ?? "14px" }}>
      {label && (
        <label htmlFor={fieldId} style={{ display: "block", marginBottom: "6px", fontSize: "12px", fontWeight: 600, color: theme.textSecondary }}>{label}</label>
      )}
      <Tag
        id={fieldId}
        aria-label={label ? undefined : props.placeholder}
        aria-invalid={error ? true : undefined}
        {...props}
        style={{
          width: "100%", padding: "11px 14px", margin: 0,
          background: theme.surfaceHover, borderRadius: "12px",
          border: `1px solid ${error ? "#ef4444" : theme.border}`, color: theme.text,
          fontSize: "14px", outline: "none", boxSizing: "border-box",
          ...fieldStyle
        }}
      />
    </div>
  );
};

// Erreur de saisie affichée dans la fenêtre (le message du haut de page est caché derrière le fond sombre).
export const FormAlert = ({ error }: { error: { message: string } | null }) => error ? (
  <div role="alert" style={{ background: "#ef444415", border: "1px solid #ef4444", color: "#ef4444", padding: "10px 12px", borderRadius: "10px", marginBottom: "14px", fontSize: "13px" }}>
    {error.message}
  </div>
) : null;

// --- ACTION BUTTON -------------------------------------------------------------
export const ActionButton = ({ icon, label, onClick, color, theme, isMobile }: any) => {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? color : `${color}18`,
        color: hovered ? "white" : color,
        border: `1px solid ${color}40`,
        padding: isMobile ? "8px 16px" : "10px 20px",
        borderRadius: "12px",
        cursor: "pointer",
        fontSize: isMobile ? "12px" : "13px",
        fontWeight: "600",
        display: "flex",
        alignItems: "center",
        gap: "8px",
        transition: "all 0.2s",
        transform: hovered ? "translateY(-2px)" : "translateY(0)",
        boxShadow: hovered ? `0 8px 20px ${color}40` : "none"
      }}
    >
      {icon}
      {label}
    </button>
  );
};

// --- FILTER BAR ---------------------------------------------------------------
export const FilterBar = ({ t, theme, isMobile, selectedPeriod, setSelectedPeriod, selectedYear, setSelectedYear, years, months, selectedMonth, setSelectedMonth, selectedQuarter, setSelectedQuarter, style }: any) => {
  const [showFilters, setShowFilters] = useState(false);
  
  return (
    <div style={{ marginBottom: "20px", ...style }}>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
        <button
          onClick={() => setShowFilters(!showFilters)}
          style={{
            display: "flex", alignItems: "center", gap: "6px",
            padding: isMobile ? "6px 12px" : "8px 16px", background: theme.surface, border: `1px solid ${theme.border}`,
            borderRadius: "10px", color: theme.text, cursor: "pointer", fontSize: isMobile ? "11px" : "13px"
          }}
        >
          <Icon.Filter />
          {t.common.filter}
        </button>
        
        <div style={{ display: "flex", gap: "8px", background: theme.surfaceHover, padding: "4px", borderRadius: "12px" }}>
          {["month", "quarter", "year"].map((period) => (
            <button
              key={period}
              onClick={() => setSelectedPeriod(period)}
              style={{
                padding: isMobile ? "4px 10px" : "6px 14px", borderRadius: "8px", border: "none",
                background: selectedPeriod === period ? theme.primary : "transparent",
                color: selectedPeriod === period ? "white" : theme.textSecondary,
                cursor: "pointer", fontSize: isMobile ? "10px" : "12px", fontWeight: "500",
                transition: "all 0.2s"
              }}
            >
              {period === "month" ? t.finance.thisMonth : period === "quarter" ? t.finance.thisQuarter : t.finance.thisYear}
            </button>
          ))}
        </div>
        
        <select
          value={selectedYear}
          onChange={e => setSelectedYear(parseInt(e.target.value))}
          style={{ padding: isMobile ? "6px 10px" : "8px 14px", background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: "10px", color: theme.text, fontSize: isMobile ? "11px" : "13px" }}
        >
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      
      {showFilters && (
        <div style={{ marginTop: "12px", padding: isMobile ? "12px" : "16px", background: theme.surfaceHover, borderRadius: "12px", display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "center" }}>
          {selectedPeriod === "month" && (
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(parseInt(e.target.value))}
              style={{ padding: isMobile ? "6px 10px" : "8px 14px", background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: "10px", color: theme.text, fontSize: isMobile ? "11px" : "13px" }}
            >
              {months.map((m: string, i: number) => <option key={i} value={i}>{m}</option>)}
            </select>
          )}
          {selectedPeriod === "quarter" && (
            <select
              value={selectedQuarter}
              onChange={e => setSelectedQuarter(parseInt(e.target.value))}
              style={{ padding: isMobile ? "6px 10px" : "8px 14px", background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: "10px", color: theme.text, fontSize: isMobile ? "11px" : "13px" }}
            >
              <option value={0}>{t.common.quarterShort}1</option>
              <option value={1}>{t.common.quarterShort}2</option>
              <option value={2}>{t.common.quarterShort}3</option>
              <option value={3}>{t.common.quarterShort}4</option>
            </select>
          )}
        </div>
      )}
    </div>
  );
};
