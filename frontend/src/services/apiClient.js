import axios from "axios";
import { env } from "../config/env";

export const TOKEN_STORAGE_KEY = "cinematch_access_token";

export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 45000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const statusCode = error?.response?.status;
    const reqUrl = error?.config?.url || "";
    const isAuthRoute = reqUrl.includes("/auth/login") || reqUrl.includes("/auth/register");
    if (statusCode === 401 && !isAuthRoute) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(new Event("cinematch:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export function extractApiError(error, fallback = "Something went wrong.") {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item?.msg || JSON.stringify(item)).join(" ");
  }
  return error?.message || fallback;
}

const TMDB_IMAGE_URL_RE = /^https?:\/\/image\.tmdb\.org\/t\/p\/(w185|w342|w500|w780|w1280)\/([A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp))$/i;

export function toProxiedTmdbImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const match = rawUrl.trim().match(TMDB_IMAGE_URL_RE);
  if (!match) return rawUrl;
  const [, size, filename] = match;
  return `${env.apiBaseUrl}/tmdb/image/${size}/${filename}`;
}

export function normalizeMovie(movie) {
  if (!movie) return null;
  const rawPoster = movie.poster_url ?? movie.posterUrl ?? null;
  const rawBackdrop = movie.backdrop_url ?? movie.backdropUrl ?? null;
  return {
    ...movie,
    tmdbId: movie.tmdb_id ?? movie.tmdbId ?? null,
    posterUrl: toProxiedTmdbImageUrl(rawPoster),
    backdropUrl: toProxiedTmdbImageUrl(rawBackdrop),
    releaseDate: movie.release_date ?? movie.releaseDate ?? null,
    trailerYoutubeKey: movie.trailer_youtube_key ?? movie.trailerYoutubeKey ?? null,
    trailerName: movie.trailer_name ?? movie.trailerName ?? null,
    trailerOfficial: movie.trailer_official ?? movie.trailerOfficial ?? null,
    tmdbSyncedAt: movie.tmdb_synced_at ?? movie.tmdbSyncedAt ?? null,
    posterTheme: movie.poster_theme ?? movie.posterTheme ?? {
      from: "#111326",
      via: "#1e1b4b",
      to: "#07070d",
      accent: "#8b5cf6",
      glow: "#3b82f6",
      motif: "beam",
    },
  };
}

export async function getHealthStatus() {
  const { data } = await apiClient.get("/health");
  return data;
}

export const authApi = {
  async register({ name, email, password, favoriteGenre }) {
    const { data } = await apiClient.post("/auth/register", {
      name,
      email,
      password,
      favorite_genre: favoriteGenre || null,
    });
    return data;
  },
  async login({ email, password }) {
    const { data } = await apiClient.post("/auth/login", { email, password });
    return data;
  },
};

export const usersApi = {
  async getMe() {
    const { data } = await apiClient.get("/users/me");
    return data;
  },
  async updateMe(payload) {
    const { data } = await apiClient.put("/users/me", payload);
    return data;
  },
};

export const moviesApi = {
  async list(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, val]) => val !== undefined && val !== null && val !== "" && val !== "All"
      )
    );
    const { data } = await apiClient.get("/movies", { params: cleanParams });
    return {
      items: (data.items || []).map(normalizeMovie),
      total: data.total ?? 0,
    };
  },
  async listGenres() {
    const { data } = await apiClient.get("/movies/genres");
    return data;
  },
  async getDetails(movieIdentifier) {
    const { data } = await apiClient.get(`/movies/${movieIdentifier}`);
    return {
      movie: normalizeMovie(data.movie),
      similarMovies: (data.similar_movies || []).map(normalizeMovie),
      videos: data.videos || [],
    };
  },
  async getSimilar(movieIdentifier, limit = 5) {
    const { data } = await apiClient.get(`/movies/${movieIdentifier}/similar`, {
      params: { limit },
    });
    return (data || []).map(normalizeMovie);
  },
};

export const ratingsApi = {
  async list() {
    const { data } = await apiClient.get("/ratings");
    return {
      ...data,
      items: (data.items || []).map((item) => ({
        ...item,
        movie: normalizeMovie(item.movie),
      })),
    };
  },
  async save({ movieId, score, note = "" }) {
    const { data } = await apiClient.post("/ratings", {
      movie_id: movieId,
      score,
      note,
    });
    return { ...data, movie: normalizeMovie(data.movie) };
  },
  async update(movieId, { score, note }) {
    const { data } = await apiClient.put(`/ratings/${movieId}`, { score, note });
    return { ...data, movie: normalizeMovie(data.movie) };
  },
  async remove(movieId) {
    await apiClient.delete(`/ratings/${movieId}`);
  },
};

export const preferencesApi = {
  async get() {
    const { data } = await apiClient.get("/preferences");
    return data;
  },
  async update(payload) {
    const { data } = await apiClient.put("/preferences", payload);
    return data;
  },
};

export const watchlistApi = {
  async list() {
    const { data } = await apiClient.get("/watchlist");
    return {
      total: data.total ?? 0,
      items: (data.items || []).map((item) => ({
        ...item,
        movie: normalizeMovie(item.movie),
      })),
    };
  },
  async add(movieId) {
    const { data } = await apiClient.post("/watchlist", { movie_id: movieId });
    return { ...data, movie: normalizeMovie(data.movie) };
  },
  async remove(movieId) {
    await apiClient.delete(`/watchlist/${movieId}`);
  },
};

export const watchedApi = {
  async list() {
    const { data } = await apiClient.get("/watched");
    return {
      total: data.total ?? 0,
      items: (data.items || []).map((item) => ({
        ...item,
        movie: normalizeMovie(item.movie),
      })),
    };
  },
  async mark(movieId) {
    const { data } = await apiClient.post("/watched", { movie_id: movieId });
    return { ...data, movie: normalizeMovie(data.movie) };
  },
  async unmark(movieId) {
    await apiClient.delete(`/watched/${movieId}`);
  },
};

export const recommendationsApi = {
  async get(params = {}) {
    const { data } = await apiClient.get("/recommendations", { params });
    return {
      ...data,
      recommendations: (data.recommendations || []).map((item) => ({
        ...item,
        movie: normalizeMovie(item.movie),
      })),
    };
  },
  async getHistory(limit = 10) {
    const { data } = await apiClient.get("/recommendations/history", {
      params: { limit },
    });
    return {
      total: data.total ?? 0,
      items: data.items || [],
    };
  },
};

export const mathApi = {
  async getAnalysis(params = {}) {
    const { data } = await apiClient.get("/math/analysis", { params });
    return data;
  },
  async runPreferenceVectorExperiment(payload) {
    const { data } = await apiClient.post("/math/experiments/preference-vectors", payload);
    return data.result;
  },
  async runRatingMatrixExperiment(payload) {
    const { data } = await apiClient.post("/math/experiments/rating-matrix", payload);
    return data.result;
  },
  async runCosineSimilarityExperiment(payload) {
    const { data } = await apiClient.post("/math/experiments/cosine-similarity", payload);
    return data.result;
  },
  async runMatrixFactorizationExperiment(payload) {
    const { data } = await apiClient.post("/math/experiments/matrix-factorization", payload);
    return data.result;
  },
  async runEigenvalueExperiment(payload) {
    const { data } = await apiClient.post("/math/experiments/eigenvalues", payload);
    return data.result;
  },
  async runSVDExperiment(payload) {
    const { data } = await apiClient.post("/math/experiments/svd", payload);
    return data.result;
  },
};

function normalizeCatalogueItem(item) {
  return {
    ...item,
    tmdbId: item.tmdb_id,
    localSlug: item.local_slug || null,
    posterUrl: toProxiedTmdbImageUrl(item.poster_url),
    backdropUrl: toProxiedTmdbImageUrl(item.backdrop_url),
    releaseDate: item.release_date || null,
    overview: item.overview || "Description currently unavailable.",
    genre: item.genre || "Drama",
    genres: item.genres || [],
  };
}

export const tmdbApi = {
  async getStatus() {
    const { data } = await apiClient.get("/tmdb/status");
    return data;
  },
  async getTrailer(movieIdentifier, refresh = false) {
    const { data } = await apiClient.get(`/tmdb/movies/${movieIdentifier}/trailer`, {
      params: refresh ? { refresh: true } : undefined,
    });
    return data;
  },
  async syncCatalog(force = false) {
    const { data } = await apiClient.post("/tmdb/sync", null, {
      params: force ? { force: true } : undefined,
    });
    return data;
  },
  async getCatalogueSections(itemsPerSection = 12) {
    const { data } = await apiClient.get("/tmdb/catalogue/sections", {
      params: { items_per_section: itemsPerSection },
    });
    return {
      configured: Boolean(data.configured),
      sections: (data.sections || []).map((sec) => ({
        ...sec,
        results: (sec.results || []).map(normalizeCatalogueItem),
      })),
    };
  },
  async getCatalogueSectionPage(section, page = 1) {
    const { data } = await apiClient.get(`/tmdb/catalogue/${section}`, {
      params: { page },
    });
    return {
      ...data,
      results: (data.results || []).map(normalizeCatalogueItem),
    };
  },
  async search(query, year, page = 1) {
    const { data } = await apiClient.get("/tmdb/search", {
      params: { query, page, ...(year ? { year } : {}) },
    });
    return {
      ...data,
      results: (data.results || []).map(normalizeCatalogueItem),
    };
  },
  async importMovie(tmdbId) {
    const { data } = await apiClient.post(`/tmdb/import/${tmdbId}`);
    return {
      created: Boolean(data.created),
      movie: normalizeMovie(data.movie),
    };
  },
  async importCatalog(targetCount = 200) {
    const { data } = await apiClient.post("/tmdb/import-catalog", null, {
      params: { target_count: targetCount },
    });
    return data;
  },
};
