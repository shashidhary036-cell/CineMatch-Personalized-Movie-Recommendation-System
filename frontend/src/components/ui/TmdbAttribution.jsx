export default function TmdbAttribution({ compact = false }) {
  return (
    <div
      className={`flex ${
        compact ? "flex-row items-center gap-3" : "flex-col sm:flex-row sm:items-center gap-4"
      }`}
    >
      {/* Official TMDB Primary Short Brand Mark (TMDB Brand Palette #90cea1 -> #01b4e4) */}
      <a
        href="https://www.themoviedb.org/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="The Movie Database (TMDB)"
        className="inline-flex items-center gap-2 rounded-xl bg-[#0d253f]/90 border border-[#01b4e4]/35 px-3 py-1.5 hover:border-[#90cea1]/60 transition shrink-0"
      >
        <svg
          width={compact ? "64" : "86"}
          height={compact ? "14" : "18"}
          viewBox="0 0 120 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="TMDB"
        >
          <defs>
            <linearGradient id="tmdbBrandGrad" x1="0" y1="0" x2="120" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#90cea1" />
              <stop offset="55%" stopColor="#3cbec9" />
              <stop offset="100%" stopColor="#01b4e4" />
            </linearGradient>
          </defs>
          <text
            x="0"
            y="18"
            fill="url(#tmdbBrandGrad)"
            fontFamily="Outfit, Inter, sans-serif"
            fontWeight="800"
            fontSize="19"
            letterSpacing="1.8"
          >
            TMDB
          </text>
          <rect x="74" y="5" width="42" height="14" rx="7" fill="url(#tmdbBrandGrad)" />
        </svg>
      </a>

      <p className={compact ? "text-[11px] text-slate-400" : "text-xs sm:text-sm text-slate-300"}>
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </p>
    </div>
  );
}
