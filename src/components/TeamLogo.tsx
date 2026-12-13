import React from 'react';

interface TeamLogoProps {
  tag: string;
  primaryColor: string;
  secondaryColor?: string;
  emblemStyle?: number;
  size?: number;
  className?: string;
}

export const TeamLogo: React.FC<TeamLogoProps> = ({
  tag,
  primaryColor,
  secondaryColor = '#0F172A',
  emblemStyle = 0,
  size = 36,
  className = '',
}) => {
  const styleIdx = Math.abs(emblemStyle) % 6;
  const label = (tag || 'CS').slice(0, 4).toUpperCase();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label={`Escudo ${label}`}
    >
      {styleIdx === 0 && (
        <path
          d="M20 3L35 9V20C35 28.8 28.5 34.8 20 37.5C11.5 34.8 5 28.8 5 20V9L20 3Z"
          fill={secondaryColor}
          stroke={primaryColor}
          strokeWidth="2.2"
        />
      )}
      {styleIdx === 1 && (
        <polygon
          points="20,2 36,11 36,29 20,38 4,29 4,11"
          fill={secondaryColor}
          stroke={primaryColor}
          strokeWidth="2.2"
        />
      )}
      {styleIdx === 2 && (
        <path
          d="M6 6H34L31 27L20 37L9 27L6 6Z"
          fill={secondaryColor}
          stroke={primaryColor}
          strokeWidth="2.2"
        />
      )}
      {styleIdx === 3 && (
        <>
          <rect
            x="4"
            y="4"
            width="32"
            height="32"
            rx="6"
            fill={secondaryColor}
            stroke={primaryColor}
            strokeWidth="2.2"
          />
          <path d="M4 13H36" stroke={primaryColor} strokeOpacity="0.4" strokeWidth="1.2" />
        </>
      )}
      {styleIdx === 4 && (
        <>
          <polygon
            points="20,3 37,20 20,37 3,20"
            fill={secondaryColor}
            stroke={primaryColor}
            strokeWidth="2.2"
          />
        </>
      )}
      {styleIdx === 5 && (
        <>
          <circle
            cx="20"
            cy="20"
            r="16.5"
            fill={secondaryColor}
            stroke={primaryColor}
            strokeWidth="2.2"
          />
          <circle
            cx="20"
            cy="20"
            r="12.5"
            stroke={primaryColor}
            strokeOpacity="0.35"
            strokeWidth="1"
          />
        </>
      )}
      <path
        d="M11 29L29 11"
        stroke={primaryColor}
        strokeOpacity="0.2"
        strokeWidth="3"
      />
      <text
        x="20"
        y="22.5"
        textAnchor="middle"
        fill="#F8FAFC"
        fontSize={label.length >= 4 ? '8.5' : '10'}
        fontWeight="700"
        fontFamily="Barlow Condensed, sans-serif"
        letterSpacing="0.04em"
      >
        {label}
      </text>
    </svg>
  );
};
