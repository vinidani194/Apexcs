import React from 'react';
import { PlayerAttributes } from '../types/game.ts';

export const AttributeRadarChart: React.FC<{ attributes: PlayerAttributes; size?: number }> = ({
  attributes,
  size = 200,
}) => {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.34;
  const labels: { key: keyof PlayerAttributes; label: string }[] = [
    { key: 'aim', label: 'MIRA' },
    { key: 'reflex', label: 'REFLEXO' },
    { key: 'gameSense', label: 'NOÇÃO' },
    { key: 'utility', label: 'UTIL' },
    { key: 'clutch', label: 'CLUTCH' },
  ];

  const pointAt = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / 5 - Math.PI / 2;
    return [cx + Math.cos(angle) * r * ratio, cy + Math.sin(angle) * r * ratio];
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const valuePoints = labels
    .map((item, i) => pointAt(i, Math.max(0.2, (attributes[item.key] ?? 50) / 100)).join(','))
    .join(' ');

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto overflow-visible">
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={labels.map((_, i) => pointAt(i, ring).join(',')).join(' ')}
          fill="none"
          stroke="#273244"
          strokeWidth="1"
        />
      ))}
      {labels.map((_, i) => {
        const [x, y] = pointAt(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#273244" strokeWidth="1" />;
      })}
      <polygon
        points={valuePoints}
        fill="rgba(245, 158, 11, 0.22)"
        stroke="#F59E0B"
        strokeWidth="2"
      />
      {labels.map((item, i) => {
        const [vx, vy] = pointAt(i, (attributes[item.key] ?? 50) / 100);
        const [lx, ly] = pointAt(i, 1.24);
        return (
          <g key={item.key}>
            <circle cx={vx} cy={vy} r="3" fill="#FBBF24" />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#94A3B8"
              fontSize="9.5"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {item.label} {attributes[item.key]}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const VrsSparkline: React.FC<{ values: number[]; width?: number; height?: number }> = ({
  values,
  width = 110,
  height = 28,
}) => {
  if (!values || values.length < 2) {
    return <span className="text-xs text-slate-600 font-mono">—</span>;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * (width - 4) + 2;
      const y = height - 4 - ((v - min) / span) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const rising = values[values.length - 1] >= values[0];

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="inline-block">
      <polyline
        fill="none"
        stroke={rising ? '#16A34A' : '#DC2626'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};
