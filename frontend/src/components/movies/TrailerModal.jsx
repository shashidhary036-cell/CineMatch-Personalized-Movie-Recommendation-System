import { useEffect, useState } from "react";
import { Film, X } from "lucide-react";
import Badge from "../ui/Badge";
import { tmdbApi } from "../../services/apiClient";

export default function TrailerModal({ movie, open, onClose }) {
  const [loading, setLoading] = useState(false);
  const [trailer, setTrailer] = useState(null);

  useEffect(() => {
    if (!open || !movie) {
      setTrailer(null);
      setLoading(false);
      return undefined;
    }

    // Close modal on Escape key
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    let active = true;
    if (movie.trailerYoutubeKey) {
      setTrailer({
        available: true,
        youtube_key: movie.trailerYoutubeKey,
        name: movie.trailerName || `${movie.title} — Trailer`,
        official: Boolean(movie.trailerOfficial),
      });
      setLoading(false);
    } else {
      setLoading(true);
      tmdbApi
        .getTrailer(movie.slug || movie.id)
        .then((res) => {
          if (active) setTrailer(res);
        })
        .catch(() => {
          if (active) {
            setTrailer({
              available: false,
              message: "Trailer currently unavailable.",
            });
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [open, movie, onClose]);

  // Unmounting the iframe on close guarantees YouTube playback stops immediately.
  if (!open || !movie) return null;

  const youtubeKey = trailer?.available ? trailer?.youtube_key : null;
  const embedSrc = youtubeKey
    ? `https://www.youtube.com/embed/${encodeURIComponent(youtubeKey)}?autoplay=1&rel=0&modestbranding=1`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${movie.title} trailer`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-3xl border border-white/15 bg-[#0b0c16] shadow-2xl overflow-hidden cinema-glow"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10 bg-[#101222]">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl accent-gradient text-white shrink-0">
              <Film size={15} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {trailer?.name || `${movie.title} — Trailer`}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {movie.title} ({movie.year})
              </p>
            </div>
            {trailer?.official && (
              <Badge tone="accent" className="hidden sm:inline-flex">
                Official Trailer
              </Badge>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close trailer modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-slate-200 hover:bg-white/[0.14] hover:text-white transition cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Responsive 16:9 Player Area */}
        <div className="relative w-full aspect-video bg-[#05060b] flex items-center justify-center">
          {loading ? (
            <div className="text-xs font-mono text-violet-200 flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-400 animate-pulse" />
              Loading trailer from TMDB...
            </div>
          ) : embedSrc ? (
            <iframe
              src={embedSrc}
              title={`${movie.title} YouTube Trailer`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <div className="px-6 py-10 text-center space-y-2.5 max-w-md">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] border border-white/10 text-slate-400 mx-auto">
                <Film size={22} />
              </span>
              <p className="font-display text-lg font-semibold text-white">
                Trailer currently unavailable.
              </p>
              <p className="text-xs text-slate-400">
                No official YouTube trailer was returned by TMDB for this title right now.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
