import { useEffect, useRef, useState } from "react";

function MotifArtwork({ motif, accent, glow }) {
  switch (motif) {
    case "orbit":
      return (
        <svg viewBox="0 0 240 360" className="absolute inset-0 h-full w-full opacity-90" aria-hidden="true">
          <defs>
            <radialGradient id="orbitGlow" cx="50%" cy="38%" r="50%">
              <stop offset="0%" stopColor={accent} stopOpacity="0.45" />
              <stop offset="60%" stopColor={glow} stopOpacity="0.16" />
              <stop offset="100%" stopColor="#000" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="240" height="360" fill="url(#orbitGlow)" />
          <circle cx="120" cy="132" r="42" fill="#05070e" stroke={accent} strokeWidth="1.5" strokeOpacity="0.7" />
          <ellipse cx="120" cy="132" rx="92" ry="26" fill="none" stroke={accent} strokeWidth="1.2" strokeOpacity="0.55" transform="rotate(-18 120 132)" />
          <ellipse cx="120" cy="132" rx="74" ry="18" fill="none" stroke={glow} strokeWidth="1" strokeOpacity="0.45" transform="rotate(-18 120 132)" />
          <circle cx="192" cy="108" r="3" fill="#fff" fillOpacity="0.9" />
          <circle cx="56" cy="96" r="1.8" fill={accent} />
          <circle cx="176" cy="176" r="1.5" fill="#fff" fillOpacity="0.7" />
        </svg>
      );
    case "horizon":
      return (
        <svg viewBox="0 0 240 360" className="absolute inset-0 h-full w-full opacity-90" aria-hidden="true">
          <defs>
            <linearGradient id="horizonBeam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={glow} stopOpacity="0.35" />
              <stop offset="55%" stopColor={accent} stopOpacity="0.28" />
              <stop offset="100%" stopColor="#05060b" stopOpacity="0.9" />
            </linearGradient>
          </defs>
          <rect width="240" height="360" fill="url(#horizonBeam)" />
          <circle cx="120" cy="148" r="56" fill={accent} fillOpacity="0.22" />
          <line x1="20" y1="176" x2="220" y2="176" stroke={accent} strokeWidth="1.5" strokeOpacity="0.65" />
          <line x1="48" y1="192" x2="192" y2="192" stroke={glow} strokeWidth="1" strokeOpacity="0.4" />
          <rect x="96" y="132" width="12" height="44" fill="#07070e" fillOpacity="0.75" />
          <rect x="114" y="114" width="18" height="62" fill="#07070e" fillOpacity="0.85" />
          <rect x="138" y="142" width="10" height="34" fill="#07070e" fillOpacity="0.7" />
        </svg>
      );
    case "prism":
      return (
        <svg viewBox="0 0 240 360" className="absolute inset-0 h-full w-full opacity-90" aria-hidden="true">
          <polygon points="120,56 196,192 44,192" fill="none" stroke={accent} strokeWidth="1.4" strokeOpacity="0.65" />
          <polygon points="120,86 174,182 66,182" fill={glow} fillOpacity="0.16" stroke={glow} strokeWidth="1" strokeOpacity="0.5" />
          <line x1="120" y1="56" x2="120" y2="225" stroke={accent} strokeWidth="1" strokeOpacity="0.35" />
          <line x1="24" y1="138" x2="216" y2="138" stroke={accent} strokeWidth="0.9" strokeOpacity="0.35" />
        </svg>
      );
    case "eclipse":
      return (
        <svg viewBox="0 0 240 360" className="absolute inset-0 h-full w-full opacity-95" aria-hidden="true">
          <circle cx="120" cy="134" r="58" fill={accent} fillOpacity="0.28" />
          <circle cx="120" cy="134" r="46" fill="#07070d" stroke={accent} strokeWidth="2" strokeOpacity="0.85" />
          <path d="M 18 228 Q 120 184 222 228 L 240 360 L 0 360 Z" fill="#080811" fillOpacity="0.88" />
          <path d="M 18 228 Q 120 184 222 228" fill="none" stroke={accent} strokeWidth="1.2" strokeOpacity="0.5" />
        </svg>
      );
    case "bars":
      return (
        <svg viewBox="0 0 240 360" className="absolute inset-0 h-full w-full opacity-85" aria-hidden="true">
          {[36, 68, 100, 132, 164, 196].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y={52 + (idx % 3) * 18}
              width="14"
              height={145 - (idx % 2) * 28}
              rx="7"
              fill={idx % 2 === 0 ? accent : glow}
              fillOpacity={0.14 + idx * 0.04}
            />
          ))}
        </svg>
      );
    case "ring":
      return (
        <svg viewBox="0 0 240 360" className="absolute inset-0 h-full w-full opacity-90" aria-hidden="true">
          <circle cx="120" cy="136" r="64" fill="none" stroke={accent} strokeWidth="2.5" strokeDasharray="16 6 40 8" strokeOpacity="0.7" />
          <circle cx="120" cy="136" r="46" fill="none" stroke={glow} strokeWidth="1.2" strokeOpacity="0.55" />
          <circle cx="120" cy="136" r="18" fill={accent} fillOpacity="0.2" />
        </svg>
      );
    case "burst":
      return (
        <svg viewBox="0 0 240 360" className="absolute inset-0 h-full w-full opacity-90" aria-hidden="true">
          <circle cx="120" cy="136" r="68" fill={accent} fillOpacity="0.2" />
          <circle cx="120" cy="136" r="34" fill={accent} fillOpacity="0.35" />
          <circle cx="120" cy="136" r="10" fill="#fff" fillOpacity="0.85" />
          {[0, 30, 60, 90, 120, 150].map((angle) => (
            <line
              key={angle}
              x1="120"
              y1="48"
              x2="120"
              y2="224"
              stroke={accent}
              strokeWidth="0.9"
              strokeOpacity="0.35"
              transform={`rotate(${angle} 120 136)`}
            />
          ))}
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 240 360" className="absolute inset-0 h-full w-full opacity-90" aria-hidden="true">
          <polygon points="120,30 198,255 42,255" fill={accent} fillOpacity="0.16" />
          <polygon points="120,30 162,255 78,255" fill={glow} fillOpacity="0.2" />
          <line x1="120" y1="30" x2="120" y2="255" stroke={accent} strokeWidth="1.2" strokeOpacity="0.55" />
        </svg>
      );
  }
}

function resolveSizedPosterUrl(posterUrl, size) {
  if (!posterUrl) return null;
  if (size === "lg") return posterUrl;
  // Use lighter TMDB w342 thumbnails for movie card grids while keeping w500 for details
  return posterUrl
    .replace("/t/p/w500/", "/t/p/w342/")
    .replace("/tmdb/image/w500/", "/tmdb/image/w342/");
}

export default function MoviePoster({
  movie,
  className = "",
  showOverlayTitle = true,
  size = "md",
}) {
  const sizedUrl = resolveSizedPosterUrl(movie?.posterUrl, size);
  const imgRef = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
      setFailed(false);
      return;
    }
    setLoaded(false);
    setFailed(false);
  }, [sizedUrl]);

  const theme = movie?.posterTheme || {
    from: "#111326",
    via: "#1e1b4b",
    to: "#07070d",
    accent: "#8b5cf6",
    glow: "#3b82f6",
    motif: "beam",
  };

  if (sizedUrl && !failed) {
    return (
      <div
        className={`relative overflow-hidden bg-[#0c0d16] aspect-[2/3] select-none ${className}`}
      >
        {!loaded && (
          <div className="absolute inset-0 bg-gradient-to-br from-[#141526] via-[#1c1d33] to-[#0c0d16] animate-pulse" />
        )}
        <img
          ref={imgRef}
          src={sizedUrl}
          alt={`${movie.title} poster`}
          loading={size === "lg" ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-opacity duration-500 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06070d]/60 via-transparent to-transparent" />
      </div>
    );
  }

  // Default styled CineMatch placeholder when poster is unavailable or fails to load
  return (
    <div
      className={`relative overflow-hidden aspect-[2/3] select-none ${className}`}
      style={{
        background: `linear-gradient(155deg, ${theme.from} 0%, ${theme.via} 48%, ${theme.to} 100%)`,
      }}
    >
      <div
        className="absolute -top-12 -right-12 h-44 w-44 rounded-full blur-3xl opacity-45"
        style={{ backgroundColor: theme.glow }}
      />
      <div
        className="absolute -bottom-10 -left-10 h-40 w-40 rounded-full blur-3xl opacity-35"
        style={{ backgroundColor: theme.accent }}
      />

      <MotifArtwork motif={theme.motif} accent={theme.accent} glow={theme.glow} />

      <div className="absolute inset-2.5 rounded-lg border border-white/[0.08] pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#06070d] via-[#06070d]/35 to-transparent" />

      {showOverlayTitle && movie && (
        <div className="absolute inset-x-0 bottom-0 p-4 flex flex-col justify-end">
          <p className="text-[9px] font-mono uppercase tracking-[0.26em] text-slate-300/80 mb-1 truncate">
            {movie.director}
          </p>
          <p
            className={`font-display font-bold uppercase tracking-wider text-white leading-tight drop-shadow ${
              size === "lg" ? "text-xl sm:text-2xl" : "text-sm sm:text-base"
            }`}
          >
            {movie.title}
          </p>
          <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>{movie.year}</span>
            <span className="uppercase tracking-widest text-slate-300/80">
              {movie.genre}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
