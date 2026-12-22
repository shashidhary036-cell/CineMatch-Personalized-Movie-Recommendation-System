import { useEffect, useState } from "react";
import { ArrowRight, Check, RotateCcw, Sigma, SlidersHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import { DECADES, DEFAULT_GENRE_WEIGHTS, GENRES, LANGUAGES, MOODS } from "../constants/catalog";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError } from "../services/apiClient";

export default function PreferencesPage() {
  const { preferences, updatePreferences, showToast } = useCineMatch();
  const navigate = useNavigate();

  const [selectedGenres, setSelectedGenres] = useState(preferences.selected_genres || []);
  const [genreWeights, setGenreWeights] = useState({
    ...DEFAULT_GENRE_WEIGHTS,
    ...(preferences.genre_weights || {}),
  });
  const [preferredDecades, setPreferredDecades] = useState(
    preferences.preferred_decades || []
  );
  const [moods, setMoods] = useState(preferences.moods || []);
  const [languages, setLanguages] = useState(preferences.languages || []);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelectedGenres(preferences.selected_genres || []);
    setGenreWeights({
      ...DEFAULT_GENRE_WEIGHTS,
      ...(preferences.genre_weights || {}),
    });
    setPreferredDecades(preferences.preferred_decades || []);
    setMoods(preferences.moods || []);
    setLanguages(preferences.languages || []);
  }, [preferences]);

  const toggleItem = (list, setter, item) => {
    setter(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const toggleSelectedGenre = (genre) => {
    const exists = selectedGenres.includes(genre);
    setSelectedGenres(
      exists ? selectedGenres.filter((g) => g !== genre) : [...selectedGenres, genre]
    );
    setGenreWeights((prev) => ({
      ...prev,
      [genre]: exists ? Math.min(prev[genre] ?? 5, 5) : Math.max(prev[genre] ?? 5, 8),
    }));
  };

  const handleWeightChange = (genre, val) => {
    const num = Number(val);
    setGenreWeights((prev) => ({ ...prev, [genre]: num }));
    if (num >= 7 && !selectedGenres.includes(genre)) {
      setSelectedGenres((prev) => [...prev, genre]);
    } else if (num < 4 && selectedGenres.includes(genre)) {
      setSelectedGenres((prev) => prev.filter((g) => g !== genre));
    }
  };

  const handleReset = () => {
    setSelectedGenres([]);
    setGenreWeights({ ...DEFAULT_GENRE_WEIGHTS });
    setPreferredDecades(["2000s", "2010s", "2020s"]);
    setMoods([]);
    setLanguages(["English"]);
  };

  const handleSave = async (redirectToDashboard = false) => {
    setSaving(true);
    try {
      await updatePreferences({
        selected_genres: selectedGenres,
        genre_weights: genreWeights,
        preferred_decades: preferredDecades,
        moods,
        languages,
      });
      if (redirectToDashboard) navigate("/dashboard");
    } catch (err) {
      showToast(extractApiError(err, "Failed to save preferences."), "warn");
    } finally {
      setSaving(false);
    }
  };

  const vectorPreview = GENRES.map((g) => genreWeights[g] ?? 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <Badge tone="accent">
            <SlidersHorizontal size={12} />
            Preference Vector Studio
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Tune Your Cinema Preferences
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Select favorite genres and assign weights (0–10). Changes persist directly to
            your <code className="text-violet-300 font-mono">UserPreferences</code> record
            in the database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="ghost" size="sm" onClick={handleReset}>
            <RotateCcw size={14} />
            Reset Balanced
          </Button>
          <Button disabled={saving} onClick={() => handleSave(false)}>
            <Check size={16} />
            {saving ? "Saving..." : "Save Preferences"}
          </Button>
        </div>
      </div>

      {/* Explicit Favorite Genre Selection */}
      <section className="glass-panel rounded-3xl p-6 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Selected Favorite Genres
            </h2>
            <p className="text-xs text-slate-400">
              Toggle your primary favorite genres ({selectedGenres.length} selected).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {GENRES.map((genre) => {
            const active = selectedGenres.includes(genre);
            return (
              <button
                key={genre}
                type="button"
                onClick={() => toggleSelectedGenre(genre)}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium border transition cursor-pointer ${
                  active
                    ? "accent-gradient border-violet-300/40 text-white shadow-md shadow-violet-950/50"
                    : "bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25"
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 glass-panel rounded-3xl p-6 sm:p-7 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Genre Affinity Weights
              </h2>
              <p className="text-xs text-slate-400">
                Scale each genre from 0 (avoid) to 10 (strong preference).
              </p>
            </div>
            <span className="font-mono text-xs text-violet-300 bg-violet-500/15 border border-violet-400/30 px-2.5 py-1 rounded-lg">
              dim = {GENRES.length}
            </span>
          </div>

          <div className="space-y-4">
            {GENRES.map((genre) => {
              const weight = genreWeights[genre] ?? 5;
              return (
                <div key={genre} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor={`weight-${genre}`}
                      className="font-medium text-slate-200"
                    >
                      {genre}
                    </label>
                    <span className="font-mono font-semibold text-violet-300">
                      {weight} / 10
                    </span>
                  </div>
                  <input
                    id={`weight-${genre}`}
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={weight}
                    onChange={(e) => handleWeightChange(genre, e.target.value)}
                    className="w-full h-2 rounded-full appearance-none bg-white/10 accent-violet-500 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>
        </section>

        <div className="lg:col-span-5 space-y-6">
          <section className="glass-panel rounded-3xl p-6 space-y-3 border-violet-400/25">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Sigma size={16} className="text-violet-400" />
                Raw User Input Vector
              </h2>
              <Badge tone="blue">Live Input</Badge>
            </div>
            <p className="text-xs text-slate-400">
              Your explicit genre slider values ordered across the 10-genre basis:
            </p>
            <div className="rounded-xl bg-[#070811] border border-white/10 p-4 font-mono text-xs text-blue-200 overflow-x-auto">
              u = [{vectorPreview.join(", ")}]
            </div>
          </section>

          <section className="glass-panel rounded-3xl p-6 space-y-3.5">
            <h2 className="font-display text-base font-bold text-white">
              Preferred Release Eras
            </h2>
            <div className="flex flex-wrap gap-2">
              {DECADES.map((decade) => {
                const active = preferredDecades.includes(decade);
                return (
                  <button
                    key={decade}
                    type="button"
                    onClick={() => toggleItem(preferredDecades, setPreferredDecades, decade)}
                    className={`rounded-xl px-4 py-2 text-xs font-medium border transition cursor-pointer ${
                      active
                        ? "accent-gradient border-violet-300/40 text-white"
                        : "bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {decade}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="glass-panel rounded-3xl p-6 space-y-3.5">
            <h2 className="font-display text-base font-bold text-white">
              Cinematic Moods &amp; Pacing
            </h2>
            <div className="flex flex-wrap gap-2">
              {MOODS.map((mood) => {
                const active = moods.includes(mood);
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => toggleItem(moods, setMoods, mood)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-medium border transition cursor-pointer ${
                      active
                        ? "bg-blue-500/25 border-blue-400/50 text-white"
                        : "bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="glass-panel rounded-3xl p-6 space-y-3.5">
            <h2 className="font-display text-base font-bold text-white">
              Preferred Languages
            </h2>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((lang) => {
                const active = languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleItem(languages, setLanguages, lang)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-medium border transition cursor-pointer ${
                      active
                        ? "bg-violet-500/25 border-violet-400/50 text-white"
                        : "bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
        <Button to="/math-analysis" variant="secondary">
          <Sigma size={15} />
          Inspect Vector in Math Lab
        </Button>
        <Button disabled={saving} onClick={() => handleSave(true)}>
          {saving ? "Saving..." : "Save & Go to Dashboard"}
          <ArrowRight size={15} />
        </Button>
      </div>
    </div>
  );
}
