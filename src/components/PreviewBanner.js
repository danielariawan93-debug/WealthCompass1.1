import React from "react";

// Persistent strip shown across every screen while browsing in preview (guest) mode.
export default function PreviewBanner({ onRegister }) {
  return (
    <div
      style={{
        width: "100%",
        padding: "8px 14px",
        background: "linear-gradient(90deg, #f59e0b26, #f59e0b12)",
        borderBottom: "1px solid #f59e0b44",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        flexWrap: "wrap",
        fontSize: 12,
        color: "#f59e0b",
        textAlign: "center",
        boxSizing: "border-box",
      }}
    >
      <span>
        🔍 <strong>Mode Preview</strong> — data contoh, perubahan tidak akan tersimpan.
      </span>
      <button
        onClick={onRegister}
        style={{
          padding: "5px 14px",
          borderRadius: 8,
          border: "none",
          background: "#f59e0b",
          color: "#000",
          fontWeight: 700,
          fontSize: 11,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        Daftar Sekarang →
      </button>
    </div>
  );
}
