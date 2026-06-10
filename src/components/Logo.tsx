import { cn } from '../lib/utils';

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
}

export function Logo({ className, showWordmark = true }: LogoProps) {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox={showWordmark ? "0 0 280 64" : "0 0 64 64"} 
      className={cn("h-8 w-auto", className)}
    >
      <defs>
        <linearGradient id="momentum-logo-grad" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3B5BFF"/>
          <stop offset="0.5" stopColor="#8B5CF6"/>
          <stop offset="1" stopColor="#EC4899"/>
        </linearGradient>
      </defs>
      {/* Mark */}
      <g transform="translate(0, 8)">
        <rect width="48" height="48" rx="14" ry="14" fill="url(#momentum-logo-grad)"/>
        <path d="M 15 28.5 A 9 9 0 1 1 24 34.5" stroke="#FFFFFF" strokeWidth="2.6" fill="none" strokeLinecap="round"/>
        <circle cx="24" cy="34.5" r="1.9" fill="#FFFFFF"/>
      </g>
      {/* Wordmark */}
      {showWordmark && (
        <text 
          x="62" 
          y="42" 
          fontFamily="-apple-system, BlinkMacSystemFont, 'Geist', system-ui, sans-serif" 
          fontSize="28" 
          fontWeight="600" 
          fill="currentColor" 
          letterSpacing="-0.02em"
          className="text-ink-primary"
        >
          Momentum
        </text>
      )}
    </svg>
  );
}
