import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Database,
  Flame,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import CatalogueCard from "../components/movies/CatalogueCard";
import MovieCard from "../components/movies/MovieCard";
import TrailerModal from "../components/movies/TrailerModal";
import { DECADES, GENRES } from "../constants/catalog";
import { extractApiError, moviesApi, tmdbApi } from "../services/apiClient";

const FEATURED_TABS = [
  { key: "all", label: "All 12 Sections" },
  { key: "trending", label: "Trending" },
  { key: "popular", label: "Popular" },
  { key: "top_rated", label: "Top Rated" },
  { key: "now_playing", label: "Now Playing" },
  { key: "upcoming", label: "Upcoming" },
];

const GENRE_TABS = [
  { key: "action", label: "Action" },
  { key: "comedy", label: "Comedy" },
  { key: "thriller", label: "Thriller" },
  { key: "sci_fi", label: "Science Fiction" },
  { key: "romance", label: "Romance" },
  { key: "animation", label: "Animation" },
  { key: "horror", label: "Horror" },
];

const ALL_SECTION_KEYS = new Set([
  ...FEATURED_TABS.filter((t) => t.key !== "all").map((t) => t.key),
  ...GENRE_TABS.map((t) => t.key),
]);

const GENRE_PARAM_TO_SECTION = {
  action: "action",
  comedy: "comedy",
  thriller: "thriller",
  "sci-fi": "sci_fi",
  "science fiction": "sci_fi",
  romance: "romance",
  animation: "animation",
  horror: "horror",
};

const LOCAL_PAGE_SIZE = 24;

function dedupeByTmdbId(existing, incoming) {
  const seen = new Set(existing.map((m) => m.tmdbId || m.tmdb_id));
  const merged = [...existing];
  for (const item of incoming) {
    const id = item.tmdbId || item.tmdb_id;
    if (!seen.has(id)) {
      seen.add(id);
      merged.push(item);
    }
  }
  return merged;
}

function CatalogueRowShelf({ section, onExploreSection, onWatchTrailer }) {
  const scrollRef = useRef(null);

  const scrollRow = (dir) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 680, behavior: "smooth" });
  };

  if (!section.results || section.results.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-blue-300">
              {section.kind === "genre" ? "Genre Discovery" : "TMDB Catalogue"}
            </span>
            {section.total_results > 0 && (
              <span className="text-[10px] font-mono text-slate-500">
                &middot; {section.total_results.toLocaleString()} titles
              </span>
            )}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            {section.title}
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">{section.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => scrollRow(-1)}
            aria-label={`Scroll ${section.title} left`}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.1] hover:text-white transition cursor-pointer"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            onClick={() => scrollRow(1)}
            aria-label={`Scroll ${section.title} right`}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.1] hover:text-white transition cursor-pointer"
          >
            <ChevronRight size={15} />
          </button>
          <button
            type="button"
            onClick={() => onExploreSection(section.section)}
            className="inline-flex items-center gap-1 rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/20 transition cursor-pointer"
          >
            <span>Browse All</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory scrollbar-thin"
      >
        {section.results.map((item) => (
          <CatalogueCard
            key={`${section.section}-${item.tmdbId}`}
            item={item}
            compact
            onWatchTrailer={onWatchTrailer}
          />
        ))}
      </div>
    </section>
  );
}

export default function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const resolveInitialTab = () => {
    const secParam = (searchParams.get("section") || "").toLowerCase();
    if (secParam === "local" || ALL_SECTION_KEYS.has(secParam)) return secParam;
    const genreParam = (searchParams.get("genre") || "").toLowerCase();
    if (genreParam && GENRE_PARAM_TO_SECTION[genreParam]) {
      return GENRE_PARAM_TO_SECTION[genreParam];
    }
    if (genreParam) return "local";
    return "all";
  };

  const [activeTab, setActiveTab] = useState(resolveInitialTab);
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [releaseYear, setReleaseYear] = useState(searchParams.get("year") || "");

  // 12-Section Overview state
  const [sections, setSections] = useState([]);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [sectionsError, setSectionsError] = useState("");
  const [tmdbConfigured, setTmdbConfigured] = useState(true);

  // Single Section / Search Infinite-Scroll state
  const [gridTitle, setGridTitle] = useState("");
  const [gridSubtitle, setGridSubtitle] = useState("");
  const [gridItems, setGridItems] = useState([]);
  const [gridPage, setGridPage] = useState(1);
  const [gridTotalPages, setGridTotalPages] = useState(1);
  const [gridTotalResults, setGridTotalResults] = useState(0);
  const [gridHasMore, setGridHasMore] = useState(false);
  const [gridLoading, setGridLoading] = useState(false);
  const [gridLoadingMore, setGridLoadingMore] = useState(false);
  const [gridError, setGridError] = useState("");

  // Local Rated Catalog state (when user selects "Rated Library" tab)
  const [localGenre, setLocalGenre] = useState(searchParams.get("genre") || "All");
  const [localDecade, setLocalDecade] = useState("All");
  const [localMinRating, setLocalMinRating] = useState(0);
  const [localSortBy, setLocalSortBy] = useState("rating_desc");
  const [localMovies, setLocalMovies] = useState([]);
  const [localTotal, setLocalTotal] = useState(0);
  const [localLoading, setLocalLoading] = useState(false);
  const [localLoadingMore, setLocalLoadingMore] = useState(false);
  const [localError, setLocalError] = useState("");
  const [trailerMovie, setTrailerMovie] = useState(null);

  const sentinelRef = useRef(null);
  const isSearchMode = query.trim().length >= 2 && activeTab !== "local";
  const isSingleSectionMode = !isSearchMode && ALL_SECTION_KEYS.has(activeTab);

  // Sync URL query param changes (e.g., clicking a genre card from Dashboard)
  useEffect(() => {
    const qParam = searchParams.get("q");
    const secParam = (searchParams.get("section") || "").toLowerCase();
    const genreParam = searchParams.get("genre") || "";
    const yearParam = searchParams.get("year") || "";

    if (qParam !== null) setQuery(qParam);
    if (yearParam) setReleaseYear(yearParam);

    if (secParam === "local" || ALL_SECTION_KEYS.has(secParam)) {
      setActiveTab(secParam);
    } else if (genreParam) {
      const mapped = GENRE_PARAM_TO_SECTION[genreParam.toLowerCase()];
      if (mapped) {
        setActiveTab(mapped);
      } else {
        setActiveTab("local");
        setLocalGenre(genreParam);
      }
    }
  }, [searchParams]);

  // 1. Load All 12 Sections Overview
  const fetchAllSections = useCallback(async () => {
    setSectionsLoading(true);
    setSectionsError("");
    try {
      const res = await tmdbApi.getCatalogueSections(12);
      setTmdbConfigured(res.configured);
      setSections(res.sections || []);
      if (!res.configured) {
        setSectionsError("TMDB API credentials are not configured on the backend server.");
      }
    } catch (err) {
      setSectionsError(extractApiError(err, "Unable to load TMDB discovery catalogue right now."));
    } finally {
      setSectionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "all" && !isSearchMode && sections.length === 0) {
      fetchAllSections();
    }
  }, [activeTab, isSearchMode, sections.length, fetchAllSections]);

  // 2. Load Single Section (Page 1) OR Live Paginated TMDB Search (Page 1)
  const loadGridPage = useCallback(
    async (pageNum, append = false) => {
      if (append) setGridLoadingMore(true);
      else {
        setGridLoading(true);
        setGridError("");
      }

      try {
        const parsedYear =
          releaseYear.trim().length === 4 && /^\d{4}$/.test(releaseYear.trim())
            ? Number(releaseYear.trim())
            : undefined;

        let res;
        if (isSearchMode) {
          res = await tmdbApi.search(query.trim(), parsedYear, pageNum);
          setGridTitle(`Search Results for "${query.trim()}"`);
          setGridSubtitle(
            parsedYear
              ? `Live TMDB movie search filtered to release year ${parsedYear}.`
              : "Live TMDB global movie search across thousands of titles."
          );
        } else {
          res = await tmdbApi.getCatalogueSectionPage(activeTab, pageNum);
          setGridTitle(res.title);
          setGridSubtitle(res.subtitle);
        }

        setTmdbConfigured(res.configured);
        setGridPage(res.page || pageNum);
        setGridTotalPages(res.total_pages || 1);
        setGridTotalResults(res.total_results || 0);
        setGridHasMore(Boolean(res.has_more));
        setGridItems((prev) =>
          append ? dedupeByTmdbId(prev, res.results || []) : dedupeByTmdbId([], res.results || [])
        );

        if (!res.configured) {
          setGridError("TMDB API credentials are not configured on the backend server.");
        }
      } catch (err) {
        setGridError(
          extractApiError(err, "Failed to load movies from backend TMDB proxy. Please try again.")
        );
      } finally {
        if (append) setGridLoadingMore(false);
        else setGridLoading(false);
      }
    },
    [activeTab, isSearchMode, query, releaseYear]
  );

  useEffect(() => {
    if (!isSearchMode && !isSingleSectionMode) return undefined;
    const delay = isSearchMode ? 320 : 0;
    const timer = window.setTimeout(() => {
      loadGridPage(1, false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isSearchMode, isSingleSectionMode, loadGridPage]);

  // Infinite Scrolling via IntersectionObserver for both Search and Single Section grids
  useEffect(() => {
    if ((!isSearchMode && !isSingleSectionMode) || !gridHasMore || gridLoading || gridLoadingMore) {
      return undefined;
    }
    const target = sentinelRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadGridPage(gridPage + 1, true);
        }
      },
      { rootMargin: "420px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [
    isSearchMode,
    isSingleSectionMode,
    gridHasMore,
    gridLoading,
    gridLoadingMore,
    gridPage,
    loadGridPage,
  ]);

  // 3. Load Local Database Rated Catalog (when activeTab === "local")
  const buildLocalParams = useCallback(
    (offset = 0) => {
      const parsedYear =
        releaseYear.trim().length === 4 && /^\d{4}$/.test(releaseYear.trim())
          ? Number(releaseYear.trim())
          : undefined;
      return {
        search: query.trim() || undefined,
        genre: localGenre !== "All" ? localGenre : undefined,
        year: parsedYear,
        decade: !parsedYear && localDecade !== "All" ? localDecade : undefined,
        min_rating: localMinRating > 0 ? localMinRating : undefined,
        sort_by: localSortBy,
        limit: LOCAL_PAGE_SIZE,
        offset,
      };
    },
    [query, localGenre, releaseYear, localDecade, localMinRating, localSortBy]
  );

  useEffect(() => {
    if (activeTab !== "local") return undefined;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLocalLoading(true);
      setLocalError("");
      try {
        const res = await moviesApi.list(buildLocalParams(0));
        if (active) {
          setLocalMovies(res.items);
          setLocalTotal(res.total);
        }
      } catch (err) {
        if (active) setLocalError(extractApiError(err, "Failed to query local movie catalog."));
      } finally {
        if (active) setLocalLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [activeTab, buildLocalParams]);

  const handleLoadMoreLocal = async () => {
    if (localLoadingMore || localMovies.length >= localTotal) return;
    setLocalLoadingMore(true);
    try {
      const res = await moviesApi.list(buildLocalParams(localMovies.length));
      setLocalMovies((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...res.items.filter((m) => !seen.has(m.id))];
      });
      setLocalTotal(res.total);
    } catch (err) {
      setLocalError(extractApiError(err, "Could not load additional films."));
    } finally {
      setLocalLoadingMore(false);
    }
  };

  const selectTab = (tabKey) => {
    setActiveTab(tabKey);
    const next = new URLSearchParams();
    if (tabKey !== "all") next.set("section", tabKey);
    if (query.trim()) next.set("q", query.trim());
    if (releaseYear.trim()) next.set("year", releaseYear.trim());
    setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetAll = () => {
    setQuery("");
    setReleaseYear("");
    setActiveTab("all");
    setLocalGenre("All");
    setLocalDecade("All");
    setLocalMinRating(0);
    setLocalSortBy("rating_desc");
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="blue">
              <Compass size={12} />
              TMDB Discovery Catalogue
            </Badge>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1 text-[11px] font-medium text-violet-200 hover:bg-violet-500/20 transition"
            >
              <Sparkles size={11} />
              <span>Looking for Personalized Recommendations? Go to Dashboard</span>
            </Link>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Explore Movie Catalogue
          </h1>
          <p className="text-sm text-slate-400 max-w-3xl">
            Continuously browse 12 live TMDB discovery sections—Trending, Popular, Top Rated, Now Playing, Upcoming, and 7 major genres—or search any title worldwide via the CineMatch backend.
          </p>
        </div>

        {(isSearchMode || isSingleSectionMode) && !gridLoading && (
          <p className="text-xs font-mono text-slate-400 shrink-0">
            Loaded <span className="text-white font-semibold">{gridItems.length}</span>
            {gridTotalResults > 0 && (
              <>
                {" "}
                of <span className="text-white font-semibold">{gridTotalResults.toLocaleString()}</span>{" "}
                films &middot; Page {gridPage}/{gridTotalPages}
              </>
            )}
          </p>
        )}
      </div>

      {/* Search & Section/Genre Filter Panel */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Movie Search */}
          <div className="md:col-span-7 relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any movie title across TMDB (e.g., Interstellar, Avatar, Dune, Spider-Man)..."
              className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
            />
          </div>

          {/* Optional Year Filter */}
          <div className="md:col-span-3 relative">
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
              placeholder="Release year (optional)"
              className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
            />
          </div>

          {/* Rated DB Switch + Reset */}
          <div className="md:col-span-2 flex gap-2">
            <button
              type="button"
              onClick={() => selectTab(activeTab === "local" ? "all" : "local")}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === "local"
                  ? "accent-gradient border-violet-300/40 text-white"
                  : "bg-white/[0.04] border-white/12 text-slate-300 hover:bg-white/[0.09] hover:text-white"
              }`}
              title="Toggle between Global TMDB Discovery and Local Rated Library"
            >
              <Database size={13} />
              <span className="truncate">Rated DB</span>
            </button>
            {(query || releaseYear || activeTab !== "all") && (
              <button
                type="button"
                onClick={resetAll}
                title="Reset filters"
                className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-slate-300 hover:text-white hover:border-violet-400/50 cursor-pointer shrink-0"
              >
                <RotateCcw size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Discovery Sections Row (1–5) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-slate-400 mr-1">
              <Flame size={11} className="text-violet-300" />
              Discovery:
            </span>
            {FEATURED_TABS.map((tab) => {
              const active = !isSearchMode && activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    if (query.trim()) setQuery("");
                    selectTab(tab.key);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium border transition-all cursor-pointer ${
                    active
                      ? "accent-gradient border-violet-300/40 text-white shadow-md shadow-violet-950/60"
                      : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09] hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Genre Discovery Row (6–12) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mr-1">
              Genres:
            </span>
            {GENRE_TABS.map((tab) => {
              const active = !isSearchMode && activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    if (query.trim()) setQuery("");
                    selectTab(tab.key);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium border transition-all cursor-pointer ${
                    active
                      ? "bg-blue-600/85 border-blue-300/50 text-white shadow-md shadow-blue-950/60"
                      : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09] hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* MODE 1: ALL 12 DISCOVERY SECTIONS SHOWCASE */}
      {activeTab === "all" && !isSearchMode && (
        <div className="space-y-12">
          {sectionsError && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 text-xs text-rose-200">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-sm text-white">Could not load TMDB catalogue</p>
                  <p className="mt-0.5">{sectionsError}</p>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button size="sm" variant="secondary" onClick={fetchAllSections}>
                  <RefreshCw size={13} />
                  Retry
                </Button>
                <Button size="sm" onClick={() => selectTab("local")}>
                  Open Rated DB
                </Button>
              </div>
            </div>
          )}

          {sectionsLoading ? (
            <div className="space-y-10">
              {Array.from({ length: 4 }).map((_, rowIdx) => (
                <div key={rowIdx} className="space-y-3">
                  <div className="h-6 w-52 rounded-lg bg-white/[0.07] animate-pulse" />
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {Array.from({ length: 5 }).map((__, colIdx) => (
                      <div
                        key={colIdx}
                        className="rounded-2xl border border-white/[0.06] bg-[#10111c] h-[360px] animate-pulse"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            sections.map((sec) => (
              <CatalogueRowShelf
                key={sec.section}
                section={sec}
                onExploreSection={(key) => selectTab(key)}
                onWatchTrailer={(item) => setTrailerMovie(item)}
              />
            ))
          )}
        </div>
      )}

      {/* MODE 2: INFINITE-SCROLL SINGLE SECTION OR LIVE TMDB SEARCH */}
      {(isSingleSectionMode || isSearchMode) && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">
                {gridTitle || "Discover Movies"}
              </h2>
              <p className="text-xs text-slate-400">{gridSubtitle}</p>
            </div>
            {!isSearchMode && (
              <Button size="sm" variant="secondary" onClick={() => selectTab("all")}>
                Back to All 12 Sections
              </Button>
            )}
          </div>

          {gridError && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{gridError}</span>
              </div>
              <Button size="sm" variant="secondary" onClick={() => loadGridPage(gridPage, gridItems.length > 0)}>
                <RefreshCw size={13} />
                Retry
              </Button>
            </div>
          )}

          {gridLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-white/[0.06] bg-[#10111c] h-[380px] animate-pulse"
                />
              ))}
            </div>
          ) : gridItems.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                {gridItems.map((item) => (
                  <CatalogueCard
                    key={`grid-${item.tmdbId}`}
                    item={item}
                    onWatchTrailer={(selected) => setTrailerMovie(selected)}
                  />
                ))}
              </div>

              {/* Infinite scroll sentinel + explicit Load More fallback button */}
              <div ref={sentinelRef} className="pt-4 flex flex-col items-center gap-3">
                {gridHasMore ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={gridLoadingMore}
                    onClick={() => loadGridPage(gridPage + 1, true)}
                  >
                    {gridLoadingMore ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        Loading page {gridPage + 1}...
                      </>
                    ) : (
                      <>
                        <ChevronDown size={16} />
                        Load More Movies (Page {gridPage + 1} of {gridTotalPages})
                      </>
                    )}
                  </Button>
                ) : (
                  <p className="text-xs font-mono text-slate-500">
                    End of catalogue results ({gridItems.length} movies loaded).
                  </p>
                )}
              </div>
            </>
          ) : (
            !gridError && (
              <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
                <h3 className="font-display text-xl font-bold text-white">No movies found</h3>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  {tmdbConfigured
                    ? "Try a different movie title or clear your release year filter."
                    : "TMDB API is not configured on the backend; switch to Rated DB to browse local movies."}
                </p>
                <Button variant="secondary" onClick={resetAll}>
                  <RotateCcw size={14} />
                  Reset Search
                </Button>
              </div>
            )
          )}
        </div>
      )}

      {/* MODE 3: LOCAL RATED DATABASE CATALOG (Full Multi-Filter View) */}
      {activeTab === "local" && (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  CineMatch Rated Database Library ({localTotal} titles)
                </h2>
                <p className="text-xs text-slate-400">
                  Movies stored in your relational database and directly indexed by the Linear Algebra recommendation matrix.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Filter by decade"
                  value={localDecade}
                  onChange={(e) => setLocalDecade(e.target.value)}
                  className="rounded-xl border border-white/12 bg-[#121322] px-3 py-1.5 text-xs text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
                >
                  <option value="All">All Decades</option>
                  {DECADES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Minimum rating"
                  value={localMinRating}
                  onChange={(e) => setLocalMinRating(Number(e.target.value))}
                  className="rounded-xl border border-white/12 bg-[#121322] px-3 py-1.5 text-xs text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
                >
                  <option value={0}>Any Rating</option>
                  <option value={7.5}>7.5+ Rated</option>
                  <option value={8.0}>8.0+ Rated</option>
                  <option value={8.5}>8.5+ Acclaimed</option>
                </select>
                <select
                  aria-label="Sort local movies"
                  value={localSortBy}
                  onChange={(e) => setLocalSortBy(e.target.value)}
                  className="rounded-xl border border-white/12 bg-[#121322] px-3 py-1.5 text-xs text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
                >
                  <option value="rating_desc">Top Rated</option>
                  <option value="year_desc">Newest</option>
                  <option value="year_asc">Classic</option>
                  <option value="title_asc">Title A–Z</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {["All", ...GENRES].map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setLocalGenre(genre)}
                  className={`rounded-xl px-3 py-1 text-xs font-medium border transition cursor-pointer ${
                    localGenre === genre
                      ? "accent-gradient border-violet-300/40 text-white"
                      : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09]"
                  }`}
                >
                  {genre}
                </button>
              ))}
            </div>
          </div>

          {localError && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
              {localError}
            </div>
          )}

          {localLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-white/[0.06] bg-[#10111c] h-[360px] animate-pulse"
                />
              ))}
            </div>
          ) : localMovies.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                {localMovies.map((movie) => (
                  <MovieCard key={movie.id} movie={movie} />
                ))}
              </div>
              {localMovies.length < localTotal && (
                <div className="flex justify-center pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={localLoadingMore}
                    onClick={handleLoadMoreLocal}
                  >
                    {localLoadingMore ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        Loading more...
                      </>
                    ) : (
                      <>
                        <ChevronDown size={16} />
                        Load More Movies ({localTotal - localMovies.length} remaining)
                      </>
                    )}
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="glass-panel rounded-3xl p-12 text-center space-y-3">
              <h3 className="font-display text-lg font-bold text-white">No local movies matched</h3>
              <Button variant="secondary" onClick={resetAll}>
                Reset Filters
              </Button>
            </div>
          )}
        </div>
      )}

      <TrailerModal
        movie={trailerMovie}
        open={Boolean(trailerMovie)}
        onClose={() => setTrailerMovie(null)}
      />
    </div>
  );
}
