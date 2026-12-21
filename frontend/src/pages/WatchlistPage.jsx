import { useMemo, useState } from "react";
import { Bookmark, Compass, Search } from "lucide-react";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import MovieCard from "../components/movies/MovieCard";
import { GENRES } from "../constants/catalog";
import { useCineMatch } from "../context/CineMatchContext";

export default function WatchlistPage() {
  const { watchlistItems } = useCineMatch();
  const [query, setQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState("All");

  const watchlistMovies = useMemo(() => {
    return watchlistItems
      .map((item) => item.movie)
      .filter(Boolean)
      .filter((movie) => {
        if (genreFilter !== "All" && !(movie.genres || []).includes(genreFilter)) {
          return false;
        }
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          return (
            movie.title.toLowerCase().includes(q) ||
            movie.director.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [watchlistItems, query, genreFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Badge tone="accent">
            <Bookmark size={12} />
            SQLite Watchlist
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            My Watchlist
          </h1>
          <p className="text-sm text-slate-400">
            Movies saved to your account in SQLite. Click the bookmark button on any movie card to add or remove titles.
          </p>
        </div>

        <Button to="/discover" variant="secondary">
          <Compass size={15} />
          Add More Movies
        </Button>
      </div>

      {watchlistItems.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter your watchlist..."
              className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <select
              aria-label="Filter watchlist by genre"
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="rounded-xl border border-white/12 bg-[#121322] px-3 py-2 text-xs font-medium text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
            >
              <option value="All">All Genres</option>
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <span className="text-xs font-mono text-slate-400 shrink-0">
              {watchlistMovies.length} saved
            </span>
          </div>
        </div>
      )}

      {watchlistMovies.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {watchlistMovies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 border border-violet-400/30 text-violet-300 mx-auto">
            <Bookmark size={24} />
          </span>
          <h2 className="font-display text-xl font-bold text-white">
            {watchlistItems.length === 0
              ? "Your watchlist is empty"
              : "No watchlisted movies match this filter"}
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {watchlistItems.length === 0
              ? "Browse the discovery catalog and bookmark films you want to watch next."
              : "Try clearing your search or genre filter to see all saved titles."}
          </p>
          <div className="flex justify-center gap-3">
            {watchlistItems.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setGenreFilter("All");
                }}
              >
                Clear Filter
              </Button>
            )}
            <Button to="/discover">Explore Movies</Button>
          </div>
        </div>
      )}
    </div>
  );
}
