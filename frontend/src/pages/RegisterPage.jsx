import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Film, Lock, Mail, Sparkles, User } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import Button from "../components/ui/Button";
import { GENRES } from "../constants/catalog";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError } from "../services/apiClient";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [favoriteGenre, setFavoriteGenre] = useState("Sci-Fi");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const { register } = useCineMatch();
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        favoriteGenre,
      });
      navigate("/preferences");
    } catch (err) {
      setError(extractApiError(err, "Registration failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-white/10 bg-[#0d0e18] shadow-2xl">
        <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-between p-10 bg-gradient-to-br from-[#121633] via-[#171230] to-[#080912] border-r border-white/10 overflow-hidden">
          <div className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full bg-blue-600/25 blur-[95px]" />
          <div className="pointer-events-none absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-violet-600/25 blur-[95px]" />

          <div className="relative space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-blue-500/15 border border-blue-400/30 px-3 py-1 text-xs font-medium text-blue-200">
              <Sparkles size={12} />
              Join CineMatch
            </span>
            <h2 className="font-display text-3xl font-bold text-white leading-tight">
              Craft your cinema taste profile from day one.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Your account is secured with bcrypt password hashing and persists your ratings,
              watchlist, and preference vector in the database.
            </p>
          </div>

          <div className="relative space-y-3">
            {[
              { step: "01", label: "Register your CineMatch account" },
              { step: "02", label: "Select favorite genres & weights" },
              { step: "03", label: "Rate movies & explore the Math Lab" },
            ].map((item) => (
              <div
                key={item.step}
                className="flex items-center gap-3 rounded-xl bg-white/[0.04] border border-white/10 px-4 py-3"
              >
                <span className="font-mono text-xs font-semibold text-violet-300">
                  {item.step}
                </span>
                <span className="text-xs text-slate-200">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12">
          <div className="max-w-md w-full mx-auto space-y-6">
            <div className="space-y-2">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl accent-gradient text-white mb-1">
                <Film size={20} />
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Create your account
              </h1>
              <p className="text-sm text-slate-400">
                Start discovering films backed by real Linear Algebra recommendations.
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="reg-name" className="text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <div className="relative">
                  <User
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Ananya Sharma"
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@university.edu"
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="reg-password" className="text-xs font-medium text-slate-300">
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="reg-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-9 pr-9 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-confirm" className="text-xs font-medium text-slate-300">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="reg-confirm"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full rounded-xl border border-white/12 bg-white/[0.04] pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-300">Primary Favorite Genre</p>
                <div className="flex flex-wrap gap-2">
                  {GENRES.slice(0, 6).map((genre) => {
                    const active = favoriteGenre === genre;
                    return (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => setFavoriteGenre(genre)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition cursor-pointer ${
                          active
                            ? "bg-violet-500/25 border-violet-400/60 text-white"
                            : "bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        {genre}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Button type="submit" size="lg" disabled={submitting} className="w-full mt-2">
                <span>
                  {submitting ? "Creating Account..." : "Create Account & Tune Preferences"}
                </span>
                <ArrowRight size={16} />
              </Button>
            </form>

            <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
              <span>Already have an account?</span>
              <Link
                to="/login"
                className="font-semibold text-violet-300 hover:text-white transition"
              >
                Sign in instead &rarr;
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
