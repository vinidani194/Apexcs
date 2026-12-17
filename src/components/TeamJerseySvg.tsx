import React, { useId } from 'react';
import { TeamJersey } from '../types/game.ts';

interface TeamJerseySvgProps {
  jersey?: TeamJersey | null;
  tag: string;
  fallbackPrimary?: string;
  fallbackSecondary?: string;
  size?: number;
  className?: string;
}

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function safeColor(color: string | undefined, fallback: string): string {
  if (color && HEX_RE.test(color)) return color;
  return fallback;
}

export const TeamJerseySvg: React.FC<TeamJerseySvgProps> = ({
  jersey,
  tag,
  fallbackPrimary = '#F59E0B',
  fallbackSecondary = '#1E293B',
  size = 120,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const primary = safeColor(jersey?.primaryColor, safeColor(fallbackPrimary, '#F59E0B'));
  const secondary = safeColor(jersey?.secondaryColor, safeColor(fallbackSecondary, '#1E293B'));
  const accent = safeColor(jersey?.accentColor, '#F8FAFC');
  const collar = safeColor(jersey?.collarColor, '#0F172A');
  const pattern = jersey?.pattern ?? 'chevron';
  const sponsorText = jersey?.sponsorText?.trim().slice(0, 22) || '';
  const cleanTag = (tag || 'CS').slice(0, 5).toUpperCase();

  const bodyClipId = `jersey-clip-${uid}`;
  const gradId = `jersey-grad-${uid}`;
  const shadeId = `jersey-shade-${uid}`;

  // Realistic esports short-sleeve jersey silhouette path (viewBox 0 0 160 176)
  const jerseyPath =
    'M 54 16 L 26 26 L 8 62 L 32 76 L 42 58 L 42 158 C 42 162 45 165 49 165 L 111 165 C 115 165 118 162 118 158 L 118 58 L 128 76 L 152 62 L 134 26 L 106 16 C 98 26 62 26 54 16 Z';

  return (
    <svg
      width={size}
      height={Math.round(size * 1.1)}
      viewBox="0 0 160 176"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={`Camisa oficial ${cleanTag}`}
    >
      <defs>
        <clipPath id={bodyClipId}>
          <path d={jerseyPath} />
        </clipPath>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={primary} />
          <stop offset="100%" stopColor={secondary} />
        </linearGradient>
        <linearGradient id={shadeId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.28" />
          <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.1" />
          <stop offset="78%" stopColor="#000000" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      {/* Base fill & pattern clipped inside jersey */}
      <g clipPath={`url(#${bodyClipId})`}>
        <rect
          x="0"
          y="0"
          width="160"
          height="176"
          fill={pattern === 'gradient' ? `url(#${gradId})` : primary}
        />

        {pattern === 'classic' && (
          <>
            <rect x="4" y="20" width="32" height="62" fill={secondary} opacity="0.92" />
            <rect x="124" y="20" width="32" height="62" fill={secondary} opacity="0.92" />
            <rect x="40" y="152" width="80" height="14" fill={secondary} />
            <rect x="40" y="149" width="80" height="3" fill={accent} />
          </>
        )}

        {pattern === 'stripes' && (
          <>
            <rect x="52" y="14" width="14" height="156" fill={secondary} opacity="0.88" />
            <rect x="73" y="14" width="14" height="156" fill={secondary} opacity="0.88" />
            <rect x="94" y="14" width="14" height="156" fill={secondary} opacity="0.88" />
            <rect x="4" y="54" width="36" height="8" fill={accent} />
            <rect x="120" y="54" width="36" height="8" fill={accent} />
          </>
        )}

        {pattern === 'chevron' && (
          <>
            <polygon points="34,76 80,108 126,76 126,96 80,128 34,96" fill={secondary} />
            <polygon points="34,68 80,100 126,68 126,74 80,106 34,74" fill={accent} />
            <rect x="34" y="128" width="92" height="42" fill={secondary} opacity="0.45" />
          </>
        )}

        {pattern === 'diagonal' && (
          <>
            <polygon points="36,168 124,36 146,56 58,176" fill={secondary} />
            <polygon points="30,158 118,28 124,34 36,164" fill={accent} />
            <polygon points="62,174 148,54 154,60 68,176" fill={accent} opacity="0.7" />
          </>
        )}

        {pattern === 'split' && (
          <>
            <rect x="80" y="0" width="80" height="176" fill={secondary} />
            <rect x="78.5" y="16" width="3" height="154" fill={accent} />
          </>
        )}

        {pattern === 'gradient' && (
          <>
            <polygon points="38,118 122,94 122,102 38,126" fill={accent} opacity="0.8" />
            <polygon points="38,130 122,106 122,110 38,134" fill={accent} opacity="0.4" />
          </>
        )}

        {/* Sleeve cuffs */}
        <polygon points="7,58 34,73 31,79 4,64" fill={collar} />
        <polygon points="153,58 126,73 129,79 156,64" fill={collar} />

        {/* Subtle shoulder seams & shading overlay */}
        <path d="M 42 58 L 48 22" stroke="#000000" strokeOpacity="0.22" strokeWidth="1.5" />
        <path d="M 118 58 L 112 22" stroke="#000000" strokeOpacity="0.22" strokeWidth="1.5" />
        <rect x="0" y="0" width="160" height="176" fill={`url(#${shadeId})`} />
      </g>

      {/* Collar V-neck detail */}
      <path
        d="M 54 16 C 63 29 73 36 80 38 C 87 36 97 29 106 16 L 99 14 C 92 23 85 28 80 30 C 75 28 68 23 61 14 Z"
        fill={collar}
      />
      <path
        d="M 56 17 C 64 28 73 35 80 37 C 87 35 96 28 104 17"
        stroke={accent}
        strokeWidth="1.6"
        fill="none"
      />

      {/* Crisp outer silhouette stroke */}
      <path d={jerseyPath} stroke="#0F172A" strokeWidth="2.2" fill="none" />

      {/* Left-chest crest badge */}
      <g transform="translate(88, 46)">
        <rect
          x="0"
          y="0"
          width="22"
          height="20"
          rx="3"
          fill="#0B0E14"
          fillOpacity="0.88"
          stroke={accent}
          strokeWidth="1.2"
        />
        <text
          x="11"
          y="13"
          textAnchor="middle"
          fill={accent}
          fontSize="6.5"
          fontWeight="800"
          fontFamily="monospace"
        >
          {cleanTag}
        </text>
      </g>

      {/* Right-chest subtle apex mark */}
      <polygon points="56,51 62,56 56,61 50,56" fill={accent} opacity="0.85" />

      {/* Center chest sponsor / club mark */}
      {sponsorText ? (
        <g>
          <rect
            x="47"
            y="84"
            width="66"
            height="17"
            rx="2.5"
            fill="#0B0E14"
            fillOpacity="0.62"
          />
          <text
            x="80"
            y="95.5"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="7.2"
            fontWeight="700"
            fontFamily="monospace"
            letterSpacing="0.4"
          >
            {sponsorText.toUpperCase()}
          </text>
        </g>
      ) : (
        <text
          x="80"
          y="96"
          textAnchor="middle"
          fill={accent}
          fillOpacity="0.92"
          fontSize="11"
          fontWeight="800"
          fontFamily="sans-serif"
          letterSpacing="1.2"
        >
          {cleanTag}
        </text>
      )}
    </svg>
  );
};
