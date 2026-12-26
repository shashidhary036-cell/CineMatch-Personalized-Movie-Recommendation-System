import { useEffect, useState } from "react";
import { Calculator, Play, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import MathSectionCard from "./MathSectionCard";
import { ExperimentPedagogyStrip, StepByStepBlock } from "./MatrixTablePreview";
import Button from "../ui/Button";
import { extractApiError, mathApi } from "../../services/apiClient";

const CANONICAL_GENRES = [
  "Sci-Fi",
  "Thriller",
  "Drama",
  "Action",
  "Crime",
  "Mystery",
  "Animation",
  "Fantasy",
  "Romance",
  "Adventure",
];

const DEFAULT_WEIGHTS = {
  "Sci-Fi": 9,
  Thriller: 8,
  Drama: 5,
  Action: 7,
  Crime: 3,
  Mystery: 6,
  Animation: 2,
  Fantasy: 4,
  Romance: 1,
  Adventure: 7,
};

const PRESETS = [
  { label: "Sci-Fi & Thriller", weights: DEFAULT_WEIGHTS },
  {
    label: "Animation & Romance",
    weights: {
      "Sci-Fi": 1,
      Thriller: 0,
      Drama: 6,
      Action: 2,
      Crime: 0,
      Mystery: 1,
      Animation: 10,
      Fantasy: 9,
      Romance: 9,
      Adventure: 7,
    },
  },
  {
    label: "Zero Vector (Edge Case)",
    weights: Object.fromEntries(CANONICAL_GENRES.map((g) => [g, 0])),
  },
];

export default function PreferenceVectorsPanel({ liveData = null }) {
  const [mode, setMode] = useState("sandbox");
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [simEnabled, setSimEnabled] = useState(false);
  const [simRating, setSimRating] = useState(5);
  const [simResult, setSimResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const runSandbox = async (nextWeights = weights, useSim = simEnabled, ratingVal = simRating) => {
    setRunning(true);
    setError("");
    try {
      const payload = {
        genre_weights: nextWeights,
        ...(useSim
          ? {
              simulated_movie_title: "Spirited Away",
              simulated_movie_genres: ["Animation", "Fantasy", "Adventure"],
              simulated_rating: Number(ratingVal),
            }
          : {}),
      };
      const res = await mathApi.runPreferenceVectorExperiment(payload);
      setSimResult(res);
    } catch (err) {
      setError(extractApiError(err, "Failed to run preference vector calculation."));
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runSandbox(DEFAULT_WEIGHTS, false, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasLive = Boolean(liveData && liveData.basis?.length > 0);

  const activeChartData =
    mode === "live" && hasLive
      ? liveData.basis.map((genre, i) => ({
          genre,
          raw: liveData.raw_vector[i],
          unit: Number(liveData.effective_unit_vector[i].toFixed(3)),
        }))
      : simResult
        ? simResult.basis.map((genre, i) => ({
            genre,
            raw: simResult.raw_vector[i],
            unit: Number(simResult.updated_unit_vector[i].toFixed(3)),
          }))
        : [];

  return (
    <MathSectionCard
      id="preference-vectors"
      index={1}
      title="User Preference Vectors (ℝ¹⁰ Genre Space)"
      subtitle="Converts movie genre preferences into a 10-dimensional numerical vector, computes its Euclidean (L2) norm, normalizes it to a unit direction, and scores movies via dot product."
      formula="p̂ = p / ‖p‖₂ ∈ ℝ¹⁰,   match(u, m) = p̂ · m̂ ∈ [0, 1]"
      endpoint="POST /api/v1/math/experiments/preference-vectors"
      hasLiveData={Boolean(simResult || hasLive)}
      statusLabel={
        mode === "live" && hasLive
          ? `Live Vector · ‖p‖₂ = ${liveData.norm.toFixed(2)}`
          : simResult
            ? `Sandbox · ‖p‖₂ = ${simResult.norm.toFixed(2)}`
            : "Ready"
      }
      schemaPreview={`{
  "basis": ["Sci-Fi", "Thriller", ...],
  "raw_vector": [9, 8, ...],
  "norm": number,
  "unit_vector": [0.47, ...],
  "movie_matches": [{ "title": "Inception", "dot_product": 0.89 }],
  "steps": ["1. ...", "2. ..."]
}`}
    >
      <div className="space-y-5">
        <ExperimentPedagogyStrip
          purpose="Demonstrate how human genre tastes become a numerical vector in ℝ¹⁰, why L2 normalization removes scale bias, and how inner products rank movies."
          cineMatchRole="Directly powers cold-start recommendations (0 ratings) and dynamically updates as a weighted vector whenever a user rates or watchlists films."
          dataMode={mode}
        />

        {/* Mode Switcher: Interactive Sandbox vs Live User DB */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#090a14] p-1 gap-1">
            <button
              type="button"
              onClick={() => setMode("sandbox")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                mode === "sandbox" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Calculator size={13} />
              Interactive Calculator (Sandbox)
            </button>
            <button
              type="button"
              onClick={() => setMode("live")}
              disabled={!hasLive}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-40 ${
                mode === "live" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Sparkles size={13} />
              Live DB Vector ({liveData?.target_user_name || "Active User"})
            </button>
          </div>

          {mode === "sandbox" && (
            <div className="flex flex-wrap items-center gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setWeights(preset.weights);
                    runSandbox(preset.weights, simEnabled, simRating);
                  }}
                  className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:border-violet-400/40 hover:text-white transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
              {hasLive && (
                <button
                  type="button"
                  onClick={() => {
                    const loaded = { ...DEFAULT_WEIGHTS, ...(liveData.explicit_weights || {}) };
                    setWeights(loaded);
                    runSandbox(loaded, simEnabled, simRating);
                  }}
                  className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/20 transition cursor-pointer"
                >
                  Load My DB Sliders
                </button>
              )}
            </div>
          )}
        </div>

        {/* Editable Sandbox Controls */}
        {mode === "sandbox" && (
          <div className="rounded-2xl border border-white/10 bg-[#080912] p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {CANONICAL_GENRES.map((genre) => (
                <div key={genre} className="rounded-xl border border-white/[0.08] bg-[#0e101c] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 font-medium">{genre}</span>
                    <span className="font-mono font-bold text-violet-300">{weights[genre] ?? 0}</span>
                  </div>
                  <input
                    aria-label={`${genre} weight`}
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={weights[genre] ?? 0}
                    onChange={(e) =>
                      setWeights((prev) => ({ ...prev, [genre]: Number(e.target.value) }))
                    }
                    className="w-full h-1.5 rounded-full appearance-none bg-white/10 accent-violet-500 cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.07]">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simEnabled}
                  onChange={(e) => setSimEnabled(e.target.checked)}
                  className="rounded accent-violet-500"
                />
                <span>Simulate rating &ldquo;Spirited Away&rdquo; (Animation/Fantasy/Adventure):</span>
                {simEnabled && (
                  <select
                    aria-label="Simulated rating score"
                    value={simRating}
                    onChange={(e) => setSimRating(Number(e.target.value))}
                    className="rounded-lg border border-white/15 bg-[#121426] px-2 py-1 font-mono text-xs text-white"
                  >
                    {[5, 4, 3, 2, 1].map((s) => (
                      <option key={s} value={s}>
                        {s}★
                      </option>
                    ))}
                  </select>
                )}
              </label>

              <Button
                size="sm"
                onClick={() => runSandbox(weights, simEnabled, simRating)}
                disabled={running}
              >
                <Play size={13} className="fill-current" />
                {running ? "Calculating..." : "Calculate Vector"}
              </Button>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}
          </div>
        )}

        {/* Visual Bar Chart + Top Movie Dot Products */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#080912] p-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Normalized Unit Preference Vector (p̂ ∈ ℝ¹⁰)
              </span>
              <span className="font-mono text-[11px] text-violet-300">
                ‖p‖₂ ={" "}
                {mode === "live" && hasLive
                  ? liveData.norm.toFixed(4)
                  : simResult
                    ? simResult.norm.toFixed(4)
                    : "—"}
              </span>
            </div>
            <div className="h-[220px]">
              {activeChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={activeChartData} margin={{ top: 8, right: 10, left: -16, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="genre" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                    <YAxis domain={[0, 1]} stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                    <Tooltip
                      formatter={(val, name) => [Number(val).toFixed(4), name === "unit" ? "Unit Coordinate" : "Raw Weight"]}
                      contentStyle={{
                        backgroundColor: "#0f101d",
                        borderColor: "rgba(139,92,246,0.4)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="unit" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Calculating unit preference vector...
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#090a14] p-5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              {mode === "live" ? "Top Aligned Live Catalog Movies" : "Dot Product Match Against Sample Films"}
            </p>
            <div className="space-y-2 max-h-[235px] overflow-y-auto pr-1">
              {(mode === "live" && hasLive ? liveData.top_movie_matches : simResult?.movie_matches || []).map(
                (m, idx) => (
                  <div
                    key={m.movie_id || m.title || idx}
                    className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/[0.07] px-3.5 py-2 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      {m.slug ? (
                        <Link to={`/movies/${m.slug}`} className="font-medium text-white hover:text-violet-300 truncate block">
                          {m.title}
                        </Link>
                      ) : (
                        <p className="font-medium text-white truncate">{m.title}</p>
                      )}
                      <p className="text-[10px] font-mono text-slate-400 truncate">
                        {(m.genres || []).join(" · ")}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-violet-200 bg-violet-500/15 border border-violet-400/30 px-2 py-0.5 rounded-md shrink-0">
                      p̂·m̂ = {Number(m.dot_product).toFixed(3)}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Step-by-Step Calculation & Explanation (Sandbox mode) */}
        {mode === "sandbox" && simResult && (
          <StepByStepBlock steps={simResult.steps} interpretation={simResult.interpretation} />
        )}
      </div>
    </MathSectionCard>
  );
}
