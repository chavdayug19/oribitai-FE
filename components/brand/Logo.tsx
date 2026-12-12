export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-label="Orbit AI logo" role="img">
      <defs>
        <linearGradient id="orbit-g" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#818cf8" /><stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="13" fill="#12151c" stroke="#232836" />
      <ellipse cx="24" cy="24" rx="15" ry="6.5" transform="rotate(-28 24 24)" stroke="url(#orbit-g)" strokeWidth="2.2" />
      <circle cx="24" cy="24" r="5.2" fill="url(#orbit-g)" />
      <circle cx="35.6" cy="17.6" r="2.4" fill="#e7eaf0" />
    </svg>
  );
}
