/**
 * The Exorcist's presence: a hooded figure in golden light with a halo and raised hands. Decorative SVG
 * (no image assets); the card label and the agent log carry the meaning.
 */
export default function ExorcistPresence({ size = 76 }) {
  return (
    <svg className="so-exo__svg" viewBox="0 0 64 88" width={size} height={size * 1.375} focusable="false" aria-hidden="true">
      <defs>
        <linearGradient id="so-exo-robe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffbeb" stopOpacity="0.98" />
          <stop offset="0.6" stopColor="#fcd34d" stopOpacity="0.85" />
          <stop offset="1" stopColor="#d97706" stopOpacity="0.25" />
        </linearGradient>
        <radialGradient id="so-exo-orb" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse className="so-exo__halo" cx="32" cy="14" rx="15" ry="5" fill="none" stroke="#fde68a" strokeWidth="2" />
      <circle className="so-exo__orb" cx="32" cy="38" r="12" fill="url(#so-exo-orb)" />
      <path d="M32 10 C22 10 18 19 18 26 C18 30 20 33 23 34 L41 34 C44 33 46 30 46 26 C46 19 42 10 32 10 Z"
        fill="url(#so-exo-robe)" stroke="#fffbeb" strokeOpacity="0.8" strokeWidth="1" />
      <path d="M24 22 C27 19 37 19 40 22 L39 30 C36 32 28 32 25 30 Z" fill="#451a03" fillOpacity="0.85" />
      <circle className="so-exo__eye" cx="28.5" cy="26" r="1.5" fill="#fff7d6" />
      <circle className="so-exo__eye" cx="35.5" cy="26" r="1.5" fill="#fff7d6" />
      <path d="M23 34 L9 22 M41 34 L55 22" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M23 34 L14 82 L50 82 L41 34 Z" fill="url(#so-exo-robe)" stroke="#fffbeb" strokeOpacity="0.6" strokeWidth="1" />
    </svg>
  );
}
