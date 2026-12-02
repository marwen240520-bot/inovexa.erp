// Types des boutons d'export. Extrait de ExportButtons.tsx.
export interface ColumnConfig {
  key: string;
  label: string;
  visible?: boolean;
  format?: (value: any) => string;
  width?: number;
  align?: "left" | "center" | "right";
}

export interface ExportOptions {
  filename?: string;
  sheetName?: string;
  includeHeaders?: boolean;
  delimiter?: string;
  encoding?: "utf-8" | "latin1";
  dateFormat?: string;
  dateLocale?: string;
  pdfOrientation?: "portrait" | "landscape";
  pdfPageSize?: "A4" | "Letter" | "Legal";
  csvQuoteChar?: string;
  csvEscapeChar?: string;
  jsonPretty?: boolean;
  zipPassword?: string;
  zipIncludeMetadata?: boolean;
  autoOpen?: boolean;
}

export interface StyleConfig {
  primaryColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  hoverColor?: string;
  borderRadius?: string;
  fontSize?: string;
  fontFamily?: string;
  animation?: boolean;
  position?: "fixed" | "absolute" | "relative";
  offsetTop?: number | "auto";
  offsetRight?: number | "auto";
  offsetBottom?: number | "auto";
  offsetLeft?: number | "auto";
  zIndex?: number;
  buttonSize?: "small" | "medium" | "large";
  floatingShape?: "circle" | "square" | "rounded";
  glassmorphism?: boolean;
  neonEffect?: boolean;
  gradient?: string;
}

export interface ExportButtonsProps {
  data: any[];
  filename?: string;
  label?: string;
  formats?: ("json" | "csv" | "txt" | "pdf" | "xlsx" | "zip" | "doc" | "print")[];
  iconOnly?: boolean;
  showSuccess?: boolean;
  onExportStart?: () => void;
  onExportEnd?: () => void;
  customHeaders?: string[];
  customFileName?: string;
  dateFormat?: string;
  delimiter?: string;
  encoding?: "utf-8" | "latin1";
  includeHeaders?: boolean;
  sheetName?: string;
  pdfOrientation?: "portrait" | "landscape";
  pdfPageSize?: "A4" | "Letter" | "Legal";
  columns?: ColumnConfig[];
  exportOptions?: ExportOptions;
  styleConfig?: StyleConfig;
  filterConfig?: FilterConfig;
  onConfigChange?: (config: any) => void;
  onExportError?: (error: string) => void;
  onExportProgress?: (progress: number) => void;
  floating?: boolean;
  showFloatingButton?: boolean;
}

export interface FilterConfig {
  columns?: string[];
  searchTerm?: string;
  minValue?: number;
  maxValue?: number;
  dateRange?: { start: Date; end: Date };
  status?: string[];
}
