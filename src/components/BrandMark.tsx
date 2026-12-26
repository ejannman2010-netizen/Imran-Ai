import React from 'react';

export const BrandMark: React.FC<{ size?: number; className?: string }> = ({
  size = 28,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <rect width="64" height="64" rx="16" fill="#13111c" />
    <rect
      x="1"
      y="1"
      width="62"
      height="62"
      rx="15"
      stroke="#8b5cf6"
      strokeOpacity="0.35"
      strokeWidth="1.5"
    />
    <defs>
      <linearGradient id="bm_g1" x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ddd6fe" />
        <stop offset="50%" stopColor="#8b5cf6" />
        <stop offset="100%" stopColor="#5b21b6" />
      </linearGradient>
    </defs>
    <g transform="translate(32 32)">
      <ellipse cx="0" cy="0" rx="16" ry="7.5" transform="rotate(-30)" stroke="url(#bm_g1)" strokeWidth="3.2" />
      <ellipse cx="0" cy="0" rx="16" ry="7.5" transform="rotate(30)" stroke="#a78bfa" strokeOpacity="0.88" strokeWidth="3.2" />
      <ellipse cx="0" cy="0" rx="16" ry="7.5" transform="rotate(90)" stroke="#7c3aed" strokeOpacity="0.82" strokeWidth="3" />
      <circle cx="0" cy="0" r="3.2" fill="#ede9fe" />
    </g>
  </svg>
);
