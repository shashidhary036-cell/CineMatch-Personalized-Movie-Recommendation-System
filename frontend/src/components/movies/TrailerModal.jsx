import { useEffect, useMemo, useState } from "react";
import { Film, Play, X } from "lucide-react";
import Badge from "../ui/Badge";
import { tmdbApi } from "../../services/apiClient";

const SAFE_YT_KEY_RE = /^[A-Za-z0-9_-]{6,20}$/;

function isValidYoutubeKey(key) {
  return typeof key === "string" && SAFE_YT_KEY_RE.test(key.trim());
}

export default function TrailerModal({
  movie,
  open,
  onClose,
  initialVideo = null,
  preloadedVideos = null,
}) {
  const [loading, setLoading] = useState(false);
  const [trailerData, setTrailerData] = useState(null);
  const [activeKey, setActiveKey] = useState(null);

  const movieIdentifier = useMemo(() => {
    if (!movie) return null;
    if (movie.slug) return movie.slug;
    if (movie.localSlug || movie.local_slug) return movie.localSlug || movie.local_slug;
    if (movie.id) return String(movie.id);
    if (movie.tmdbId || movie.tmdb_id) return `tmdb-${movie.tmdbId || movie.tmdb_id}`;
    return null;
  }, [movie]);

  useEffect(() => {
    if (!open || !movie) {
      setTrailerData(null);
      setActiveKey(null);
      setLoading(false);
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    let active = true;

    // If the caller already passed preloaded TMDB videos (from MovieDetailsPage), use them immediately
    if (Array.isArray(preloadedVideos) && preloadedVideos.length > 0) {
      const validVideos = preloadedVideos.filter((v) => isValidYoutubeKey(v?.youtube_key));
      const chosen =
        (initialVideo && isValidYoutubeKey(initialVideo.youtube_key) ? initialVideo : null) ||
        validVideos[0] ||
        null;

      if (chosen) {
        setTrailerData({
          available: true,
          youtube_key: chosen.youtube_key,
          name: chosen.name || `${movie.title} — Trailer`,
          official: Boolean(chosen.official),
          video_type: chosen.type || "Trailer",
          videos: validVideos,
        });
        setActiveKey(chosen.youtube_key);
        setLoading(false);
        return () => {
          active = false;
          window.removeEventListener("keydown", handleKeyDown);
          document.body.style.overflow = "";
        };
      }
    }

    // Otherwise fetch fresh/cached trailer + video list from our backend TMDB endpoint
    if (movieIdentifier) {
      setLoading(true);
      tmdbApi
        .getTrailer(movieIdentifier)
        .then((res) => {
          if (!active) return;
          const validVideos = (res?.videos || []).filter((v) => isValidYoutubeKey(v?.youtube_key));
          const fallbackPrimary =
            res?.available && isValidYoutubeKey(res?.youtube_key)
              ? {
                  youtube_key: res.youtube_key,
                  name: res.name || `${movie.title} — Trailer`,
                  official: Boolean(res.official),
                  type: res.video_type || "Trailer",
                }
              : null;

          const videosList =
            validVideos.length > 0
              ? validVideos
              : fallbackPrimary
                ? [fallbackPrimary]
                : [];

          const chosen =
            (initialVideo && isValidYoutubeKey(initialVideo.youtube_key) ? initialVideo : null) ||
            fallbackPrimary ||
            videosList[0] ||
            null;

          setTrailerData({
            available: Boolean(chosen),
            youtube_key: chosen?.youtube_key || null,
            name: chosen?.name || res?.name || `${movie.title} — Trailer`,
            official: Boolean(chosen?.official),
            video_type: chosen?.type || res?.video_type || "Trailer",
            message: res?.message || "Trailer currently unavailable.",
            videos: videosList,
          });
          setActiveKey(chosen?.youtube_key || null);
        })
        .catch(() => {
          if (!active) return;
          // Graceful fallback if the movie object already carries a validated trailer key
          if (isValidYoutubeKey(movie.trailerYoutubeKey)) {
            setTrailerData({
              available: true,
              youtube_key: movie.trailerYoutubeKey,
              name: movie.trailerName || `${movie.title} — Trailer`,
              official: Boolean(movie.trailerOfficial),
              video_type: "Trailer",
              videos: [],
            });
            setActiveKey(movie.trailerYoutubeKey);
          } else {
            setTrailerData({
              available: false,
              message: "Trailer currently unavailable.",
              videos: [],
            });
            setActiveKey(null);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setTrailerData({
        available: false,
        message: "Trailer currently unavailable.",
        videos: [],
      });
      setLoading(false);
    }

    return () => {
      active = false;
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [open, movie, movieIdentifier, initialVideo, preloadedVideos, onClose]);

  // Unmounting the iframe on close guarantees YouTube playback stops immediately.
  if (!open || !movie) return null;

  const videos = trailerData?.videos || [];
  const activeVideo =
    videos.find((v) => v.youtube_key === activeKey) ||
    (trailerData?.available && isValidYoutubeKey(trailerData?.youtube_key)
      ? {
          youtube_key: trailerData.youtube_key,
          name: trailerData.name,
          official: trailerData.official,
          type: trailerData.video_type || "Trailer",
        }
      : null);

  const youtubeKey =
    activeVideo && isValidYoutubeKey(activeVideo.youtube_key)
      ? activeVideo.youtube_key.trim()
      : null;

  const embedSrc = youtubeKey
    ? `https://www.youtube.com/embed/${encodeURIComponent(youtubeKey)}?autoplay=1&rel=0&modestbranding=1`
    : null;

  const badgeLabel = activeVideo
    ? activeVideo.official
      ? `Official ${activeVideo.type || "Trailer"}`
      : activeVideo.type || "Trailer"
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
                {activeVideo?.name || `${movie.title} — Trailer`}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {movie.title}
                {movie.year ? ` (${movie.year})` : ""}
              </p>
            </div>
            {badgeLabel && (
              <Badge tone={activeVideo?.official ? "accent" : "default"} className="hidden sm:inline-flex shrink-0">
                {badgeLabel}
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
              key={youtubeKey}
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
                {trailerData?.message || "Trailer currently unavailable."}
              </p>
              <p className="text-xs text-slate-400">
                No verified YouTube trailer was returned by TMDB for this title right now.
              </p>
            </div>
          )}
        </div>

        {/* Multi-Video Switcher (when TMDB returns multiple official trailers/teasers/clips) */}
        {!loading && videos.length > 1 && (
          <div className="border-t border-white/10 bg-[#0e101d] px-5 py-3">
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400 mb-2">
              Available TMDB Videos ({videos.length})
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
              {videos.map((vid) => {
                const isSelected = vid.youtube_key === youtubeKey;
                return (
                  <button
                    key={vid.youtube_key}
                    type="button"
                    onClick={() => setActiveKey(vid.youtube_key)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition shrink-0 cursor-pointer ${
                      isSelected
                        ? "border-violet-400/60 bg-violet-500/20 text-white"
                        : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white"
                    }`}
                  >
                    <Play size={11} className={isSelected ? "fill-violet-300 text-violet-300" : ""} />
                    <span className="max-w-[200px] truncate">{vid.name}</span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {vid.official ? `Official ${vid.type}` : vid.type}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
