import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bookmark,
  Compass,
  Film,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Sigma,
  SlidersHorizontal,
  Star,
  User,
  X,
} from "lucide-react";
import { useCineMatch } from "../context/CineMatchContext";
import TmdbAttribution from "./ui/TmdbAttribution";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/watchlist", label: "Watchlist", icon: Bookmark },
  { to: "/ratings", label: "My Ratings", icon: Star },
  { to: "/preferences", label: "Preferences", icon: SlidersHorizontal },
  { to: "/math-analysis", label: "Math Lab", icon: Sigma },
];

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, watchlistItems, toast, logout } = useCineMatch();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate("/login");
  };

  const initials = (user?.name || "CM")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#07070d] text-slate-100 flex flex-col relative overflow-x-clip">
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <div className="absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-violet-700/12 blur-[130px]" />
        <div className="absolute top-1/3 -right-32 h-96 w-96 rounded-full bg-blue-600/10 blur-[140px]" />
      </div>

      <header className="sticky top-0 z-40 glass-nav">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 group shrink-0"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl accent-gradient text-white shadow-lg shadow-violet-900/40 transition-transform duration-200 group-hover:scale-105">
              <Film size={18} />
            </span>
            <div className="leading-tight">
              <span className="font-display text-lg font-bold tracking-tight text-white block">
                Cine<span className="accent-gradient-text">Match</span>
              </span>
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400 hidden sm:block">
                Cinema &times; Linear Algebra
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-all duration-200 ${
                    isActive
                      ? "bg-violet-500/18 text-white border border-violet-400/35 shadow-[0_0_20px_-6px_rgba(139,92,246,0.7)]"
                      : "text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent"
                  }`
                }
              >
                <Icon size={14} />
                <span>{label}</span>
                {to === "/watchlist" && isAuthenticated && watchlistItems.length > 0 && (
                  <span className="ml-0.5 rounded-full bg-violet-500/25 px-1.5 py-0.2 text-[10px] font-mono text-violet-200">
                    {watchlistItems.length}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            {isAuthenticated ? (
              <>
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] pl-1.5 pr-3 py-1.5 hover:border-violet-400/40 hover:bg-white/[0.08] transition"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg accent-gradient text-xs font-bold text-white">
                    {initials}
                  </span>
                  <span className="text-xs font-medium text-slate-200 max-w-[110px] truncate">
                    {user.name}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400 hover:text-rose-300 hover:border-rose-500/30 transition cursor-pointer"
                >
                  <LogOut size={15} />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/[0.06] transition"
                >
                  <LogIn size={14} />
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white shadow-md shadow-violet-900/40 hover:brightness-110 transition"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-200 hover:text-white cursor-pointer"
          >
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-white/10 bg-[#0b0c15]/95 backdrop-blur-xl px-4 py-4 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium border ${
                      isActive
                        ? "bg-violet-500/20 text-white border-violet-400/40"
                        : "bg-white/[0.03] text-slate-300 border-white/[0.06]"
                    }`
                  }
                >
                  <Icon size={15} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>

            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
              {isAuthenticated ? (
                <>
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 inline-flex items-center gap-2 rounded-xl bg-white/[0.05] border border-white/10 px-3 py-2.5 text-xs font-medium text-white"
                  >
                    <User size={15} className="text-violet-300" />
                    <span>{user.name}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs font-medium text-rose-200 cursor-pointer"
                  >
                    <LogOut size={14} />
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5 text-xs font-medium text-white"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center rounded-xl accent-gradient px-3 py-2.5 text-xs font-semibold text-white"
                  >
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-white/[0.08] bg-[#06060b] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <Link to="/" className="inline-flex items-center gap-2 font-display text-base font-bold text-white">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg accent-gradient text-white">
                  <Film size={14} />
                </span>
                <span>
                  Cine<span className="accent-gradient-text">Match</span>
                </span>
              </Link>
              <p className="text-xs text-slate-400 max-w-sm">
                Personalized Movie Recommendation System powered by Linear Algebra, FastAPI, and SQLite.
              </p>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400">
              <Link to="/dashboard" className="hover:text-white transition">Dashboard</Link>
              <Link to="/discover" className="hover:text-white transition">Discover</Link>
              <Link to="/watchlist" className="hover:text-white transition">Watchlist</Link>
              <Link to="/ratings" className="hover:text-white transition">My Ratings</Link>
              <Link to="/preferences" className="hover:text-white transition">Preferences</Link>
              <Link to="/math-analysis" className="hover:text-white transition">Math Analysis</Link>
              <Link to="/profile" className="hover:text-white transition">Profile</Link>
              <Link to="/credits" className="hover:text-white transition">Credits &amp; About</Link>
            </div>
          </div>

          <div className="pt-5 border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <TmdbAttribution compact />
            <Link
              to="/credits"
              className="text-[11px] font-medium text-violet-300 hover:text-white transition shrink-0"
            >
              View Credits &amp; Attribution &rarr;
            </Link>
          </div>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 glass-panel cinema-glow rounded-xl px-4 py-3 text-xs font-medium text-white flex items-center gap-2.5"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              toast.tone === "warn" ? "bg-amber-400" : "bg-violet-400"
            }`}
          />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
