import React from 'react';

// Cibernos logo — uses the official brand mark and wordmark rendered inline as SVG
// so it works on dark/light/colored backgrounds and scales cleanly.
// Colors: blue #0B4E8A, green dot #9ACA3C
export function CibernosLogo({ className = 'h-8 w-auto', mark = false }) {
  if (mark) {
    // Monogram: C shape with green dot
    return (
      <svg viewBox="0 0 64 64" className={className} xmlns="http://www.w3.org/2000/svg">
        <path
          d="M48 32c0 8.84-7.16 16-16 16S16 40.84 16 32s7.16-16 16-16c5.1 0 9.63 2.38 12.57 6.1"
          fill="none" stroke="#0B4E8A" strokeWidth="6" strokeLinecap="round"
        />
        <circle cx="49" cy="22" r="5.5" fill="#9ACA3C" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 56" className={className} xmlns="http://www.w3.org/2000/svg" aria-label="Cibernos">
      <path
        d="M40 28c0 8.84-7.16 16-16 16S8 36.84 8 28s7.16-16 16-16c5.1 0 9.63 2.38 12.57 6.1"
        fill="none" stroke="#0B4E8A" strokeWidth="6" strokeLinecap="round"
      />
      <circle cx="41" cy="18" r="5" fill="#9ACA3C" />
      <text x="58" y="37" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="26" fill="#0B4E8A" letterSpacing="-0.5">
        cibernos
      </text>
    </svg>
  );
}

export default CibernosLogo;
