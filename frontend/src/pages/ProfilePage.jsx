import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  History,
  LogOut,
  Mail,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  User,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import MoviePoster from "../components/movies/MoviePoster";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError } from "../services/apiClient";

const AVATAR_THEMES = [
  { id: "violet-blue", label: "Nebula Violet", classes: "from-violet-600 to-blue-600" },
  { id: "indigo-cyan", label: "Electric Cyan", classes: "from-indigo-600 to-cyan-500" },
  { id: "fuchsia-purple", label: "Cinema Magenta", classes: "from-fuchsia-600 to-violet-600" },
  { id: "blue-emerald", label: "Aurora Teal", classes: "from-blue-600 to-emerald-500" },
];

export default function ProfilePage() {
  const {
    user,
    watchlistItems,
    watchedItems,
    ratingItems,
    preferences,
    recommendationHistory,
    toggleWatched,
    updateProfile,
    logout,
  } = useCineMatch();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("overview");
  const [name, setName] = useState(user?.name || "");
  const [handle, setHandle] = useState(user?.handle || "");
  const [email, setEmail] = useState(user?.email || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [avatarTheme, setAvatarTheme] = useState(user?.avatar_theme || "violet-blue");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setHandle(user.handle || "");
    setEmail(user.email || "");
    setBio(user.bio || "");
    setAvatarTheme(user.avatar_theme || "violet-blue");
  }, [user]);

  const themeObj =
    AVATAR_THEMES.find((t) => t.id === avatarTheme) || AVATAR_THEMES[0];

  const initials = (user?.name || "CM")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const topGenres = Object.entries(preferences.genre_weights || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const joinedYear = user?.created_at
    ? new Date(user.created_at).getFullYear()
    : new Date().getFullYear();

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Display name must be at least 2 characters.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        handle: handle.trim(),
        email: email.trim(),
        bio: bio.trim(),
        avatar_theme: avatarTheme,
      });
      setActiveTab("overview");
    } catch (err) {
      setError(extractApiError(err, "Failed to update profile."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-white/12 bg-[#0e101c] p-6 sm:p-8">
        <div className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-violet-600/20 blur-[100px]" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div
              className={`h-20 w-20 rounded-2xl bg-gradient-to-br ${themeObj.classes} flex items-center justify-center font-display text-2xl font-extrabold text-white shadow-xl shrink-0`}
            >
              {initials}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  {user?.name}
                </h1>
                <Badge tone="accent">{user?.handle}</Badge>
              </div>
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Mail size={13} />
                {user?.email} &middot; Member since {joinedYear}
              </p>
              <p className="text-sm text-slate-300 max-w-xl pt-1">
                {user?.bio || "No bio added yet. Edit your profile to introduce yourself."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Button
              variant={activeTab === "edit" ? "primary" : "secondary"}
              size="sm"
              onClick={() =>
                setActiveTab((prev) => (prev === "edit" ? "overview" : "edit"))
              }
            >
              <User size={14} />
              {activeTab === "edit" ? "View Overview" : "Edit Profile"}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                logout();
                navigate("/login");
              }}
            >
              <LogOut size={14} />
              Sign Out
            </Button>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {[
          { id: "overview", label: "Profile Overview" },
          { id: "watched", label: `Watched Movies (${watchedItems.length})` },
          { id: "history", label: `Recommendation History (${recommendationHistory.length})` },
          { id: "edit", label: "Edit Profile" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === tab.id
                ? "accent-gradient text-white"
                : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "overview" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="glass-panel rounded-2xl p-5">
                <p className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Star size={13} className="text-amber-400" />
                  Movies Rated
                </p>
                <p className="font-display text-3xl font-bold text-white mt-1.5">
                  {ratingItems.length}
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-5">
                <p className="text-xs text-slate-400 flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-400" />
                  Watched
                </p>
                <p className="font-display text-3xl font-bold text-white mt-1.5">
                  {watchedItems.length}
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-5">
                <p className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Bookmark size={13} className="text-violet-400" />
                  Watchlist
                </p>
                <p className="font-display text-3xl font-bold text-white mt-1.5">
                  {watchlistItems.length}
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-5">
                <p className="text-xs text-slate-400 flex items-center gap-1.5">
                  <SlidersHorizontal size={13} className="text-blue-400" />
                  Genres
                </p>
                <p className="font-display text-3xl font-bold text-white mt-1.5">
                  {(preferences.selected_genres || []).length}
                </p>
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white">
                  Top Weighted Genres
                </h2>
                <Button to="/preferences" variant="ghost" size="sm">
                  Edit Weights
                </Button>
              </div>
              <div className="space-y-3">
                {topGenres.map(([genre, weight]) => (
                  <div key={genre} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-200 font-medium">{genre}</span>
                      <span className="font-mono text-violet-300">{weight} / 10</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className="h-full rounded-full accent-gradient"
                        style={{ width: `${weight * 10}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="glass-panel rounded-3xl p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Workspace Shortcuts
              </h2>
              <div className="grid grid-cols-1 gap-2.5">
                <Button to="/watchlist" variant="secondary" className="justify-start">
                  <Bookmark size={15} className="text-violet-300" />
                  Manage My Watchlist ({watchlistItems.length})
                </Button>
                <Button to="/ratings" variant="secondary" className="justify-start">
                  <Star size={15} className="text-amber-300" />
                  Review My Ratings ({ratingItems.length})
                </Button>
                <Button to="/preferences" variant="secondary" className="justify-start">
                  <SlidersHorizontal size={15} className="text-blue-300" />
                  Tune Preference Vector
                </Button>
                <Button to="/math-analysis" variant="secondary" className="justify-start">
                  <Sigma size={15} className="text-violet-300" />
                  Open Mathematical Analysis Dashboard
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "watched" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Watched Movies</h2>
              <p className="text-xs text-slate-400">
                Watched films are tracked in the database, automatically excluded from future recommendations, and update your taste vector.
              </p>
            </div>
            <Button to="/discover" size="sm" variant="secondary">
              Explore Catalogue
            </Button>
          </div>
          {watchedItems.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
              <CheckCircle2 size={28} className="mx-auto text-slate-500" />
              <p className="text-sm text-slate-300">No watched movies tracked yet.</p>
              <p className="text-xs text-slate-500">
                Rate any movie or click &ldquo;Mark as Watched&rdquo; on any Movie Details page.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {watchedItems.map((entry) => (
                <div
                  key={entry.id}
                  className="glass-panel rounded-2xl p-3.5 flex gap-3.5 items-center"
                >
                  <Link
                    to={`/movies/${entry.movie.slug || entry.movie.id}`}
                    className="w-16 shrink-0 rounded-xl overflow-hidden border border-white/10"
                  >
                    <MoviePoster movie={entry.movie} showOverlayTitle={false} />
                  </Link>
                  <div className="flex-1 min-w-0 space-y-1">
                    <Link
                      to={`/movies/${entry.movie.slug || entry.movie.id}`}
                      className="font-display text-sm font-semibold text-white hover:text-violet-200 line-clamp-1"
                    >
                      {entry.movie.title}
                    </Link>
                    <p className="text-[11px] font-mono text-slate-400">
                      {entry.movie.genre} &middot; {entry.movie.year}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Watched {new Date(entry.watched_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleWatched(entry.movie_id, entry.movie.title)}
                    title="Remove from Watched"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer shrink-0"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "history" ? (
        <div className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <History size={18} className="text-violet-300" />
              Your Recommendation History
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Snapshots persisted in the database whenever your Linear Algebra recommendations evolve after new ratings, preferences, or watched films.
            </p>
          </div>
          {recommendationHistory.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
              <Sparkles size={28} className="mx-auto text-slate-500" />
              <p className="text-sm text-slate-300">No recommendation history recorded yet.</p>
              <Button to="/dashboard" size="sm">
                Open Dashboard
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {recommendationHistory.map((snap) => (
                <div key={snap.id} className="glass-panel rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="accent">{snap.status.replace("_", " ")}</Badge>
                      <span className="text-xs font-mono text-slate-400">
                        {snap.user_rating_count} ratings used
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500">
                      {new Date(snap.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {(snap.items || []).slice(0, 4).map((it) => (
                      <Link
                        key={`${snap.id}-${it.movie_id}`}
                        to={`/movies/${it.slug || it.movie_id}`}
                        className="rounded-xl border border-white/10 bg-[#0b0d18] p-3 hover:border-violet-400/45 transition flex flex-col justify-between gap-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-white line-clamp-1">
                            {it.title}
                          </span>
                          <ArrowUpRight size={12} className="text-violet-300 shrink-0 mt-0.5" />
                        </div>
                        <span className="text-[11px] font-mono text-blue-300">
                          Score: {Number(it.predicted_score).toFixed(2)} / 5
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSaveProfile}
          className="glass-panel rounded-3xl p-6 sm:p-8 max-w-2xl space-y-5"
        >
          <h2 className="font-display text-xl font-bold text-white">
            Edit Profile Information
          </h2>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prof-name" className="text-xs font-medium text-slate-300">
                Display Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-handle" className="text-xs font-medium text-slate-300">
                Handle
              </label>
              <input
                id="prof-handle"
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-email" className="text-xs font-medium text-slate-300">
              Email Address
            </label>
            <input
              id="prof-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-bio" className="text-xs font-medium text-slate-300">
              Bio
            </label>
            <textarea
              id="prof-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-violet-400 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-300">Avatar Accent Theme</p>
            <div className="flex flex-wrap gap-2.5">
              {AVATAR_THEMES.map((theme) => {
                const active = avatarTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => setAvatarTheme(theme.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                      active
                        ? "border-violet-400 bg-violet-500/15 text-white"
                        : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
                    }`}
                  >
                    <span
                      className={`h-3.5 w-3.5 rounded-full bg-gradient-to-br ${theme.classes}`}
                    />
                    <span>{theme.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button type="submit" disabled={saving}>
              <Check size={15} />
              {saving ? "Saving..." : "Save Changes"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setActiveTab("overview")}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
