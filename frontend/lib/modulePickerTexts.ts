// lib/modulePickerTexts.ts
// Textes du sélecteur de modules (components/modules/ModulePicker.tsx), en français, anglais et espagnol. Les noms et descriptions des
// modules viennent de lib/catalog.ts ; les phrases propres à chaque écran (assistant de configuration, page Modules) restent dans leur fichier.
// Module sans React (testé par tests/module-picker.test.ts : les trois langues portent les mêmes clés).

export interface ModulePickerTexts {
  /** Pastille d'un module conseillé pour le secteur. */
  recommended: string;
  /** Nom accessible de la case d'un groupe : « Tout sélectionner : {group} ». */
  groupAll: string;
  /** Libellé visible, court, à côté de la case d'un groupe. */
  groupAllShort: string;
  /** Nom accessible de la pastille « 2 / 6 » d'un groupe : « {n} sur {total} sélectionnés ». */
  groupCount: string;
}

export const MODULE_PICKER_TEXTS: Record<"fr" | "en" | "es", ModulePickerTexts> = {
  fr: { recommended: "Conseillé", groupAll: "Tout sélectionner : {group}", groupAllShort: "Tout", groupCount: "{n} sur {total} sélectionnés" },
  en: { recommended: "Recommended", groupAll: "Select all: {group}", groupAllShort: "All", groupCount: "{n} of {total} selected" },
  es: { recommended: "Recomendado", groupAll: "Seleccionar todo: {group}", groupAllShort: "Todo", groupCount: "{n} de {total} seleccionados" },
};

/** Textes du sélecteur dans la langue de l'écran (français par défaut). */
export const modulePickerTextsFor = (language: string): ModulePickerTexts =>
  MODULE_PICKER_TEXTS[language === "en" || language === "es" ? language : "fr"];
