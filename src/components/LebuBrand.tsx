"use client";

import { useState } from "react";

type LebuBrandProps = {
  variant?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  className?: string;
};

function EscudoSVG({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 140"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Escudo Ilustre Municipalidad de Lebu"
    >
      <defs>
        <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F3D36A" />
          <stop offset="50%" stopColor="#D4A017" />
          <stop offset="100%" stopColor="#A97400" />
        </linearGradient>
        <linearGradient id="blueShield" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1A4F8A" />
          <stop offset="100%" stopColor="#0B2545" />
        </linearGradient>
        <linearGradient id="redLion" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D93A3A" />
          <stop offset="100%" stopColor="#A10F1F" />
        </linearGradient>
        <clipPath id="shieldClip">
          <path d="M20 28 H100 V78 C100 105 78 124 60 132 C42 124 20 105 20 78 Z" />
        </clipPath>
      </defs>
      <g>
        <rect x="28" y="10" width="64" height="10" rx="1.5" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.8" />
        <rect x="30" y="4" width="10" height="8" rx="0.8" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.7" />
        <rect x="45" y="2" width="10" height="10" rx="0.8" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.7" />
        <rect x="60" y="4" width="10" height="8" rx="0.8" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.7" />
        <rect x="75" y="2" width="10" height="10" rx="0.8" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.7" />
        <rect x="90" y="4" width="10" height="8" rx="0.8" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.7" transform="translate(-10,0)" />
        <rect x="32" y="1.5" width="6" height="3" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.5" />
        <rect x="47" y="-0.5" width="6" height="3.5" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.5" />
        <rect x="62" y="1.5" width="6" height="3" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.5" />
        <rect x="77" y="-0.5" width="6" height="3.5" fill="url(#gold)" stroke="#8A5A00" strokeWidth="0.5" />
        <circle cx="35" cy="14" r="1.2" fill="#8A5A00" opacity="0.5" />
        <circle cx="60" cy="14" r="1.2" fill="#8A5A00" opacity="0.5" />
        <circle cx="85" cy="14" r="1.2" fill="#8A5A00" opacity="0.5" />
      </g>
      <path d="M20 28 H100 V78 C100 105 78 124 60 132 C42 124 20 105 20 78 Z" fill="url(#blueShield)" stroke="url(#gold)" strokeWidth="2.5" />
      <path d="M24 32 H96 V78 C96 102 76 119 60 126 C44 119 24 102 24 78 Z" fill="none" stroke="#D4A017" strokeWidth="0.8" opacity="0.7" />
      <g clipPath="url(#shieldClip)">
        <g fill="#F2C94C" opacity="0.9">
          {Array.from({ length: 9 }).map((_, i) => {
            const angle = -160 + i * 20;
            return <rect key={i} x="58.5" y="34" width="3" height="18" rx="1" transform={`rotate(${angle} 60 58)`} />;
          })}
        </g>
        <circle cx="60" cy="58" r="10" fill="#F6D55C" stroke="#D4A017" strokeWidth="1" />
        <circle cx="60" cy="58" r="7" fill="none" stroke="#D4A017" strokeWidth="0.6" />
        <path d="M10 92 L40 68 L65 86 L90 66 L115 90 L115 140 L10 140 Z" fill="#2F7D4C" />
        <path d="M10 100 L35 80 L58 95 L85 78 L115 98 L115 140 L10 140 Z" fill="#3E965C" opacity="0.9" />
        <path d="M10 102 C25 98 35 106 50 102 C65 98 75 106 90 102 C100 99 108 104 115 102 L115 118 L10 118 Z" fill="#4FA3D1" opacity="0.9" />
        <path d="M10 112 C25 108 35 116 50 112 C65 108 75 116 90 112 C100 109 108 114 115 112 L115 130 L10 130 Z" fill="#2E86B8" opacity="0.85" />
        <g transform="translate(60 84) scale(0.72) translate(-60 -84)">
          <path d="M52 108 L48 98 L44 96 L40 90 L42 84 L40 78 L44 72 L48 74 L50 68 L48 60 L52 54 L58 52 L64 48 L70 50 L74 56 L72 62 L76 66 L80 64 L84 68 L80 74 L76 76 L74 84 L76 92 L74 100 L70 108 Z" fill="url(#redLion)" stroke="#7A0C17" strokeWidth="1" />
          <path d="M50 58 C46 56 44 52 48 48 C52 44 58 44 62 46 C58 48 56 52 58 56 Z" fill="#D4A017" stroke="#8A5A00" strokeWidth="0.8" />
          <path d="M62 46 C66 42 72 44 74 48 C76 52 74 56 72 58 C70 54 66 50 62 50 Z" fill="#D4A017" stroke="#8A5A00" strokeWidth="0.8" />
          <ellipse cx="57" cy="56" rx="6.5" ry="6" fill="#D4A017" stroke="#8A5A00" strokeWidth="0.8" />
          <circle cx="55" cy="54.5" r="0.9" fill="#3A1D00" />
          <path d="M54 58 L57 60 L60 58" fill="none" stroke="#3A1D00" strokeWidth="0.7" strokeLinecap="round" />
          <path d="M74 58 L92 44" stroke="#E8EDF2" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M90 42 L96 40 L94 46 Z" fill="#E8EDF2" stroke="#B0BEC5" strokeWidth="0.5" />
          <path d="M72 60 L76 56" stroke="#E8EDF2" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M46 98 C40 100 36 106 38 112" fill="none" stroke="#A10F1F" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M36 112 C34 114 36 116 38 114" fill="none" stroke="#A10F1F" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M52 104 L48 114 L54 114" fill="#B81824" stroke="#7A0C17" strokeWidth="0.8" />
          <path d="M66 104 L66 114 L72 114" fill="#B81824" stroke="#7A0C17" strokeWidth="0.8" />
        </g>
      </g>
      <path d="M20 28 H100 V78 C100 105 78 124 60 132 C42 124 20 105 20 78 Z" fill="none" stroke="#8A5A00" strokeWidth="1" opacity="0.5" />
    </svg>
  );
}

function LogoWordmark({ color, barColor }: { color: string; barColor: string }) {
  return (
    <svg
      viewBox="0 0 260 96"
      xmlns="http://www.w3.org/2000/svg"
      className="h-full w-auto"
      role="img"
      aria-label="LeBu"
      preserveAspectRatio="xMinYMid meet"
    >
      <text
        x="0"
        y="62"
        fontFamily="'Rockwell', 'Clarendon', 'Georgia', 'Times New Roman', serif"
        fontSize="84"
        fontWeight="700"
        fill={color}
        letterSpacing="-1.5"
      >
        LeBu
      </text>
      <g transform="translate(2,72)">
        <rect x="0" y="0" width="46" height="8" rx="0.5" fill={barColor} />
        <rect x="50" y="0" width="36" height="8" rx="0.5" fill={barColor} />
        <rect x="90" y="0" width="72" height="8" rx="0.5" fill={barColor} />
        <rect x="166" y="0" width="72" height="8" rx="0.5" fill={barColor} />
      </g>
    </svg>
  );
}

export default function LebuBrand({
  variant = "dark",
  size = "md",
  showSubtitle = true,
  className = "",
}: LebuBrandProps) {
  const [escudoError, setEscudoError] = useState(false);

  const isDark = variant === "dark";
  const textColor = isDark ? "#FFFFFF" : "#0B2545";
  const subColor = isDark ? "rgba(255,255,255,0.78)" : "#475569";
  const barColor = isDark ? "#FFFFFF" : "#D4A017";

  const dims = {
    sm: { escudo: "h-10 w-10", logoH: "h-8 sm:h-9", sub: "text-[9px] sm:text-[10px]", gap: "gap-2.5", line: "h-8" },
    md: { escudo: "h-14 w-14 sm:h-16 sm:w-16", logoH: "h-11 sm:h-13", sub: "text-[10px] sm:text-[11px]", gap: "gap-3 sm:gap-4", line: "h-12 sm:h-14" },
    lg: { escudo: "h-16 w-16 sm:h-20 sm:w-20", logoH: "h-12 sm:h-16", sub: "text-[11px] sm:text-xs", gap: "gap-4", line: "h-14 sm:h-16" },
  }[size];

  return (
    <div className={`flex items-center ${dims.gap} ${className}`}>
      <div className={`${dims.escudo} shrink-0 flex items-center justify-center`}>
        {!escudoError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/images/escudo-lebu-transparent.png"
            alt="Escudo Ilustre Municipalidad de Lebu"
            className="h-full w-full object-contain"
            onError={() => setEscudoError(true)}
            draggable={false}
          />
        ) : (
          <EscudoSVG className="h-full w-full" />
        )}
      </div>

      <div className={`w-px ${dims.line} ${isDark ? "bg-white/25" : "bg-slate-300"} shrink-0 hidden sm:block`} />

      <div className="min-w-0 flex flex-col justify-center">
        <div className={`${dims.logoH} flex items-center`} style={{ color: textColor }}>
          <LogoWordmark color={textColor} barColor={barColor} />
        </div>
        {showSubtitle && (
          <p className={`${dims.sub} leading-tight mt-1 font-medium tracking-wide`} style={{ color: subColor }}>
            Dirección de Tránsito y Transporte Público
          </p>
        )}
      </div>
    </div>
  );
}

export { EscudoSVG };
