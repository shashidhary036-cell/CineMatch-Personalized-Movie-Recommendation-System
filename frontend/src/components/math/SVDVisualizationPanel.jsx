import { useEffect, useState } from "react";
import { Calculator, Play, Sparkles } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import MathSectionCard from "./MathSectionCard";
import {
  ExperimentPedagogyStrip,
  MatrixTablePreview,
  StepByStepBlock,
} from "./MatrixTablePreview";
import Button from "../ui/Button";
import { extractApiError, mathApi } from "../../services/apiClient";

const SVD_PRESETS = [
  {
    label: "4×3 User-Movie Matrix",
    k: 2,
    text: "5, 4, 1\n4, 5, 1\n1, 1, 5\n1, 2, 4",
  },
  {
    label: "Rank-1 Compression (k = 1)",
    k: 1,
    text: "5, 4, 1\n4, 5, 1\n1, 1, 5\n1, 2, 4",
  },
  {
    label: "3×4 Rectangular Matrix",
    k: 2,
    text: "3, 2, 2, 0\n2, 3, -2, 1\n1, 1, 0, 2",
  },
];

function parseMatrixText(text) {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;
  const rows = [];
  for (const line of lines) {
    const vals = line
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);
    if (vals.length === 0 || vals.some((v) => !Number.isFinite(v))) return null;
    rows.push(vals);
  }
  return rows;
}

function ProjectionTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div className="rounded-xl border border-violet-400/40 bg-[#0d0e1a] px-3.5 py-2.5 text-xs shadow-xl space-y-1">
      <p className="font-semibold text-white">{pt.title || pt.name}</p>
      {pt.genre && <p className="text-[11px] text-violet-300">{pt.genre}</p>}
      {pt.handle && <p className="text-[11px] text-blue-300">{pt.handle}</p>}
      <p className="font-mono text-[10px] text-slate-400">
        Axis 1: {Number(pt.x).toFixed(3)} &middot; Axis 2: {Number(pt.y).toFixed(3)}
      </p>
    </div>
  );
}

export default function SVDVisualizationPanel({
  latentFactors = 4,
  data = null,
}) {
  const [viewMode, setViewMode] = useState("live");
  const [projectionMode, setProjectionMode] = useState("movies");

  // Interactive SVD sandbox state
  const [matrixText, setMatrixText] = useState(SVD_PRESETS[0].text);
  const [rankK, setRankK] = useState(2);
  const [sandboxRes, setSandboxRes] = useState(null);
  const [running, setRunning] = useState(false);
  const [sandboxErr, setSandboxErr] = useState("");

  const singularValues = data?.singular_values || [];
  const movieProjections = data?.movie_projections_2d || [];
  const userProjections = data?.user_projections_2d || [];
  const activeProjections =
    projectionMode === "movies" ? movieProjections : userProjections;

  const hasData = singularValues.length > 0;
  const effectiveRank = data?.effective_rank ?? latentFactors;

  const runSandbox = async (rawText = matrixText, kVal = rankK) => {
    setRunning(true);
    setSandboxErr("");
    const parsed = parseMatrixText(rawText);
    if (!parsed) {
      setSandboxErr("Enter a valid rectangular matrix (one row per line, comma-separated numbers).");
      setRunning(false);
      return;
    }
    try {
      const res = await mathApi.runSVDExperiment({ matrix: parsed, rank_k: Number(kVal) });
      setSandboxRes(res);
    } catch (err) {
      setSandboxErr(extractApiError(err, "SVD computation failed."));
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runSandbox(SVD_PRESETS[0].text, 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <MathSectionCard
      id="svd-visualization"
      index={6}
      title="Singular Value Decomposition (SVD) & Dimensionality Reduction"
      subtitle="NumPy truncated SVD factorizes any rectangular matrix X into orthonormal user concepts (Uₖ), singular values (Σₖ), and movie concepts (Vₖᵀ), computing exact reconstruction error."
      formula={
        viewMode === "live"
          ? `R_c ≈ Uₖ Σₖ Vₖᵀ,   k_eff = ${effectiveRank}`
          : `X ≈ Xₖ = Uₖ Σₖ Vₖᵀ,   k = ${rankK}`
      }
      endpoint={
        viewMode === "live"
          ? "GET /api/v1/math/analysis → svd"
          : "POST /api/v1/math/experiments/svd"
      }
      hasLiveData={viewMode === "live" ? hasData : Boolean(sandboxRes)}
      statusLabel={
        viewMode === "live"
          ? hasData
            ? `Retained Energy ${(data.retained_energy_ratio * 100).toFixed(1)}% · RMSE ${data.reconstruction_rmse.toFixed(3)}`
            : "Computing NumPy SVD..."
          : sandboxRes
            ? `k = ${sandboxRes.rank_k}/${sandboxRes.max_rank} · Energy ${sandboxRes.retained_energy_percent}%`
            : "Ready"
      }
      schemaPreview={`{
  "shapes": { "X": [4, 3], "U_k": [4, 2], "Sigma_k": [2, 2], "Vt_k": [2, 3] },
  "U_k": [[...]], "Sigma_k": [[...]], "Vt_k": [[...]],
  "reconstructed_matrix": [[...]],
  "frobenius_error": number,
  "retained_energy_percent": number
}`}
    >
      <div className="space-y-5">
        <ExperimentPedagogyStrip
          purpose="Factorize rectangular matrices into U, Σ, and Vᵀ via NumPy, inspect exact matrix dimensions, reconstruct Xₖ, and measure Frobenius error as rank k changes."
          cineMatchRole="Directly provides low-rank collaborative filtering rating predictions and 2D latent user/movie coordinates in CineMatch's recommendation engine."
          dataMode={viewMode}
        />

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#090a14] p-1 gap-1">
            <button
              type="button"
              onClick={() => setViewMode("live")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "live" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Sparkles size={13} />
              Live DB SVD &amp; 2D Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode("sandbox")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "sandbox" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Calculator size={13} />
              Interactive U, Σ, Vᵀ Calculator
            </button>
          </div>

          {viewMode === "sandbox" && (
            <div className="flex flex-wrap gap-1.5">
              {SVD_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setMatrixText(preset.text);
                    setRankK(preset.k);
                    runSandbox(preset.text, preset.k);
                  }}
                  className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:border-violet-400/40 hover:text-white transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {viewMode === "live" ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="rounded-2xl border border-violet-400/25 bg-violet-500/[0.07] p-4 space-y-1">
                <p className="text-[11px] font-mono text-violet-300">Effective Rank (k)</p>
                <p className="font-display text-2xl font-bold text-white">
                  {data ? `${data.effective_rank} / ${singularValues.length}` : "—"}
                </p>
                <p className="text-[11px] text-slate-400">Retained singular dimensions</p>
              </div>

              <div className="rounded-2xl border border-blue-400/25 bg-blue-500/[0.07] p-4 space-y-1">
                <p className="text-[11px] font-mono text-blue-300">Retained Frobenius Energy</p>
                <p className="font-display text-2xl font-bold text-white">
                  {data ? `${(data.retained_energy_ratio * 100).toFixed(1)}%` : "—"}
                </p>
                <p className="text-[11px] text-slate-400">Σ σᵢ² (i ≤ k) / Σ σⱼ²</p>
              </div>

              <div className="rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.07] p-4 space-y-1">
                <p className="text-[11px] font-mono text-indigo-300">SVD Reconstruction RMSE</p>
                <p className="font-display text-2xl font-bold text-white">
                  {data ? data.reconstruction_rmse.toFixed(4) : "—"}
                </p>
                <p className="text-[11px] text-slate-400">Measured on observed ratings</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#080912] p-5 min-h-[280px] flex flex-col">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-slate-300">
                    SVD Singular Values (σ₁ ≥ σ₂ ≥ ...)
                  </span>
                  <span className="font-mono text-[10px] text-violet-300">Violet = retained</span>
                </div>

                <div className="flex-1 h-[220px]">
                  {hasData ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={singularValues} margin={{ top: 10, right: 12, left: -14, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="label" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <YAxis stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <Tooltip
                          formatter={(val, _n, item) => [
                            `${Number(val).toFixed(4)} (${item.payload.retained ? "Retained" : "Truncated"})`,
                            item.payload.label,
                          ]}
                          contentStyle={{
                            backgroundColor: "#0f101d",
                            borderColor: "rgba(139,92,246,0.4)",
                            borderRadius: "12px",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                          {singularValues.map((entry) => (
                            <Cell key={entry.index} fill={entry.retained ? "#8b5cf6" : "#334155"} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      Loading singular values...
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#080912] p-5 min-h-[280px] flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-medium text-slate-300">
                    2D Dimensionality Reduction (Concept Axis 1 vs Axis 2)
                  </span>
                  <div className="inline-flex rounded-lg border border-white/10 bg-[#0e101c] p-0.5 gap-0.5">
                    {[
                      { id: "movies", label: "Movies (V·Σ)" },
                      { id: "users", label: "Users (U·Σ)" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setProjectionMode(opt.id)}
                        className={`rounded-md px-2.5 py-1 text-[10px] font-mono transition cursor-pointer ${
                          projectionMode === opt.id
                            ? "accent-gradient text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 h-[220px]">
                  {activeProjections.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <ScatterChart margin={{ top: 10, right: 16, left: -12, bottom: 6 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis type="number" dataKey="x" name="Concept Axis 1" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <YAxis type="number" dataKey="y" name="Concept Axis 2" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <ReferenceLine x={0} stroke="rgba(148,163,184,0.22)" />
                        <ReferenceLine y={0} stroke="rgba(148,163,184,0.22)" />
                        <Tooltip cursor={{ strokeDasharray: "3 3" }} content={<ProjectionTooltip />} />
                        <Scatter
                          name={projectionMode === "movies" ? "Movies" : "Users"}
                          data={activeProjections}
                          fill={projectionMode === "movies" ? "#60a5fa" : "#a78bfa"}
                        />
                      </ScatterChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      Loading 2D SVD coordinates...
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-2xl border border-white/10 bg-[#080912] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label htmlFor="svd-matrix-input" className="text-xs font-mono text-violet-300">
                  Rectangular Matrix X (2×2 up to 10×10, one row per line)
                </label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-300">
                    Rank k:
                    <input
                      aria-label="SVD rank k"
                      type="number"
                      min={1}
                      max={10}
                      value={rankK}
                      onChange={(e) => setRankK(Number(e.target.value))}
                      className="w-16 rounded-lg border border-white/15 bg-[#121426] px-2 py-1 text-center text-white"
                    />
                  </label>
                  <Button size="sm" onClick={() => runSandbox(matrixText, rankK)} disabled={running}>
                    <Play size={13} className="fill-current" />
                    {running ? "Computing..." : "Compute SVD"}
                  </Button>
                </div>
              </div>
              <textarea
                id="svd-matrix-input"
                rows={4}
                value={matrixText}
                onChange={(e) => setMatrixText(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#121426] p-3 text-xs font-mono text-white focus:border-violet-400 focus:outline-none"
              />
              {sandboxErr && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
                  {sandboxErr}
                </div>
              )}
            </div>

            {sandboxRes && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Truncated Rank</p>
                    <p className="text-base font-bold text-white mt-0.5">
                      k = {sandboxRes.rank_k} / {sandboxRes.max_rank}
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-400/35 bg-violet-500/10 p-3">
                    <p className="text-[10px] text-violet-200">Retained Energy</p>
                    <p className="text-base font-bold text-white mt-0.5">
                      {sandboxRes.retained_energy_percent}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-blue-400/35 bg-blue-500/10 p-3">
                    <p className="text-[10px] text-blue-200">‖X − Xₖ‖_F Error</p>
                    <p className="text-base font-bold text-white mt-0.5">
                      {sandboxRes.frobenius_error.toFixed(4)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3">
                    <p className="text-[10px] text-emerald-200">Full SVD Residual</p>
                    <p className="text-base font-bold text-white mt-0.5">
                      {Number(sandboxRes.full_reconstruction_error).toExponential(1)}
                    </p>
                  </div>
                </div>

                {/* Actual Numerical Factor Matrices U, Sigma, Vt and Reconstruction */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <MatrixTablePreview
                    title="Original Matrix X"
                    shape={sandboxRes.shapes.X}
                    matrix={sandboxRes.original_matrix}
                  />
                  <MatrixTablePreview
                    title={`Reconstructed Xₖ = Uₖ Σₖ Vₖᵀ (Rank ${sandboxRes.rank_k})`}
                    shape={sandboxRes.shapes.X_k}
                    matrix={sandboxRes.reconstructed_matrix}
                    accentClass="text-emerald-300"
                  />
                  <MatrixTablePreview
                    title="Left Singular Matrix Uₖ (User Concepts)"
                    shape={sandboxRes.shapes.U_k}
                    matrix={sandboxRes.U_k}
                    accentClass="text-violet-300"
                  />
                  <div className="space-y-4">
                    <MatrixTablePreview
                      title="Diagonal Singular Values Σₖ"
                      shape={sandboxRes.shapes.Sigma_k}
                      matrix={sandboxRes.Sigma_k}
                      accentClass="text-amber-300"
                    />
                    <MatrixTablePreview
                      title="Right Singular Matrix Vₖᵀ (Movie Concepts)"
                      shape={sandboxRes.shapes.Vt_k}
                      matrix={sandboxRes.Vt_k}
                      accentClass="text-blue-300"
                    />
                  </div>
                </div>

                {/* Eckart-Young Rank Comparison Table */}
                <div className="rounded-2xl border border-white/10 bg-[#070812] p-4 overflow-x-auto">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-blue-300 mb-2">
                    Dimensionality Reduction Trade-Off (Eckart–Young–Mirsky)
                  </p>
                  <table className="w-full text-center font-mono text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-1.5 px-2">Rank k</th>
                        <th className="py-1.5 px-2">Singular Value σₖ</th>
                        <th className="py-1.5 px-2">Retained Energy</th>
                        <th className="py-1.5 px-2">Frobenius Error ‖X − Xₖ‖_F</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {sandboxRes.rank_curve.map((pt) => (
                        <tr
                          key={pt.k}
                          className={pt.k === sandboxRes.rank_k ? "bg-violet-500/15 text-white font-semibold" : "text-slate-300"}
                        >
                          <td className="py-1.5 px-2">k = {pt.k}</td>
                          <td className="py-1.5 px-2">{pt.singular_value.toFixed(4)}</td>
                          <td className="py-1.5 px-2">{pt.retained_energy_percent}%</td>
                          <td className="py-1.5 px-2">{pt.frobenius_error.toFixed(5)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <StepByStepBlock
                  steps={sandboxRes.steps}
                  interpretation={sandboxRes.interpretation}
                />
              </>
            )}
          </div>
        )}
      </div>
    </MathSectionCard>
  );
}
