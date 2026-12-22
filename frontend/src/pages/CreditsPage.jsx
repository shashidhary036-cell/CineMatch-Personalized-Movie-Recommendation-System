import { useEffect, useState } from "react";
import { CheckCircle2, Cpu, Database, Film, RefreshCw, ShieldCheck, Sigma } from "lucide-react";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import TmdbAttribution from "../components/ui/TmdbAttribution";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError, tmdbApi } from "../services/apiClient";

export default function CreditsPage() {
  const { isAuthenticated, refreshMovies, showToast } = useCineMatch();
  const [status, setStatus] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const loadStatus = async () => {
    try {
      const res = await tmdbApi.getStatus();
      setStatus(res);
    } catch {
      setStatus(null);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await tmdbApi.syncCatalog(true);
      await loadStatus();
      await refreshMovies();
      showToast(
        res.configured
          ? `Synced ${res.synced_count} movies with TMDB`
          : "Add TMDB_API_KEY in backend/.env to sync live TMDB posters and trailers"
      );
    } catch (err) {
      showToast(extractApiError(err, "TMDB sync failed"), "warn");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <section className="space-y-2.5">
        <Badge tone="accent">
          <Film size={12} />
          Credits &amp; Attribution
        </Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          About CineMatch
        </h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
          CineMatch is a BTech Linear Algebra Personalized Movie Recommendation System
          combining real mathematical algorithms with TMDB movie metadata and embedded
          YouTube trailers.
        </p>
      </section>

      {/* Required TMDB Attribution & Live Integration Status */}
      <section className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 border-[#01b4e4]/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-white">
              The Movie Database (TMDB) Attribution
            </h2>
            <p className="text-xs text-slate-400">
              Official metadata, posters, backdrops, credits, and YouTube trailer references.
            </p>
          </div>

          {status && (
            <Badge tone={status.configured ? "emerald" : "blue"}>
              <CheckCircle2 size={12} />
              {status.configured
                ? `TMDB API Active (${status.cached_movies}/${status.total_movies} cached)`
                : "Awaiting Backend TMDB Key"}
            </Badge>
          )}
        </div>

        <div className="rounded-2xl bg-[#070914] border border-white/10 p-5">
          <TmdbAttribution />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
            <span>
              TMDB API credentials are stored exclusively on the FastAPI backend and cached in the database—never exposed to React.
            </span>
          </div>

          {isAuthenticated && status?.configured && (
            <Button size="sm" variant="secondary" disabled={syncing} onClick={handleSync}>
              <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
              {syncing ? "Syncing..." : "Refresh TMDB Cache"}
            </Button>
          )}
        </div>
      </section>

      {/* Architecture & Mathematical Credits */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="glass-panel rounded-2xl p-6 space-y-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 border border-violet-400/30 text-violet-300">
            <Sigma size={18} />
          </span>
          <h3 className="font-display text-base font-bold text-white">
            Linear Algebra Engine
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Preference Vectors, User-Item Rating Matrices, Cosine Similarity, Regularized
            Matrix Factorization, Symmetric Eigenvalue Analysis, and NumPy SVD power every recommendation.
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 border border-blue-400/30 text-blue-300">
            <Database size={18} />
          </span>
          <h3 className="font-display text-base font-bold text-white">
            FastAPI + Relational Database
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Authenticated REST APIs with bcrypt password hashing, JWT security, relational
            SQL tables, and two-tier TMDB metadata caching.
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-300">
            <Cpu size={18} />
          </span>
          <h3 className="font-display text-base font-bold text-white">
            Modern Streaming UI
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Built with React, Vite, Tailwind CSS, React Router, Axios, Recharts, lazy-loaded
            responsive TMDB posters, and an embedded YouTube trailer modal.
          </p>
        </div>
      </section>
    </div>
  );
}
