import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEFAULT_GENRE_WEIGHTS } from "../constants/catalog";
import {
  TOKEN_STORAGE_KEY,
  authApi,
  extractApiError,
  moviesApi,
  preferencesApi,
  ratingsApi,
  recommendationsApi,
  usersApi,
  watchedApi,
  watchlistApi,
} from "../services/apiClient";

const EMPTY_PREFERENCES = {
  selected_genres: [],
  genre_weights: { ...DEFAULT_GENRE_WEIGHTS },
  preferred_decades: ["2000s", "2010s", "2020s"],
  moods: [],
  languages: ["English"],
};

const EMPTY_RECOMMENDATIONS = {
  status: "idle",
  message: "",
  user_rating_count: 0,
  weights_used: {},
  recommendations: [],
};

const CineMatchContext = createContext(null);

export function CineMatchProvider({ children }) {
  const [token, setToken] = useState(() => window.localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(
    Boolean(window.localStorage.getItem(TOKEN_STORAGE_KEY))
  );

  const [movies, setMovies] = useState([]);
  const [moviesTotal, setMoviesTotal] = useState(0);
  const [moviesLoading, setMoviesLoading] = useState(true);
  const [moviesError, setMoviesError] = useState(null);

  const [watchlistItems, setWatchlistItems] = useState([]);
  const [watchedItems, setWatchedItems] = useState([]);
  const [ratingItems, setRatingItems] = useState([]);
  const [ratingSummary, setRatingSummary] = useState({
    total_rated: 0,
    average_score: null,
    five_star_count: 0,
  });
  const [preferences, setPreferences] = useState(EMPTY_PREFERENCES);

  const [recommendationsState, setRecommendationsState] = useState(EMPTY_RECOMMENDATIONS);
  const [recommendationHistory, setRecommendationHistory] = useState([]);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [mathRevision, setMathRevision] = useState(0);

  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, tone = "info") => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const clearSession = useCallback(() => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setWatchlistItems([]);
    setWatchedItems([]);
    setRatingItems([]);
    setRatingSummary({ total_rated: 0, average_score: null, five_star_count: 0 });
    setPreferences(EMPTY_PREFERENCES);
    setRecommendationsState(EMPTY_RECOMMENDATIONS);
    setRecommendationHistory([]);
  }, []);

  const refreshMovies = useCallback(async () => {
    setMoviesLoading(true);
    setMoviesError(null);
    try {
      const data = await moviesApi.list({ limit: 100 });
      setMovies(data.items);
      setMoviesTotal(data.total ?? data.items.length);
    } catch (err) {
      setMoviesError(extractApiError(err, "Unable to load movie catalog from FastAPI."));
    } finally {
      setMoviesLoading(false);
    }
  }, []);

  const refreshRecommendationHistory = useCallback(async () => {
    try {
      const hist = await recommendationsApi.getHistory(12);
      setRecommendationHistory(hist.items || []);
    } catch {
      // Keep existing history if backend temporarily unreachable
    }
  }, []);

  const refreshRecommendations = useCallback(async () => {
    setRecommendationsLoading(true);
    try {
      const data = await recommendationsApi.get({ top_n: 8 });
      setRecommendationsState(data);
      await refreshRecommendationHistory();
    } catch {
      // Leave previous state intact if backend temporarily unreachable
    } finally {
      setRecommendationsLoading(false);
    }
  }, [refreshRecommendationHistory]);

  const hydrateUserData = useCallback(async () => {
    const [profile, wl, wt, rt, pref, recs] = await Promise.all([
      usersApi.getMe(),
      watchlistApi.list(),
      watchedApi.list().catch(() => ({ items: [], total: 0 })),
      ratingsApi.list(),
      preferencesApi.get(),
      recommendationsApi.get({ top_n: 8 }),
    ]);
    setUser(profile);
    setWatchlistItems(wl.items);
    setWatchedItems(wt.items);
    setRatingItems(rt.items);
    setRatingSummary({
      total_rated: rt.total_rated,
      average_score: rt.average_score,
      five_star_count: rt.five_star_count,
    });
    setPreferences({
      ...EMPTY_PREFERENCES,
      ...pref,
      genre_weights: {
        ...DEFAULT_GENRE_WEIGHTS,
        ...(pref?.genre_weights || {}),
      },
    });
    setRecommendationsState(recs);
    refreshRecommendationHistory();
    setMathRevision((prev) => prev + 1);
  }, [refreshRecommendationHistory]);

  useEffect(() => {
    refreshMovies();
  }, [refreshMovies]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
      showToast("Your session expired. Please sign in again.", "warn");
    };
    window.addEventListener("cinematch:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("cinematch:unauthorized", handleUnauthorized);
  }, [clearSession, showToast]);

  useEffect(() => {
    let active = true;
    if (!token) {
      setAuthLoading(false);
      return undefined;
    }

    setAuthLoading(true);
    hydrateUserData()
      .catch(() => {
        if (active) clearSession();
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, hydrateUserData, clearSession]);

  const login = useCallback(
    async ({ email, password }) => {
      const result = await authApi.login({ email, password });
      window.localStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
      setToken(result.access_token);
      setUser(result.user);
      await hydrateUserData();
      showToast(`Welcome back, ${result.user.name}`);
      return result.user;
    },
    [hydrateUserData, showToast]
  );

  const register = useCallback(
    async ({ name, email, password, favoriteGenre }) => {
      const result = await authApi.register({ name, email, password, favoriteGenre });
      window.localStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
      setToken(result.access_token);
      setUser(result.user);
      await hydrateUserData();
      showToast(`Account created for ${result.user.name}`);
      return result.user;
    },
    [hydrateUserData, showToast]
  );

  const logout = useCallback(() => {
    clearSession();
    showToast("Signed out of CineMatch");
  }, [clearSession, showToast]);

  const updateProfile = useCallback(
    async (updates) => {
      const updated = await usersApi.updateMe(updates);
      setUser(updated);
      showToast("Profile changes saved to database");
      return updated;
    },
    [showToast]
  );

  const isInWatchlist = useCallback(
    (movieId) => watchlistItems.some((item) => item.movie_id === movieId),
    [watchlistItems]
  );

  const toggleWatchlist = useCallback(
    async (movieId, movieTitle) => {
      if (!user) {
        showToast("Please sign in to save movies to your watchlist", "warn");
        return false;
      }
      const exists = watchlistItems.some((item) => item.movie_id === movieId);
      if (exists) {
        await watchlistApi.remove(movieId);
        setWatchlistItems((prev) => prev.filter((item) => item.movie_id !== movieId));
        setUser((prev) =>
          prev ? { ...prev, watchlist_count: Math.max(0, prev.watchlist_count - 1) } : prev
        );
        showToast(`Removed ${movieTitle || "movie"} from Watchlist`);
        return false;
      }
      const added = await watchlistApi.add(movieId);
      setWatchlistItems((prev) => [added, ...prev]);
      setUser((prev) =>
        prev ? { ...prev, watchlist_count: prev.watchlist_count + 1 } : prev
      );
      showToast(`Added ${movieTitle || "movie"} to Watchlist`);
      refreshRecommendations();
      return true;
    },
    [user, watchlistItems, showToast, refreshRecommendations]
  );

  const isWatched = useCallback(
    (movieId) => watchedItems.some((item) => item.movie_id === movieId),
    [watchedItems]
  );

  const toggleWatched = useCallback(
    async (movieId, movieTitle) => {
      if (!user) {
        showToast("Please sign in to track watched movies", "warn");
        return false;
      }
      const exists = watchedItems.some((item) => item.movie_id === movieId);
      if (exists) {
        await watchedApi.unmark(movieId);
        setWatchedItems((prev) => prev.filter((item) => item.movie_id !== movieId));
        showToast(`Removed ${movieTitle || "movie"} from Watched history`);
        await refreshRecommendations();
        setMathRevision((prev) => prev + 1);
        return false;
      }
      const added = await watchedApi.mark(movieId);
      setWatchedItems((prev) => [added, ...prev]);
      showToast(`Marked ${movieTitle || "movie"} as Watched — recommendations updated`);
      await refreshRecommendations();
      setMathRevision((prev) => prev + 1);
      return true;
    },
    [user, watchedItems, showToast, refreshRecommendations]
  );

  const userRatingsMap = useMemo(() => {
    return ratingItems.reduce((acc, item) => {
      acc[item.movie_id] = item;
      return acc;
    }, {});
  }, [ratingItems]);

  const refreshRatingsAndMath = useCallback(async () => {
    const [rt, wt] = await Promise.all([
      ratingsApi.list(),
      watchedApi.list().catch(() => ({ items: [] })),
    ]);
    setRatingItems(rt.items);
    setWatchedItems(wt.items || []);
    setRatingSummary({
      total_rated: rt.total_rated,
      average_score: rt.average_score,
      five_star_count: rt.five_star_count,
    });
    setUser((prev) => (prev ? { ...prev, ratings_count: rt.total_rated } : prev));
    // Immediately recalculate recommendations & bump revision for Math Lab
    await refreshRecommendations();
    setMathRevision((prev) => prev + 1);
  }, [refreshRecommendations]);

  const setMovieRating = useCallback(
    async (movieId, score, note = "", movieTitle) => {
      if (!user) {
        showToast("Please sign in to rate movies", "warn");
        return null;
      }
      const existing = ratingItems.find((item) => item.movie_id === movieId);
      const saved = existing
        ? await ratingsApi.update(movieId, { score, note })
        : await ratingsApi.save({ movieId, score, note });
      await refreshRatingsAndMath();
      showToast(
        `Saved ${score}/5 rating${movieTitle ? ` for ${movieTitle}` : ""} — recommendations recalculated`
      );
      return saved;
    },
    [user, ratingItems, refreshRatingsAndMath, showToast]
  );

  const removeMovieRating = useCallback(
    async (movieId, movieTitle) => {
      if (!user) return;
      await ratingsApi.remove(movieId);
      await refreshRatingsAndMath();
      showToast(
        `Removed rating${movieTitle ? ` for ${movieTitle}` : ""} — recommendations updated`
      );
    },
    [user, refreshRatingsAndMath, showToast]
  );

  const updatePreferences = useCallback(
    async (nextPrefs) => {
      if (!user) {
        showToast("Please sign in to save preferences", "warn");
        return null;
      }
      const saved = await preferencesApi.update(nextPrefs);
      setPreferences({
        ...EMPTY_PREFERENCES,
        ...saved,
        genre_weights: {
          ...DEFAULT_GENRE_WEIGHTS,
          ...(saved?.genre_weights || {}),
        },
      });
      await refreshRecommendations();
      setMathRevision((prev) => prev + 1);
      showToast("Preferences saved — recommendations recalculated");
      return saved;
    },
    [user, refreshRecommendations, showToast]
  );

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      authLoading,
      movies,
      moviesTotal,
      moviesLoading,
      moviesError,
      refreshMovies,
      watchlistItems,
      watchedItems,
      ratingItems,
      ratingSummary,
      userRatings: userRatingsMap,
      preferences,
      recommendationsState,
      recommendationHistory,
      recommendationsLoading,
      refreshRecommendations,
      refreshRecommendationHistory,
      mathRevision,
      toast,
      showToast,
      login,
      register,
      logout,
      updateProfile,
      toggleWatchlist,
      isInWatchlist,
      toggleWatched,
      isWatched,
      setMovieRating,
      removeMovieRating,
      updatePreferences,
    }),
    [
      user,
      authLoading,
      movies,
      moviesTotal,
      moviesLoading,
      moviesError,
      refreshMovies,
      watchlistItems,
      watchedItems,
      ratingItems,
      ratingSummary,
      userRatingsMap,
      preferences,
      recommendationsState,
      recommendationHistory,
      recommendationsLoading,
      refreshRecommendations,
      refreshRecommendationHistory,
      mathRevision,
      toast,
      showToast,
      login,
      register,
      logout,
      updateProfile,
      toggleWatchlist,
      isInWatchlist,
      toggleWatched,
      isWatched,
      setMovieRating,
      removeMovieRating,
      updatePreferences,
    ]
  );

  return <CineMatchContext.Provider value={value}>{children}</CineMatchContext.Provider>;
}

export function useCineMatch() {
  const ctx = useContext(CineMatchContext);
  if (!ctx) {
    throw new Error("useCineMatch must be used within a CineMatchProvider");
  }
  return ctx;
}
