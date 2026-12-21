import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  RefreshCw,
  Search,
  Sigma,
  Sparkles,
  Star,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import SectionHeader from "../components/ui/SectionHeader";
import MoviePoster from "../components/movies/MoviePoster";
import MovieRow from "../components/movies/MovieRow";
import MovieCard from "../components/movies/MovieCard";
import RecommendationCard from "../components/movies/RecommendationCard";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError, moviesApi } from "../services/apiClient";

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const STATUS_LABELS = {
  ok: { label: "Hybrid Linear Algebra Active", tone: "emerald" },
  cold_start: { label: "Cold-Start Vector Mode", tone: "blue" },
  single_rating: { label: "Single-Rating Adaptive Mode", tone: "accent" },
  all_movies_rated: { label: "All Catalog Movies Rated", tone: "amber" },
};

export default function DashboardPage() {
  const {
    user,
    movies,
    moviesLoading,
    watchlistItems,
    ratingItems,
    preferences,
    recommendationsState,
    recommendationsLoading,
    refreshRecommendations,
    isInWatchlist,
    toggleWatchlist,
    showToast,
  } = useCineMatch();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [genreCounts, setGenreCounts] = useState([]);

  useEffect(() => {
    let active = true;
    moviesApi
      .listGenres()
      .then((res) => {
        if (active) setGenreCounts(res.slice(0, 6));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const featuredList = useMemo(() => {
    const flagged = movies.filter((m) => m.featured);
    return flagged.length > 0 ? flagged : movies.slice(0, 3);
  }, [movies]);

  const featuredMovie = featuredList[featuredIndex] || movies[0] || null;

  const quickMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return movies
      .filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q) ||
          (m.genres || []).some((g) => g.toLowerCase().includes(q))
      )
      .slice(0, 5);
  }, [movies, searchQuery]);

  const topPreferredGenres = useMemo(() => {
    if (preferences.selected_genres?.length > 0) {
      return preferences.selected_genres.slice(0, 3);
    }
    return Object.entries(preferences.genre_weights || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([genre]) => genre);
  }, [preferences]);

  const trendingMovies = useMemo(() => movies.filter((m) => m.trending), [movies]);

  const [anchorMovieId, setAnchorMovieId] = useState(null);
  const resolvedAnchorId =
    anchorMovieId ?? ratingItems[0]?.movie?.id ?? movies[0]?.id ?? null;
  const anchorMovie = movies.find((m) => m.id === resolvedAnchorId) || movies[0] || null;

  const similarMovies = useMemo(() => {
    if (!anchorMovie) return [];
    return movies
      .filter((m) => m.id !== anchorMovie.id)
      .sort((a, b) => {
        const aOverlap = (a.genres || []).filter((g) =>
          (anchorMovie.genres || []).includes(g)
        ).length;
        const bOverlap = (b.genres || []).filter((g) =>
          (anchorMovie.genres || []).includes(g)
        ).length;
        if (bOverlap !== aOverlap) return bOverlap - aOverlap;
        return b.rating - a.rating;
      })
      .slice(0, 5);
  }, [movies, anchorMovie]);

  const genreCards = useMemo(() => {
    const accents = [
      "from-violet-600/30 to-blue-600/20 border-violet-400/30",
      "from-blue-600/30 to-cyan-600/20 border-blue-400/30",
      "from-indigo-600/30 to-purple-600/20 border-indigo-400/30",
      "from-fuchsia-600/25 to-violet-600/20 border-fuchsia-400/30",
      "from-sky-600/25 to-indigo-600/20 border-sky-400/30",
      "from-purple-600/30 to-pink-600/20 border-purple-400/30",
    ];
    return genreCounts.map((item, idx) => ({
      ...item,
      gradient: accents[idx % accents.length],
    }));
  }, [genreCounts]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/discover?q=${encodeURIComponent(q)}` : "/discover");
  };

  if (moviesLoading && movies.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 flex justify-center">
        <div className="glass-panel rounded-2xl px-6 py-4 text-xs font-mono text-violet-200">
          Loading dashboard from CineMatch API...
        </div>
      </div>
    );
  }

  const featuredSaved = featuredMovie ? isInWatchlist(featuredMovie.id) : false;
  const recStatusBadge = STATUS_LABELS[recommendationsState.status] || {
    label: "Live Engine",
    tone: "accent",
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-14">
      {/* 1. Personalized Greeting + Search Bar */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={recStatusBadge.tone}>
              <Sparkles size={12} />
              {recStatusBadge.label}
            </Badge>
            <span className="text-xs text-slate-400">
              {ratingItems.length} rated &middot; {watchlistItems.length} in watchlist
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            {getTimeGreeting()},{" "}
            <span className="accent-gradient-text">
              {(user?.name || "Explorer").split(" ")[0]}
            </span>
          </h1>
          <p className="text-sm text-slate-400 max-w-xl">
            {recommendationsState.message ||
              (topPreferredGenres.length > 0
                ? `Curated around your saved genres (${topPreferredGenres.join(", ")}) from SQLite.`
                : "Set your favorite genres in Preferences to personalize your discovery workspace.")}
          </p>
        </div>

        <div className="w-full lg:w-[420px] relative">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search
              size={17}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies, directors, or genres..."
              className="w-full rounded-2xl border border-white/12 bg-[#11121e] pl-11 pr-24 py-3.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition"
            />
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl accent-gradient px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 transition cursor-pointer"
            >
              Search
            </button>
          </form>

          {quickMatches.length > 0 && (
            <div className="absolute left-0 right-0 mt-2 z-30 glass-panel rounded-2xl p-2 shadow-2xl space-y-1">
              {quickMatches.map((movie) => (
                <Link
                  key={movie.id}
                  to={`/movies/${movie.slug}`}
                  onClick={() => setSearchQuery("")}
                  className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-white/[0.08] transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{movie.title}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {movie.year} &middot; {movie.genre} &middot; {movie.director}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-amber-300 shrink-0">
                    <Star size={12} className="fill-amber-400 text-amber-400" />
                    {Number(movie.rating).toFixed(1)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 2. Featured Movie Section */}
      {featuredMovie && (
        <section className="relative overflow-hidden rounded-3xl border border-white/12 bg-[#0e101c] shadow-2xl">
          {featuredMovie.backdropUrl ? (
            <>
              <img
                src={featuredMovie.backdropUrl}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b0c16] via-[#0b0c16]/80 to-[#0b0c16]/50" />
            </>
          ) : (
            <div
              className="pointer-events-none absolute inset-0 opacity-60"
              style={{
                background: `radial-gradient(circle at 75% 30%, ${featuredMovie.posterTheme.glow}45 0%, transparent 55%), radial-gradient(circle at 20% 80%, ${featuredMovie.posterTheme.accent}28 0%, transparent 50%)`,
              }}
            />
          )}

          <div className="relative p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent">
                  <Flame size={12} />
                  Featured Spotlight
                </Badge>
                <Badge tone="default">{featuredMovie.year}</Badge>
                <Badge tone="default">
                  <Clock size={11} />
                  {featuredMovie.runtime}
                </Badge>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 ml-1">
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                  {Number(featuredMovie.rating).toFixed(1)} / 10
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
                  {featuredMovie.title}
                </h2>
                {featuredMovie.tagline && (
                  <p className="text-sm italic text-violet-200/90">
                    &ldquo;{featuredMovie.tagline}&rdquo;
                  </p>
                )}
              </div>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                {featuredMovie.synopsis}
              </p>

              <div className="flex flex-wrap gap-2">
                {(featuredMovie.genres || []).map((genre) => (
                  <Link
                    key={genre}
                    to={`/discover?genre=${encodeURIComponent(genre)}`}
                    className="rounded-lg bg-white/[0.07] border border-white/12 px-3 py-1 text-xs font-medium text-slate-200 hover:border-violet-400/50 hover:text-white transition"
                  >
                    {genre}
                  </Link>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button to={`/movies/${featuredMovie.slug}`} size="lg">
                  View Details
                  <ArrowRight size={16} />
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={async () => {
                    try {
                      await toggleWatchlist(featuredMovie.id, featuredMovie.title);
                    } catch (err) {
                      showToast(extractApiError(err, "Watchlist update failed"), "warn");
                    }
                  }}
                >
                  {featuredSaved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                  {featuredSaved ? "In Watchlist" : "Add to Watchlist"}
                </Button>
                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    onClick={() =>
                      setFeaturedIndex(
                        (prev) => (prev - 1 + featuredList.length) % featuredList.length
                      )
                    }
                    aria-label="Previous featured movie"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.12] cursor-pointer"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFeaturedIndex((prev) => (prev + 1) % featuredList.length)
                    }
                    aria-label="Next featured movie"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.12] cursor-pointer"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 flex justify-center lg:justify-end">
              <Link
                to={`/movies/${featuredMovie.slug}`}
                className="w-[210px] sm:w-[240px] rounded-2xl overflow-hidden border border-white/15 cinema-glow transition-transform duration-500 hover:scale-[1.03]"
              >
                <MoviePoster movie={featuredMovie} size="lg" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 3. Recommended for You (Live Backend Linear Algebra Engine) */}
      <section className="space-y-5">
        <SectionHeader
          eyebrow="Computed Live by CineMatch Linear Algebra Engine"
          title="Recommended for You"
          subtitle="Ranked dynamically using User-Based CF, Movie Similarity, Preference Vectors, Matrix Factorization, and NumPy SVD. Expand any card to inspect its mathematical score breakdown."
          rightSlot={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={recommendationsLoading}
                onClick={refreshRecommendations}
              >
                <RefreshCw
                  size={13}
                  className={recommendationsLoading ? "animate-spin" : ""}
                />
                Recalculate
              </Button>
              <Button to="/preferences" variant="ghost" size="sm">
                Tune Preferences
              </Button>
            </div>
          }
        />

        {recommendationsLoading && recommendationsState.recommendations.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-white/10 bg-[#10111c] h-[430px] animate-pulse"
              />
            ))}
          </div>
        ) : recommendationsState.recommendations.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recommendationsState.recommendations.map((rec) => (
              <RecommendationCard key={rec.movie.id} recommendation={rec} />
            ))}
          </div>
        ) : (
          <div className="glass-panel rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm font-medium text-white">
              {recommendationsState.message || "No new recommendations available right now."}
            </p>
            <Button to="/discover" size="sm" variant="secondary">
              Browse Full Catalog
            </Button>
          </div>
        )}
      </section>

      {/* 4. Trending Movies */}
      <section className="space-y-5">
        <SectionHeader
          eyebrow="Most Explored"
          title="Trending Movies"
          subtitle="Featured high-interest films stored in the CineMatch database."
          actionLabel="View All Movies"
          actionTo="/discover"
        />
        <MovieRow movies={trendingMovies} layout="rail" />
      </section>

      {/* 5. Popular Genres */}
      {genreCards.length > 0 && (
        <section className="space-y-5">
          <SectionHeader
            eyebrow="Browse by Category"
            title="Popular Genres"
            subtitle="Live genre counts aggregated from the SQLite Movies table."
            actionLabel="Explore All Genres"
            actionTo="/discover"
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {genreCards.map((genre) => (
              <Link
                key={genre.name}
                to={`/discover?genre=${encodeURIComponent(genre.name)}`}
                className={`group rounded-2xl border bg-gradient-to-br p-5 flex flex-col justify-between min-h-[112px] transition-all duration-300 hover:-translate-y-1 hover:brightness-115 ${genre.gradient}`}
              >
                <span className="font-display text-base font-bold text-white">
                  {genre.name}
                </span>
                <div className="flex items-center justify-between text-xs text-slate-300/90">
                  <span className="font-mono">{genre.count} films</span>
                  <ArrowRight
                    size={14}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 6. Similar Movies */}
      {anchorMovie && (
        <section className="space-y-5">
          <SectionHeader
            eyebrow="Neighborhood Exploration"
            title={`Similar to ${anchorMovie.title}`}
            subtitle="Choose any catalog film to browse titles sharing overlapping genres."
            rightSlot={
              <select
                aria-label="Choose reference movie for similar films"
                value={anchorMovie.id}
                onChange={(e) => setAnchorMovieId(Number(e.target.value))}
                className="rounded-xl border border-white/12 bg-[#121322] px-3.5 py-2 text-xs font-medium text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
              >
                {movies.map((m) => (
                  <option key={m.id} value={m.id}>
                    Reference: {m.title}
                  </option>
                ))}
              </select>
            }
          />
          <MovieRow movies={similarMovies} layout="grid" />
        </section>
      )}

      {/* 7. Recently Rated Movies */}
      <section className="space-y-5">
        <SectionHeader
          eyebrow="Your Rating Matrix Inputs"
          title="Recently Rated Movies"
          subtitle="Persisted directly in the SQLite Ratings table. Rating any movie automatically updates your recommendations and math visualizations."
          actionLabel="Manage My Ratings"
          actionTo="/ratings"
        />

        {ratingItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
            {ratingItems.slice(0, 5).map((item) => (
              <MovieCard key={item.id} movie={item.movie} compact />
            ))}
          </div>
        ) : (
          <div className="glass-panel rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-300">
              You haven&apos;t rated any movies yet. Rate films to activate full collaborative filtering, Matrix Factorization, and SVD personalization.
            </p>
            <Button to="/discover" size="sm">
              Discover Movies to Rate
            </Button>
          </div>
        )}
      </section>

      <section className="glass-panel rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 border-violet-400/20">
        <div className="flex items-start gap-4">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl accent-gradient text-white shrink-0">
            <Sigma size={22} />
          </span>
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-white">
              Inspect Live Linear Algebra Computations
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Explore the live Rating Matrix Heatmap, User Similarity Matrix, Cosine
              Similarity chart, Matrix Factorization RMSE curve, Eigenvalue spectrum,
              and SVD 2D latent projection computed from SQLite.
            </p>
          </div>
        </div>
        <Button to="/math-analysis" variant="secondary" className="shrink-0">
          Open Math Dashboard
          <ArrowRight size={15} />
        </Button>
      </section>
    </div>
  );
}
