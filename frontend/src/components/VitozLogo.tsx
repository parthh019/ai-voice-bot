import React from "react";

interface VitozLogoProps {
  compact?: boolean;
}

export const VitozLogo: React.FC<VitozLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="w-8 h-8 shrink-0 flex items-center justify-center"
        style={{
          background: "var(--primary-gradient)",
          borderRadius: "8px",
          boxShadow: "0 2px 10px rgba(124, 58, 237, 0.28)",
        }}
        aria-hidden="true"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="9" width="2.6" height="6" rx="1.3" fill="#FFFFFF" />
          <rect x="7.8" y="4.5" width="2.6" height="15" rx="1.3" fill="#FFFFFF" />
          <rect x="12.6" y="7" width="2.6" height="10" rx="1.3" fill="#FFFFFF" />
          <rect x="17.4" y="3.5" width="2.6" height="17" rx="1.3" fill="#FFFFFF" />
        </svg>
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className="text-[16px] font-bold tracking-tight leading-none"
            style={{ color: "var(--heading)", fontFamily: "var(--font-sans)" }}
          >
            Vitoz
          </span>
          <span
            className="vitoz-mono text-[9.5px] font-medium px-1.5 py-0.5 rounded"
            style={{
              backgroundColor: "var(--primary-soft)",
              color: "var(--primary)",
              border: "1px solid var(--primary-border)",
              lineHeight: 1.1,
            }}
          >
            OS
          </span>
        </div>
        {!compact && (
          <div
            className="vitoz-mono text-[9.5px] tracking-wider uppercase truncate mt-1"
            style={{ color: "var(--text-subtle)" }}
            title="Vitoz: The AI Voice Bot Platform"
          >
            AI Voice Bot Platform
          </div>
        )}
      </div>
    </div>
  );
};
