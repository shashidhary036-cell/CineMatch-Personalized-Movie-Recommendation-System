import { useState } from "react";
import { ArrowUpRight, Heart, Star } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useCineMatch } from "../../context/CineMatchContext";
import { extractApiError } from "../../services/apiClient";
import MoviePoster from "./MoviePoster";

export default function MovieCard({ movie, compact = false }) {
  const { isAuthenticated, isInWatchlist, toggleWatchlist, userRatings, showToast } =
    useCineMatch();
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const saved = isInWatchlist(movie.id);
  const myRating = userRatings[movie.id];
  const detailPath = `/movies/${movie.slug || movie.id}`;

  const handleWatchlistClick = async () => {
    if (!isAuthenticated) {
      showToast("Sign in to manage your watchlist", "warn");
      navigate("/login");
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      await toggleWatchlist(movie.id, movie.title);
    } catch (err) {
      showToast(extractApiError(err, "Could not update watchlist"), "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="group relative flex flex-col rounded-2xl border border-white/[0.08] bg-[#10111c] overflow-hidden transition-all duration-300 hover:-translate-y-1.5 hover:border-violet-400/40 hover:shadow-[0_20px_45px_-18px_rgba(99,102,241,0.45)]">
      <div className="relative overflow-hidden">
        <Link to={detailPath} className="block">
          <MoviePoster
            movie={movie}
            className="w-full transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </Link>

        <div className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/15 px-2 py-1 text-xs font-semibold text-white">
          <Star size={12} className="fill-amber-400 text-amber-400" />
          <span>{Number(movie.rating).toFixed(1)}</span>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleWatchlistClick}
          title={saved ? "Remove from Favourites" : "Add to Favourites"}
          aria-label={saved ? `Remove ${movie.title} from favourites` : `Add ${movie.title} to favourites`}
          className={`absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg backdrop-blur-md border transition-all duration-200 cursor-pointer disabled:opacity-50 ${
            saved
              ? "bg-violet-500/90 border-violet-300/60 text-white shadow-lg shadow-violet-950/60"
              : "bg-black/65 border-white/15 text-slate-200 hover:bg-violet-600/80 hover:border-violet-400/60"
          }`}
        >
          <Heart size={15} className={saved ? "fill-white" : ""} />
        </button>

        {myRating && (
          <div className="absolute bottom-3 right-3 rounded-md bg-violet-600/85 backdrop-blur px-2 py-0.5 text-[10px] font-mono font-semibold text-white border border-violet-300/30">
            You: {myRating.score}★
          </div>
        )}
      </div>

      <div className={`flex flex-1 flex-col justify-between ${compact ? "p-3.5 gap-2.5" : "p-4 gap-3"}`}>
        <div className="space-y-1.5">
          <h3 className="font-display text-sm sm:text-[15px] font-semibold text-white leading-snug line-clamp-1 group-hover:text-violet-200 transition-colors">
            {movie.title}
          </h3>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center rounded-md bg-white/[0.06] border border-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-slate-300">
              {movie.genre}
            </span>
            <span className="font-mono text-[11px] text-slate-400">{movie.year}</span>
          </div>
        </div>

        <Link
          to={detailPath}
          className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 text-xs font-semibold text-slate-100 transition-all duration-200 hover:bg-gradient-to-r hover:from-violet-600 hover:to-blue-600 hover:border-violet-400/50 hover:text-white"
        >
          <span>View Details</span>
          <ArrowUpRight size={14} />
        </Link>
      </div>
    </article>
  );
}
