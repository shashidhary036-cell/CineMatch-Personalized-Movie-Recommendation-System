import { useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Heart,
  Sigma,
  Sparkles,
  Star,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useCineMatch } from "../../context/CineMatchContext";
import { extractApiError } from "../../services/apiClient";
import MoviePoster from "./MoviePoster";

export default function RecommendationCard({ recommendation }) {
  const { movie, predicted_score, reasons } = recommendation;
  const { isInWatchlist, toggleWatchlist, showToast } = useCineMatch();
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [busy, setBusy] = useState(false);

  const saved = isInWatchlist(movie.id);
  const detailPath = `/movies/${movie.slug || movie.id}`;

  const handleWatchlist = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await toggleWatchlist(movie.id, movie.title);
    } catch (err) {
      showToast(extractApiError(err, "Watchlist update failed"), "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="group flex flex-col rounded-2xl border border-violet-400/20 bg-[#10111e] overflow-hidden transition-all duration-300 hover:-translate-y-1.5 hover:border-violet-400/50 hover:shadow-[0_22px_50px_-20px_rgba(124,58,237,0.5)]">
      <div className="relative overflow-hidden">
        <Link to={detailPath} className="block">
          <MoviePoster
            movie={movie}
            className="w-full transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </Link>

        {/* Predicted Match Score Pill */}
        <div className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-lg accent-gradient px-2.5 py-1 text-[11px] font-mono font-bold text-white shadow-lg">
          <Sparkles size={11} />
          <span>{predicted_score.toFixed(2)} / 5</span>
        </div>

        {/* Favourite button */}
        <button
          type="button"
          disabled={busy}
          onClick={handleWatchlist}
          title={saved ? "Remove from Favourites" : "Add to Favourites"}
          aria-label={saved ? `Remove ${movie.title} from favourites` : `Add ${movie.title} to favourites`}
          className={`absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg backdrop-blur-md border transition cursor-pointer disabled:opacity-50 ${
            saved
              ? "bg-violet-500/90 border-violet-300/60 text-white"
              : "bg-black/65 border-white/15 text-slate-200 hover:bg-violet-600/80"
          }`}
        >
          <Heart size={15} className={saved ? "fill-white" : ""} />
        </button>

        {/* Catalog rating */}
        <div className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-black/75 backdrop-blur px-2 py-0.5 text-[10px] font-mono text-amber-300 border border-white/10">
          <Star size={10} className="fill-amber-400 text-amber-400" />
          <span>{Number(movie.rating).toFixed(1)}</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4 gap-3">
        <div className="space-y-2.5">
          <div className="space-y-1">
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

          {/* Why Recommended */}
          <div className="rounded-xl bg-violet-500/[0.08] border border-violet-400/20 p-2.5 space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-wider text-violet-300">
              Why Recommended
            </p>
            <p className="text-[11px] text-slate-200 leading-snug">
              {reasons[0]}
            </p>
            {reasons.length > 1 && (
              <p className="text-[10px] text-slate-400 leading-snug">
                + {reasons[1]}
              </p>
            )}
          </div>

          {/* Expandable Linear Algebra Score Breakdown */}
          <button
            type="button"
            onClick={() => setShowBreakdown((prev) => !prev)}
            className="w-full flex items-center justify-between text-[11px] font-mono text-slate-400 hover:text-violet-300 transition cursor-pointer pt-0.5"
          >
            <span className="inline-flex items-center gap-1">
              <Sigma size={12} />
              Model Breakdown
            </span>
            {showBreakdown ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>

          {showBreakdown && (
            <div className="rounded-xl bg-[#070811] border border-white/10 p-2.5 space-y-1 font-mono text-[10px]">
              {[
                ["User CF", recommendation.user_cf_score],
                ["Movie Sim", recommendation.movie_similarity_score],
                ["Pref Vec", recommendation.preference_score],
                ["Mat Fact", recommendation.matrix_factorization_score],
                ["NumPy SVD", recommendation.svd_score],
              ].map(([label, val]) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-slate-400">{label}</span>
                  <span className="text-blue-200">{Number(val).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <Link
          to={detailPath}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 text-xs font-semibold text-slate-100 transition-all duration-200 hover:bg-gradient-to-r hover:from-violet-600 hover:to-blue-600 hover:border-violet-400/50 hover:text-white"
        >
          <span>View Details</span>
          <ArrowUpRight size={14} />
        </Link>
      </div>
    </article>
  );
}
