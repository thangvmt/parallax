interface ParallaxLogoProps {
  size?: number;
  className?: string;
}

export function ParallaxLogo({ size = 36, className = "" }: ParallaxLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="10"
        fill="#151A2E"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.5"
      />
      {/* Rear parallax plane: Whale entry t=0 (Emerald) */}
      <path
        d="M8.5 11.5L20 7.5V22.5L8.5 26.5V11.5Z"
        fill="#34D399"
        fillOpacity="0.28"
        stroke="#34D399"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Front shifted parallax plane: Follower entry t+30s (Indigo) */}
      <path
        d="M15.5 13.5L27.5 9.5V24.5L15.5 28.5V13.5Z"
        fill="#4F5BFF"
        fillOpacity="0.92"
        stroke="#818CF8"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Optical alignment axis */}
      <path
        d="M10.5 22L25.5 14"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="10.5" cy="22" r="2" fill="#34D399" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="25.5" cy="14" r="2" fill="#FFFFFF" />
    </svg>
  );
}
