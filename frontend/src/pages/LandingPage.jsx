import { useEffect, useState } from "react";
import {
  ArrowRight,
  Compass,
  Cpu,
  Grid3X3,
  Layers,
  Play,
  Sigma,
  Sparkles,
  Waves,
} from "lucide-react";
import { Link } from "react-router-dom";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import SectionHeader from "../components/ui/SectionHeader";
import MoviePoster from "../components/movies/MoviePoster";
import MovieRow from "../components/movies/MovieRow";
import { useCineMatch } from "../context/CineMatchContext";
import { getHealthStatus } from "../services/apiClient";

const ENGINE_PILLARS = [
  {
    icon: Sparkles,
    title: "User Preference Vectors",
    formula: "u ∈ ℝⁿ",
    description:
      "Your genre weights, era tastes, and rating history map into a structured vector representation.",
  },
  {
    icon: Grid3X3,
    title: "User-Item Rating Matrix",
    formula: "R ∈ ℝᵐˣⁿ",
    description:
      "Sparse user-movie rating observations stored in SQLite for collaborative filtering and spectral analysis.",
  },
  {
    icon: Compass,
    title: "Cosine Similarity",
    formula: "cos(θ) = (u·v) / (‖u‖‖v‖)",
    description:
      "Measures directional alignment between users and films independent of rating scale magnitude.",
  },
  {
    icon: Layers,
    title: "Matrix Factorization",
    formula: "R ≈ P · Qᵀ",
    description:
      "Decomposes the interaction matrix into compact user and movie latent taste factors.",
  },
  {
    icon: Waves,
    title: "Eigenvalues & Eigenvectors",
    formula: "A v = λ v",
    description:
      "Captures dominant variance directions across similarity and covariance structures.",
  },
  {
    icon: Sigma,
    title: "Singular Value Decomposition",
    formula: "R = U Σ Vᵀ",
    description:
      "Projects movies and viewers into low-rank orthogonal latent spaces via principal singular values.",
  },
];

export default function LandingPage() {
  const { movies, moviesLoading, isAuthenticated } = useCineMatch();
  const [apiStatus, setApiStatus] = useState("checking");

  useEffect(() => {
    let active = true;
    getHealthStatus()
      .then((res) => {
        if (active) setApiStatus(res?.status === "ok" ? "online" : "degraded");
      })
      .catch(() => {
        if (active) setApiStatus("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  const heroPosters = movies.slice(0, 3);
  const showcaseMovies = movies.filter((m) => m.trending).slice(0, 5);

  return (
    <div className="space-y-24 pb-12">
      <section className="relative overflow-hidden border-b border-white/[0.07]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 h-[480px] w-[780px] rounded-full bg-gradient-to-tr from-violet-700/25 via-indigo-600/18 to-blue-500/20 blur-[120px]" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative">
          <div className="lg:col-span-7 space-y-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone="accent">
                <Cpu size={12} />
                BTech Linear Algebra Platform
              </Badge>
              <Badge
                tone={
                  apiStatus === "online"
                    ? "emerald"
                    : apiStatus === "checking"
                      ? "blue"
                      : "rose"
                }
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    apiStatus === "online"
                      ? "bg-emerald-400"
                      : apiStatus === "checking"
                        ? "bg-blue-400 animate-pulse"
                        : "bg-rose-400"
                  }`}
                />
                {apiStatus === "online"
                  ? "FastAPI + SQLite Online"
                  : apiStatus === "checking"
                    ? "Checking Backend..."
                    : "Backend Offline (Start Port 8000)"}
              </Badge>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.06]">
              Cinema Discovery,{" "}
              <span className="accent-gradient-text">Engineered with Linear Algebra.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              CineMatch pairs an atmospheric movie streaming interface with FastAPI, SQLite,
              and transparent mathematical recommendation pipelines—from preference vectors
              and cosine similarity to matrix factorization, eigenvalues, and SVD.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Button to={isAuthenticated ? "/dashboard" : "/register"} size="lg">
                <Play size={16} className="fill-white" />
                {isAuthenticated ? "Open Dashboard" : "Create Account"}
              </Button>
              <Button to="/discover" variant="secondary" size="lg">
                Explore Catalog
                <ArrowRight size={16} />
              </Button>
              <Button to="/math-analysis" variant="ghost" size="lg">
                <Sigma size={16} />
                Math Lab
              </Button>
            </div>

            <div className="pt-4 grid grid-cols-3 gap-4 max-w-lg border-t border-white/10">
              <div>
                <p className="font-display text-2xl font-bold text-white">
                  {moviesLoading ? "..." : movies.length}
                </p>
                <p className="text-xs text-slate-400">SQLite Catalog Titles</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-white">6</p>
                <p className="text-xs text-slate-400">Linear Algebra Models</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-white">JWT</p>
                <p className="text-xs text-slate-400">Authenticated REST API</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex items-center justify-center relative py-6">
            {heroPosters.length >= 3 ? (
              <div className="relative h-[360px] sm:h-[420px] w-full max-w-[380px] flex items-center justify-center">
                <Link
                  to={`/movies/${heroPosters[1].slug}`}
                  className="absolute left-0 top-10 w-[165px] sm:w-[190px] -rotate-10 rounded-2xl overflow-hidden border border-white/15 shadow-2xl transition-transform duration-500 hover:-rotate-6 hover:scale-105 hover:z-30"
                >
                  <MoviePoster movie={heroPosters[1]} />
                </Link>
                <Link
                  to={`/movies/${heroPosters[2].slug}`}
                  className="absolute right-0 top-10 w-[165px] sm:w-[190px] rotate-10 rounded-2xl overflow-hidden border border-white/15 shadow-2xl transition-transform duration-500 hover:rotate-6 hover:scale-105 hover:z-30"
                >
                  <MoviePoster movie={heroPosters[2]} />
                </Link>
                <Link
                  to={`/movies/${heroPosters[0].slug}`}
                  className="relative z-20 w-[195px] sm:w-[225px] rounded-2xl overflow-hidden border border-violet-400/40 cinema-glow transition-transform duration-500 hover:scale-105"
                >
                  <MoviePoster movie={heroPosters[0]} size="lg" />
                </Link>
              </div>
            ) : (
              <div className="glass-panel rounded-3xl p-8 text-center text-xs text-slate-400">
                {moviesLoading
                  ? "Loading catalog from SQLite..."
                  : "Start the FastAPI backend on port 8000 to view the live movie catalog."}
              </div>
            )}
          </div>
        </div>
      </section>

      {showcaseMovies.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <SectionHeader
            eyebrow="Live SQLite Catalog"
            title="Curated Cinema Showcase"
            subtitle="Loaded directly from the FastAPI Movies API. Sign in to rate films, save preferences, and curate your watchlist."
            actionLabel="Browse Full Catalog"
            actionTo="/discover"
          />
          <MovieRow movies={showcaseMovies} layout="grid" />
        </section>
      )}

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <SectionHeader
          eyebrow="Under the Hood"
          title="Built Around Six Linear Algebra Pillars"
          subtitle="Inspect how raw user preferences and SQLite rating matrices transform into personalized movie intelligence."
          actionLabel="Open Mathematical Dashboard"
          actionTo="/math-analysis"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {ENGINE_PILLARS.map(({ icon: Icon, title, formula, description }) => (
            <div
              key={title}
              className="glass-panel rounded-2xl p-6 space-y-4 transition-all duration-300 hover:-translate-y-1 hover:border-violet-400/35"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 border border-violet-400/30 text-violet-300">
                  <Icon size={18} />
                </span>
                <code className="text-xs font-mono text-blue-300 bg-blue-500/10 border border-blue-400/20 px-2.5 py-1 rounded-lg">
                  {formula}
                </code>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-base font-semibold text-white">{title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-br from-[#14132a] via-[#0e1124] to-[#0a0c18] p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet-600/25 blur-[90px]" />
          <div className="space-y-2 relative">
            <p className="text-xs font-mono uppercase tracking-[0.22em] text-violet-300">
              Start Personalizing
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Create your account and build your taste vector.
            </h2>
            <p className="text-sm text-slate-300 max-w-xl">
              Register with bcrypt-secured credentials, save your preferred genres, and persist your ratings and watchlist in SQLite.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 relative shrink-0">
            <Button to="/register" size="lg">
              Create Account
              <ArrowRight size={16} />
            </Button>
            <Button to="/login" variant="secondary" size="lg">
              Sign In
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
