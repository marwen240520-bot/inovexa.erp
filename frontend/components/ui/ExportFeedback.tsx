"use client";
// Message de réussite et barre de progression des exports. Extrait de ExportButtons.tsx.
export function SuccessToast({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <div
      style={{
        position: "fixed",
        bottom: "24px",
        right: "24px",
        background: "linear-gradient(135deg, rgba(16,185,129,0.15), rgba(16,185,129,0.05))",
        backdropFilter: "blur(10px)",
        border: "1px solid rgba(16,185,129,0.3)",
        borderRadius: "14px",
        padding: "14px 24px",
        zIndex: 10001,
        color: "#10b981",
        fontSize: "14px",
        fontWeight: "500",
        
        boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
        {msg}
      </div>
    </div>
  );
}

export function ProgressBar({ progress }: { progress: number }) {
  return (
    <div
      style={{
        position: "fixed",
        bottom: "100px",
        right: "24px",
        width: "240px",
        background: "rgba(30, 30, 46, 0.95)",
        backdropFilter: "blur(10px)",
        borderRadius: "12px",
        overflow: "hidden",
        zIndex: 10001,
        border: "1px solid rgba(99,102,241,0.3)",
        boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
      }}
    >
      <div
        style={{
          width: `${progress}%`,
          height: "4px",
          background: "linear-gradient(90deg, #6366f1, #8b5cf6)",
        }}
      />
      <div style={{ padding: "12px 16px", fontSize: "13px", color: "var(--theme-text-secondary)", display: "flex", alignItems: "center", gap: "10px" }}>
        <div style={{ width: "16px", height: "16px", borderRadius: "50%", border: `2px solid rgba(99,102,241,0.3)`, borderTopColor: "#6366f1", animation: "spin 0.8s linear infinite" }} />
        Export en cours... {progress}%
      </div>
    </div>
  );
}
