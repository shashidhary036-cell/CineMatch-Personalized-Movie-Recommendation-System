import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Film, Lock, Mail, Sparkles } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Button from "../components/ui/Button";
import MoviePoster from "../components/movies/MoviePoster";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError } from "../services/apiClient";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const { login, movies } = useCineMatch();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from || "/dashboard";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(extractApiError(err, "Authentication failed. Check your credentials."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-white/10 bg-[#0d0e18] shadow-2xl">
        <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-between p-10 bg-gradient-to-br from-[#171230] via-[#0e1226] to-[#080912] border-r border-white/10 overflow-hidden">
          <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-violet-600/25 blur-[90px]" />
          <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-blue-600/20 blur-[90px]" />

          <div className="relative space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-violet-500/15 border border-violet-400/30 px-3 py-1 text-xs font-medium text-violet-200">
              <Sparkles size={12} />
              JWT-Protected Access
            </span>
            <h2 className="font-display text-3xl font-bold text-white leading-tight">
              Your personal cinema universe awaits.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Sign in with your CineMatch account to access your SQLite-backed movie ratings,
              watchlist, genre preferences, and Linear Algebra Analysis Lab.
            </p>
          </div>

          {movies.length >= 3 && (
            <div className="relative grid grid-cols-3 gap-3 pt-8">
              {movies.slice(0, 3).map((movie) => (
                <div
                  key={movie.id}
                  className="rounded-xl overflow-hidden border border-white/15 shadow-lg"
                >
                  <MoviePoster movie={movie} showOverlayTitle={false} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto space-y-7">
            <div className="space-y-2">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl accent-gradient text-white mb-1">
                <Film size={20} />
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Sign in to CineMatch
              </h1>
              <p className="text-sm text-slate-400">
                Authenticate against the FastAPI backend to load your profile.
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@university.edu"
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="text-xs font-medium text-slate-300">
                  Password
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" disabled={submitting} className="w-full mt-2">
                <span>{submitting ? "Signing in..." : "Sign In"}</span>
                <ArrowRight size={16} />
              </Button>
            </form>

            <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
              <span>New to CineMatch?</span>
              <Link
                to="/register"
                className="font-semibold text-violet-300 hover:text-white transition"
              >
                Create an account &rarr;
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
