import React from 'react';

export default function BumpLogo({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="BumpAI Logo"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="11" fill="#141210" />
      <circle cx="15.5" cy="20.5" r="7.5" fill="#F7F4EE" />
      <circle cx="24.5" cy="20.5" r="7.5" fill="#E5482E" fillOpacity="0.92" />
      <path
        d="M20 9.5L21.3 13.7L25.5 15L21.3 16.3L20 20.5L18.7 16.3L14.5 15L18.7 13.7L20 9.5Z"
        fill="#F7F4EE"
      />
    </svg>
  );
}
