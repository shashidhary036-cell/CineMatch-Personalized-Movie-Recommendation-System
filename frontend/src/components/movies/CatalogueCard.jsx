import { ArrowUpRight, Calendar, Play, Star } from "lucide-react";
import { Link } from "react-router-dom";
import MoviePoster from "./MoviePoster";

export default function CatalogueCard({ item, compact = false, onWatchTrailer = null }) {
  const slug = item.localSlug || item.local_slug;
  const detailPath = slug
    ? `/movies/${slug}`
    : `/movies/tmdb-${item.tmdbId || item.tmdb_id}`;

  const releaseLabel = item.releaseDate || (item.year ? String(item.year) : "TBA");
  const ratingLabel = item.rating ? Number(item.rating).toFixed(1) : "NR";

  return (
    <article
      className={`group flex flex-col rounded-2xl border border-white/[0.08] bg-[#10111c] overflow-hidden transition-all duration-300 hover:-translate-y-1.5 hover:border-violet-400/45 hover:shadow-[0_22px_50px_-20px_rgba(124,58,237,0.45)] ${
        compact ? "w-[205px] sm:w-[225px] shrink-0 snap-start" : "w-full"
      }`}
    >
      <div className="relative overflow-hidden">
        <Link to={detailPath} className="block">
          <MoviePoster
            movie={{
              title: item.title,
              year: item.year || "",
              genre: item.genre || "Cinema",
              director: item.releaseDate || "TMDB Catalogue",
              posterUrl: item.posterUrl,
            }}
            className="w-full transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </Link>

        {/* Rating badge */}
        <div className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-lg bg-black/75 backdrop-blur-md px-2 py-1 text-[11px] font-mono font-semibold text-amber-300 border border-white/10">
          <Star size={11} className="fill-amber-400 text-amber-400" />
          <span>{ratingLabel}</span>
        </div>

        {/* Genre pill */}
        <div className="absolute bottom-3 left-3 inline-flex items-center rounded-md bg-black/75 backdrop-blur-md px-2 py-0.5 text-[10px] font-medium text-slate-200 border border-white/10">
          {item.genre || "Cinema"}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-3.5 gap-2.5">
        <div className="space-y-1.5">
          <h3 className="font-display text-sm font-semibold text-white leading-snug line-clamp-1 group-hover:text-violet-200 transition-colors">
            {item.title}
          </h3>

          <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
            <Calendar size={11} className="text-slate-500 shrink-0" />
            <span className="truncate">{releaseLabel}</span>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2 min-h-[2.2rem]">
            {item.overview || "Description currently unavailable."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={detailPath}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 text-xs font-semibold text-slate-100 transition-all duration-200 hover:bg-gradient-to-r hover:from-violet-600 hover:to-blue-600 hover:border-violet-400/50 hover:text-white"
          >
            <span>Details</span>
            <ArrowUpRight size={13} />
          </Link>
          {onWatchTrailer && (
            <button
              type="button"
              onClick={() => onWatchTrailer(item)}
              title={`Watch trailer for ${item.title}`}
              aria-label={`Watch trailer for ${item.title}`}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-violet-400/30 bg-violet-500/15 px-2.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/30 hover:text-white transition cursor-pointer shrink-0"
            >
              <Play size={12} className="fill-current" />
              <span className="hidden sm:inline">Trailer</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
