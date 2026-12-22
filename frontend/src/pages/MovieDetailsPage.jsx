import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Film,
  Globe,
  Heart,
  LogIn,
  Play,
  Sigma,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import StarRating from "../components/ui/StarRating";
import SectionHeader from "../components/ui/SectionHeader";
import MoviePoster from "../components/movies/MoviePoster";
import MovieRow from "../components/movies/MovieRow";
import TrailerModal from "../components/movies/TrailerModal";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError, moviesApi } from "../services/apiClient";

export default function MovieDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    isAuthenticated,
    isInWatchlist,
    toggleWatchlist,
    isWatched,
    toggleWatched,
    userRatings,
    setMovieRating,
    removeMovieRating,
    showToast,
  } = useCineMatch();

  const [movie, setMovie] = useState(null);
  const [similarMovies, setSimilarMovies] = useState([]);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [failedVideoThumbs, setFailedVideoThumbs] = useState({});
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState(null);

  const [score, setScore] = useState(0);
  const [note, setNote] = useState("");
  const [savingRating, setSavingRating] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    setBackdropFailed(false);
    setFailedVideoThumbs({});
    setTrailerOpen(false);
    setSelectedVideo(null);
    moviesApi
      .getDetails(id)
      .then((res) => {
        if (active) {
          setMovie(res.movie);
          setSimilarMovies(res.similarMovies);
          setVideos(res.videos || []);
        }
      })
      .catch((err) => {
        if (active) setLoadError(extractApiError(err, "Movie not found."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const existingRating = movie ? userRatings[movie.id] : null;

  useEffect(() => {
    setScore(existingRating?.score || 0);
    setNote(existingRating?.note || "");
  }, [movie?.id, existingRating?.score, existingRating?.note]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 flex justify-center">
        <div className="glass-panel rounded-2xl px-6 py-4 text-xs font-mono text-violet-200">
          Fetching movie details...
        </div>
      </div>
    );
  }

  if (loadError || !movie) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold text-white">Movie Not Found</h1>
        <p className="text-sm text-slate-400">
          {loadError || "The requested film could not be located in the CineMatch database."}
        </p>
        <Button to="/discover">Back to Movie Discovery</Button>
      </div>
    );
  }

  const saved = isInWatchlist(movie.id);
  const watched = isWatched(movie.id);
  const formattedRelease = movie.releaseDate || (movie.year ? String(movie.year) : "Release date TBA");
  const directorLabel =
    movie.director && movie.director !== "TMDB Verified" ? movie.director : "Not listed";
  const castList = Array.isArray(movie.cast) ? movie.cast.filter(Boolean) : [];
  const hasRating = Number(movie.rating) > 0;

  const openVideoInModal = (video = null) => {
    setSelectedVideo(video);
    setTrailerOpen(true);
  };

  const handleSaveRating = async (event) => {
    event.preventDefault();
    if (score < 1) return;
    setSavingRating(true);
    try {
      await setMovieRating(movie.id, score, note.trim(), movie.title);
    } catch (err) {
      showToast(extractApiError(err, "Could not save rating."), "warn");
    } finally {
      setSavingRating(false);
    }
  };

  const handleDeleteRating = async () => {
    setSavingRating(true);
    try {
      await removeMovieRating(movie.id, movie.title);
      setScore(0);
      setNote("");
    } catch (err) {
      showToast(extractApiError(err, "Could not remove rating."), "warn");
    } finally {
      setSavingRating(false);
    }
  };

  const handleToggleWatchlist = async () => {
    if (!isAuthenticated) {
      showToast("Sign in to manage your favourites & watchlist", "warn");
      navigate("/login");
      return;
    }
    try {
      await toggleWatchlist(movie.id, movie.title);
    } catch (err) {
      showToast(extractApiError(err, "Could not update watchlist."), "warn");
    }
  };

  const handleToggleWatched = async () => {
    if (!isAuthenticated) {
      showToast("Sign in to track watched movies", "warn");
      navigate("/login");
      return;
    }
    try {
      await toggleWatched(movie.id, movie.title);
    } catch (err) {
      showToast(extractApiError(err, "Could not update watched status."), "warn");
    }
  };

  return (
    <div className="pb-14">
      {/* Large Cinematic Movie Backdrop Hero */}
      <section className="relative overflow-hidden border-b border-white/10">
        {movie.backdropUrl && !backdropFailed ? (
          <>
            <img
              src={movie.backdropUrl}
              alt={`${movie.title} backdrop`}
              loading="eager"
              onError={() => setBackdropFailed(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35 scale-105"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07070d] via-[#07070d]/75 to-[#07070d]/55" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07070d] via-[#07070d]/60 to-transparent" />
          </>
        ) : (
          <div
            className="pointer-events-none absolute inset-0 opacity-75"
            style={{
              background: `radial-gradient(circle at 25% 25%, ${movie.posterTheme.glow}42 0%, transparent 55%), radial-gradient(circle at 80% 70%, ${movie.posterTheme.accent}30 0%, transparent 52%)`,
            }}
          />
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 relative space-y-8">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white transition cursor-pointer"
          >
            <ArrowLeft size={15} />
            Back
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-4 flex justify-center lg:justify-start">
              <div className="w-[240px] sm:w-[290px] rounded-2xl overflow-hidden border border-white/15 cinema-glow">
                <MoviePoster movie={movie} size="lg" />
              </div>
            </div>

            <div className="lg:col-span-8 space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent">{movie.genre}</Badge>
                <Badge tone="default">
                  <Calendar size={11} />
                  {formattedRelease}
                </Badge>
                <Badge tone="default">
                  <Clock size={11} />
                  {movie.runtime}
                </Badge>
                <Badge tone="default">
                  <Globe size={11} />
                  {movie.language}
                </Badge>
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                  {movie.title}
                </h1>
                {movie.tagline && (
                  <p className="text-sm sm:text-base italic text-violet-200/90">
                    &ldquo;{movie.tagline}&rdquo;
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-6 py-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 border border-amber-400/30">
                    <Star size={18} className="fill-amber-400 text-amber-400" />
                  </span>
                  <div>
                    <p className="font-display text-lg font-bold text-white">
                      {hasRating ? (
                        <>
                          {Number(movie.rating).toFixed(1)}{" "}
                          <span className="text-xs font-normal text-slate-400">/ 10</span>
                        </>
                      ) : (
                        <span className="text-sm font-semibold text-slate-300">NR</span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {hasRating
                        ? movie.tmdbSyncedAt
                          ? "TMDB Rating"
                          : "Catalog Rating"
                        : "Not yet rated"}
                    </p>
                  </div>
                </div>

                {existingRating && (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/20 border border-violet-400/35 text-violet-300 font-mono text-sm font-bold">
                      {existingRating.score}★
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">Your Rating</p>
                      <p className="text-[11px] text-slate-400">Saved to Account</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Overview */}
              <div className="space-y-1.5">
                <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  Overview
                </h2>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-3xl">
                  {movie.synopsis}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {(movie.genres || []).map((genre) => (
                  <Link
                    key={genre}
                    to={`/discover?genre=${encodeURIComponent(genre)}`}
                    className="rounded-lg bg-white/[0.06] border border-white/10 px-3 py-1 text-xs font-medium text-slate-200 hover:border-violet-400/50 hover:text-white transition"
                  >
                    {genre}
                  </Link>
                ))}
                {(movie.moods || []).map((mood) => (
                  <span
                    key={mood}
                    className="rounded-lg bg-blue-500/10 border border-blue-400/20 px-3 py-1 text-xs text-blue-200"
                  >
                    {mood}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="glass-panel rounded-2xl p-4 space-y-1.5">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Film size={12} className="text-violet-400" />
                    Director
                  </p>
                  <p className="text-sm font-semibold text-white">{directorLabel}</p>
                </div>
                <div className="glass-panel rounded-2xl p-4 space-y-2">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Users size={12} className="text-blue-400" />
                    Top Cast
                  </p>
                  {castList.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {castList.map((actor) => (
                        <span
                          key={actor}
                          className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-0.5 text-xs text-slate-200"
                        >
                          {actor}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">Cast information unavailable.</p>
                  )}
                </div>
              </div>

              {/* Action Buttons including Watch Trailer */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button size="lg" onClick={() => openVideoInModal(null)}>
                  <Play size={16} className="fill-white" />
                  Watch Trailer
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={handleToggleWatchlist}
                >
                  <Heart size={16} className={saved ? "fill-violet-400 text-violet-400" : ""} />
                  {saved ? "Saved in Favourites" : "Add to Favourites"}
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={handleToggleWatched}
                >
                  {watched ? (
                    <CheckCircle2 size={16} className="text-emerald-400" />
                  ) : (
                    <Eye size={16} />
                  )}
                  {watched ? "Watched" : "Mark as Watched"}
                </Button>
                <Button to="/math-analysis" variant="ghost" size="lg">
                  <Sigma size={16} />
                  Math Lab
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-14">
        {/* Available Trailers & Videos from TMDB */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-violet-300">
                TMDB Video Library
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Trailers &amp; Videos
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              {videos.length > 0
                ? `${videos.length} verified YouTube ${videos.length === 1 ? "video" : "videos"} available — plays in-app`
                : "Official YouTube trailers are fetched live from TMDB when available."}
            </p>
          </div>

          {videos.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {videos.slice(0, 6).map((vid) => (
                <button
                  key={vid.youtube_key}
                  type="button"
                  onClick={() => openVideoInModal(vid)}
                  className="group text-left rounded-2xl border border-white/10 bg-[#10111c] overflow-hidden transition hover:border-violet-400/50 hover:-translate-y-0.5 cursor-pointer"
                >
                  <div className="relative aspect-video bg-[#080912] overflow-hidden">
                    {!failedVideoThumbs[vid.youtube_key] ? (
                      <img
                        src={`https://i.ytimg.com/vi/${encodeURIComponent(vid.youtube_key)}/hqdefault.jpg`}
                        alt={vid.name}
                        loading="lazy"
                        onError={() =>
                          setFailedVideoThumbs((prev) => ({
                            ...prev,
                            [vid.youtube_key]: true,
                          }))
                        }
                        className="h-full w-full object-cover opacity-85 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
                      />
                    ) : movie.backdropUrl && !backdropFailed ? (
                      <img
                        src={movie.backdropUrl}
                        alt={vid.name}
                        loading="lazy"
                        className="h-full w-full object-cover opacity-70 transition duration-300 group-hover:scale-105 group-hover:opacity-90"
                      />
                    ) : (
                      <div
                        className="h-full w-full"
                        style={{
                          background: `linear-gradient(135deg, ${movie.posterTheme?.from || "#111326"}, ${movie.posterTheme?.via || "#1e1b4b"}, ${movie.posterTheme?.to || "#07070d"})`,
                        }}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <span className="absolute inset-0 m-auto inline-flex h-12 w-12 items-center justify-center rounded-full accent-gradient text-white shadow-lg transition group-hover:scale-110">
                      <Play size={18} className="fill-white ml-0.5" />
                    </span>
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="rounded-md bg-black/75 backdrop-blur-md border border-white/15 px-2 py-0.5 text-[10px] font-mono text-slate-200">
                        {vid.type}
                      </span>
                      {vid.official && (
                        <span className="rounded-md bg-violet-500/80 px-2 py-0.5 text-[10px] font-mono font-semibold text-white">
                          Official
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <p className="text-sm font-semibold text-white line-clamp-1 group-hover:text-violet-200 transition">
                      {vid.name}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400">
                      YouTube{vid.size ? ` · ${vid.size}p` : ""}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="glass-panel rounded-2xl px-5 py-4 text-xs text-slate-400 flex items-center gap-2.5">
              <Film size={15} className="text-slate-500 shrink-0" />
              <span>Trailer currently unavailable. No official YouTube videos were returned by TMDB for this movie.</span>
            </div>
          )}
        </section>

        <section className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5 border-violet-400/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Rate {movie.title}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Record a 1–5 star score persisted to your account to update your recommendations.
              </p>
            </div>
            {isAuthenticated && existingRating && (
              <Button
                variant="danger"
                size="sm"
                disabled={savingRating}
                onClick={handleDeleteRating}
              >
                <Trash2 size={14} />
                Remove Rating
              </Button>
            )}
          </div>

          {isAuthenticated ? (
            <form onSubmit={handleSaveRating} className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <StarRating value={score} onChange={setScore} size={26} showLabel />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rating-note" className="text-xs font-medium text-slate-300">
                  Personal Note (Optional)
                </label>
                <textarea
                  id="rating-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What stood out about the cinematography, pacing, or themes?"
                  className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition"
                />
              </div>

              <div className="flex items-center gap-3">
                <Button type="submit" disabled={score < 1 || savingRating}>
                  {savingRating
                    ? "Saving..."
                    : existingRating
                      ? "Update Rating"
                      : "Save Rating"}
                </Button>
                {score < 1 && (
                  <span className="text-xs text-slate-400">
                    Select 1 to 5 stars to save.
                  </span>
                )}
              </div>
            </form>
          ) : (
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-slate-300">
                Sign in to rate this movie and add it to your personal rating matrix.
              </p>
              <Button to="/login" size="sm">
                <LogIn size={14} />
                Sign In to Rate
              </Button>
            </div>
          )}
        </section>

        {similarMovies.length > 0 && (
          <section className="space-y-5">
            <SectionHeader
              eyebrow="Continue Exploring"
              title="More Movies Like This"
              subtitle={`Other catalog films sharing genres with ${movie.title}.`}
              actionLabel="Browse All"
              actionTo="/discover"
            />
            <MovieRow movies={similarMovies} layout="grid" />
          </section>
        )}
      </div>

      {/* Responsive YouTube Trailer Modal */}
      <TrailerModal
        movie={movie}
        open={trailerOpen}
        initialVideo={selectedVideo}
        preloadedVideos={videos}
        onClose={() => {
          setTrailerOpen(false);
          setSelectedVideo(null);
        }}
      />
    </div>
  );
}
