import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 28, className = '' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 32 32"
    width={size}
    height={size}
    className={className}
    aria-hidden="true"
  >
    <rect width="32" height="32" rx="7" fill="#1d4ed8" />
    <line x1="6" y1="11.5" x2="11" y2="11.5" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
    <line x1="6" y1="20.5" x2="11" y2="20.5" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="6" cy="11.5" r="2" fill="#ffffff" />
    <circle cx="6" cy="20.5" r="2" fill="#ffffff" />
    <path d="M 11,8 H 16 A 8,8 0 0,1 16,24 H 11 Z" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" />
    <polyline points="11,13.2 14.8,16 11,18.8" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="24" y1="16" x2="27.5" y2="16" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="27.5" cy="16" r="2" fill="#ffffff" />
  </svg>
);
