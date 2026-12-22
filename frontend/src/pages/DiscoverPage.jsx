import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Calendar,
  ChevronDown,
  Globe,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import MovieCard from "../components/movies/MovieCard";
import { DECADES, GENRES } from "../constants/catalog";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError, moviesApi, tmdbApi } from "../services/apiClient";

const PAGE_SIZE = 24;

export default function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, refreshMovies, showToast } = useCineMatch();

  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [selectedGenre, setSelectedGenre] = useState(searchParams.get("genre") || "All");
  const [releaseYear, setReleaseYear] = useState(searchParams.get("year") || "");
  const [selectedDecade, setSelectedDecade] = useState("All");
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState("rating_desc");

  const [movies, setMovies] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  // Global TMDB live search & 1-click import state
  const [tmdbResults, setTmdbResults] = useState([]);
  const [tmdbSearching, setTmdbSearching] = useState(false);
  const [tmdbSearchRan, setTmdbSearchRan] = useState(false);
  const [tmdbError, setTmdbError] = useState("");
  const [importingId, setImportingId] = useState(null);

  useEffect(() => {
    setQuery(searchParams.get("q") || "");
    setSelectedGenre(searchParams.get("genre") || "All");
    setReleaseYear(searchParams.get("year") || "");
  }, [searchParams]);

  const buildFilterParams = (offset = 0) => {
    const parsedYear =
      releaseYear.trim().length === 4 && /^\d{4}$/.test(releaseYear.trim())
        ? Number(releaseYear.trim())
        : undefined;
    return {
      search: query.trim() || undefined,
      genre: selectedGenre !== "All" ? selectedGenre : undefined,
      year: parsedYear,
      decade: !parsedYear && selectedDecade !== "All" ? selectedDecade : undefined,
      min_rating: minRating > 0 ? minRating : undefined,
      sort_by: sortBy,
      limit: PAGE_SIZE,
      offset,
    };
  };

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      setTmdbResults([]);
      setTmdbSearchRan(false);
      setTmdbError("");
      try {
        const res = await moviesApi.list(buildFilterParams(0));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, selectedGenre, releaseYear, selectedDecade, minRating, sortBy]);

  const handleLoadMore = async () => {
    if (loadingMore || movies.length >= total) return;
    setLoadingMore(true);
    try {
      const res = await moviesApi.list(buildFilterParams(movies.length));
      setMovies((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const next = res.items.filter((m) => !seen.has(m.id));
        return [...prev, ...next];
      });
      setTotal(res.total);
    } catch (err) {
      showToast(extractApiError(err, "Could not load more movies."), "warn");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleGlobalTmdbSearch = async () => {
    const cleaned = query.trim();
    if (cleaned.length < 2 || tmdbSearching) return;
    setTmdbSearching(true);
    setTmdbError("");
    setTmdbSearchRan(true);
    try {
      const parsedYear =
        releaseYear.trim().length === 4 && /^\d{4}$/.test(releaseYear.trim())
          ? Number(releaseYear.trim())
          : undefined;
      const res = await tmdbApi.search(cleaned, parsedYear);
      setTmdbResults(res.results || []);
    } catch (err) {
      setTmdbError(extractApiError(err, "Unable to search global TMDB right now."));
    } finally {
      setTmdbSearching(false);
    }
  };

  const handleImportMovie = async (item) => {
    if (!isAuthenticated) {
      showToast("Sign in to import new TMDB movies into the catalog.", "warn");
      navigate("/login");
      return;
    }
    if (importingId !== null) return;
    setImportingId(item.tmdb_id);
    try {
      const res = await tmdbApi.importMovie(item.tmdb_id);
      await refreshMovies();
      showToast(
        res.created
          ? `Imported "${res.movie.title}" into CineMatch catalog`
          : `Opened "${res.movie.title}" from catalog`,
        "success"
      );
      navigate(`/movies/${res.movie.slug || res.movie.id}`);
    } catch (err) {
      showToast(extractApiError(err, "Failed to import movie from TMDB."), "warn");
    } finally {
      setImportingId(null);
    }
  };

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
    setTmdbResults([]);
    setTmdbSearchRan(false);
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters =
    query.trim() !== "" ||
    selectedGenre !== "All" ||
    releaseYear.trim() !== "" ||
    selectedDecade !== "All" ||
    minRating > 0;

  const remainingCount = Math.max(0, total - movies.length);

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
            Browse 200+ catalog films by title, genre, or release year — or search global TMDB to import any movie live.
          </p>
        </div>
        <p className="text-xs font-mono text-slate-400">
          {loading ? (
            "Querying database..."
          ) : (
            <>
              Showing <span className="text-white font-semibold">{movies.length}</span> of{" "}
              <span className="text-white font-semibold">{total}</span> matching films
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
              <option value={7.5}>7.5+ Rated</option>
              <option value={8.0}>8.0+ Rated</option>
              <option value={8.5}>8.5+ Acclaimed</option>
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

        <div className="flex flex-wrap items-center justify-between gap-3">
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

          {query.trim().length >= 2 && (
            <button
              type="button"
              disabled={tmdbSearching}
              onClick={handleGlobalTmdbSearch}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/35 bg-blue-500/15 px-3.5 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/25 transition cursor-pointer disabled:opacity-60"
            >
              {tmdbSearching ? <Loader2 size={13} className="animate-spin" /> : <Globe size={13} />}
              <span>Search Global TMDB for &ldquo;{query.trim()}&rdquo;</span>
            </button>
          )}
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
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {movies.map((movie) => (
              <MovieCard key={movie.id} movie={movie} />
            ))}
          </div>

          {remainingCount > 0 && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={loadingMore}
                onClick={handleLoadMore}
              >
                {loadingMore ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Loading more films...
                  </>
                ) : (
                  <>
                    <ChevronDown size={16} />
                    Load More Movies ({remainingCount} remaining)
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
          <h2 className="font-display text-xl font-bold text-white">
            No matching movies in local catalog
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Try widening your filters — or search TMDB&apos;s global library to import this film directly into CineMatch.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {query.trim().length >= 2 && (
              <Button
                type="button"
                disabled={tmdbSearching}
                onClick={handleGlobalTmdbSearch}
              >
                {tmdbSearching ? <Loader2 size={15} className="animate-spin" /> : <Globe size={15} />}
                Search Global TMDB
              </Button>
            )}
            <Button onClick={resetFilters} variant="secondary">
              <RotateCcw size={15} />
              Reset Filters
            </Button>
          </div>
        </div>
      )}

      {/* Global TMDB Search Results & 1-Click Import Panel */}
      {tmdbSearchRan && (
        <section className="glass-panel rounded-3xl p-6 space-y-5 border border-blue-400/25">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <Badge tone="blue">
                <Globe size={12} />
                Global TMDB Search
              </Badge>
              <h2 className="font-display text-xl font-bold text-white">
                TMDB Results for &ldquo;{query.trim()}&rdquo;
              </h2>
              <p className="text-xs text-slate-400">
                Import any title into your CineMatch database to rate it, save it to your watchlist, and include it in recommendations.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {tmdbSearching ? "Searching TMDB..." : `${tmdbResults.length} results`}
            </span>
          </div>

          {tmdbError && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              {tmdbError}
            </div>
          )}

          {!tmdbSearching && tmdbResults.length === 0 && !tmdbError ? (
            <p className="text-sm text-slate-400">No matching movies returned by TMDB.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {tmdbResults.map((item) => {
                const isImporting = importingId === item.tmdb_id;
                return (
                  <div
                    key={item.tmdb_id}
                    className="flex gap-3.5 rounded-2xl border border-white/10 bg-[#0d0f1b] p-3.5 hover:border-blue-400/40 transition"
                  >
                    <div className="w-20 shrink-0 overflow-hidden rounded-xl bg-[#151729] aspect-[2/3]">
                      {item.posterUrl ? (
                        <img
                          src={item.posterUrl}
                          alt={`${item.title} poster`}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-[10px] font-mono text-slate-500 text-center p-2">
                          No Poster
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div className="space-y-1">
                        <h3 className="font-display text-sm font-semibold text-white line-clamp-1">
                          {item.title}
                        </h3>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                          <span>{item.year || "N/A"}</span>
                          {item.rating ? (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Star size={10} className="fill-amber-400 text-amber-400" />
                              {Number(item.rating).toFixed(1)}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                          {item.overview || "No overview provided by TMDB."}
                        </p>
                      </div>

                      {item.already_in_catalog && item.local_slug ? (
                        <Link
                          to={`/movies/${item.local_slug}`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] border border-white/10 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-violet-600/80 transition"
                        >
                          <span>In Catalog &middot; View</span>
                          <ArrowUpRight size={13} />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled={isImporting}
                          onClick={() => handleImportMovie(item)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl accent-gradient px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                        >
                          {isImporting ? (
                            <>
                              <Loader2 size={13} className="animate-spin" />
                              Importing...
                            </>
                          ) : (
                            <>
                              <Plus size={13} />
                              Import &amp; View
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
