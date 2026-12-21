import { useEffect, useState } from "react";
import { Calendar, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import MovieCard from "../components/movies/MovieCard";
import { DECADES, GENRES } from "../constants/catalog";
import { extractApiError, moviesApi } from "../services/apiClient";

export default function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [selectedGenre, setSelectedGenre] = useState(searchParams.get("genre") || "All");
  const [releaseYear, setReleaseYear] = useState(searchParams.get("year") || "");
  const [selectedDecade, setSelectedDecade] = useState("All");
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState("rating_desc");

  const [movies, setMovies] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setQuery(searchParams.get("q") || "");
    setSelectedGenre(searchParams.get("genre") || "All");
    setReleaseYear(searchParams.get("year") || "");
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const parsedYear =
          releaseYear.trim().length === 4 && /^\d{4}$/.test(releaseYear.trim())
            ? Number(releaseYear.trim())
            : undefined;
        const res = await moviesApi.list({
          search: query.trim() || undefined,
          genre: selectedGenre !== "All" ? selectedGenre : undefined,
          year: parsedYear,
          decade: !parsedYear && selectedDecade !== "All" ? selectedDecade : undefined,
          min_rating: minRating > 0 ? minRating : undefined,
          sort_by: sortBy,
        });
        if (active) {
          setMovies(res.items);
          setTotal(res.total);
        }
      } catch (err) {
        if (active) {
          setError(extractApiError(err, "Failed to query movies from backend API."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, selectedGenre, releaseYear, selectedDecade, minRating, sortBy]);

  const handleGenreChange = (genre) => {
    setSelectedGenre(genre);
    const next = new URLSearchParams(searchParams);
    if (genre === "All") next.delete("genre");
    else next.set("genre", genre);
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setQuery("");
    setSelectedGenre("All");
    setReleaseYear("");
    setSelectedDecade("All");
    setMinRating(0);
    setSortBy("rating_desc");
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters =
    query.trim() !== "" ||
    selectedGenre !== "All" ||
    releaseYear.trim() !== "" ||
    selectedDecade !== "All" ||
    minRating > 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Badge tone="accent">
            <SlidersHorizontal size={12} />
            Live Catalog Explorer
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Discover Movies
          </h1>
          <p className="text-sm text-slate-400">
            Search movies by title, genre, or release year directly through the CineMatch FastAPI backend.
          </p>
        </div>
        <p className="text-xs font-mono text-slate-400">
          {loading ? (
            "Querying database..."
          ) : (
            <>
              Showing <span className="text-white font-semibold">{total}</span> matching films
            </>
          )}
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          {/* Title / Director / Cast Search */}
          <div className="md:col-span-4 relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, genre, year, director..."
              className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
            />
          </div>

          {/* Exact Release Year Filter */}
          <div className="md:col-span-2 relative">
            <Calendar
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="number"
              min={1888}
              max={2030}
              value={releaseYear}
              onChange={(e) => setReleaseYear(e.target.value)}
              aria-label="Filter by release year"
              placeholder="Year (e.g. 2014)"
              className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
            />
          </div>

          {/* Decade */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by decade"
              value={selectedDecade}
              onChange={(e) => {
                setSelectedDecade(e.target.value);
                if (e.target.value !== "All") setReleaseYear("");
              }}
              className="w-full rounded-xl border border-white/12 bg-[#121322] px-3 py-2.5 text-sm text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
            >
              <option value="All">All Decades</option>
              {DECADES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Minimum Rating */}
          <div className="md:col-span-2">
            <select
              aria-label="Minimum rating"
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              className="w-full rounded-xl border border-white/12 bg-[#121322] px-3 py-2.5 text-sm text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
            >
              <option value={0}>Any Rating</option>
              <option value={8.0}>8.0+ Rated</option>
              <option value={8.5}>8.5+ Rated</option>
              <option value={8.7}>8.7+ Acclaimed</option>
            </select>
          </div>

          {/* Sort + Reset */}
          <div className="md:col-span-2 flex gap-2">
            <select
              aria-label="Sort movies"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="flex-1 min-w-0 rounded-xl border border-white/12 bg-[#121322] px-2.5 py-2.5 text-sm text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
            >
              <option value="rating_desc">Top Rated</option>
              <option value="year_desc">Newest</option>
              <option value="year_asc">Classic</option>
              <option value="title_asc">Title A–Z</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset all filters"
                className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-slate-300 hover:text-white hover:border-violet-400/50 cursor-pointer shrink-0"
              >
                <RotateCcw size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {["All", ...GENRES].map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                onClick={() => handleGenreChange(genre)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-medium border transition-all cursor-pointer ${
                  active
                    ? "accent-gradient border-violet-300/40 text-white shadow-md shadow-violet-950/60"
                    : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09] hover:text-white"
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-white/[0.06] bg-[#10111c] h-[360px] animate-pulse"
            />
          ))}
        </div>
      ) : movies.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
          <h2 className="font-display text-xl font-bold text-white">
            No matching movies found
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Try widening your title, genre, release year, or minimum rating filters.
          </p>
          <Button onClick={resetFilters} variant="secondary">
            <RotateCcw size={15} />
            Reset Filters
          </Button>
        </div>
      )}
    </div>
  );
}
