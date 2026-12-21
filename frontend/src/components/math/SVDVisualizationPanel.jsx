import { useState } from "react";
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
  const [projectionMode, setProjectionMode] = useState("movies");

  const singularValues = data?.singular_values || [];
  const movieProjections = data?.movie_projections_2d || [];
  const userProjections = data?.user_projections_2d || [];
  const activeProjections =
    projectionMode === "movies" ? movieProjections : userProjections;

  const hasData = singularValues.length > 0;
  const effectiveRank = data?.effective_rank ?? latentFactors;

  return (
    <MathSectionCard
      id="svd-visualization"
      index={5}
      title="Singular Value Decomposition (SVD) & Dimensionality Reduction"
      subtitle="NumPy truncated SVD compresses the rating matrix into orthogonal user concepts (Uₖ), singular value magnitudes (Σₖ), and movie concept embeddings (Vₖᵀ)."
      formula={`R_c ≈ Uₖ Σₖ Vₖᵀ,   k_eff = ${effectiveRank}`}
      endpoint="GET /api/v1/math/analysis → svd"
      hasLiveData={hasData}
      statusLabel={
        hasData
          ? `Retained Energy ${(data.retained_energy_ratio * 100).toFixed(1)}% · RMSE ${data.reconstruction_rmse.toFixed(3)}`
          : "Computing NumPy SVD..."
      }
      schemaPreview={`{
  "rank_k": ${latentFactors},
  "effective_rank": ${effectiveRank},
  "retained_energy_ratio": number,
  "reconstruction_rmse": number,
  "singular_values": [{ "label": "σ1", "value": number, "retained": true }],
  "movie_projections_2d": [{ "title": "...", "genre": "...", "x": number, "y": number }]
}`}
    >
      <div className="space-y-5">
        {/* SVD KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-2xl border border-violet-400/25 bg-violet-500/[0.07] p-4 space-y-1">
            <p className="text-[11px] font-mono text-violet-300">Effective Rank (k)</p>
            <p className="font-display text-2xl font-bold text-white">
              {data ? `${data.effective_rank} / ${singularValues.length}` : "—"}
            </p>
            <p className="text-[11px] text-slate-400">Retained singular dimensions</p>
          </div>

          <div className="rounded-2xl border border-blue-400/25 bg-blue-500/[0.07] p-4 space-y-1">
            <p className="text-[11px] font-mono text-blue-300">
              Retained Frobenius Energy
            </p>
            <p className="font-display text-2xl font-bold text-white">
              {data ? `${(data.retained_energy_ratio * 100).toFixed(1)}%` : "—"}
            </p>
            <p className="text-[11px] text-slate-400">Σ σᵢ² (i ≤ k) / Σ σⱼ²</p>
          </div>

          <div className="rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.07] p-4 space-y-1">
            <p className="text-[11px] font-mono text-indigo-300">
              SVD Reconstruction RMSE
            </p>
            <p className="font-display text-2xl font-bold text-white">
              {data ? data.reconstruction_rmse.toFixed(4) : "—"}
            </p>
            <p className="text-[11px] text-slate-400">Measured on observed ratings</p>
          </div>
        </div>

        {/* Chart Grid: Singular Values Bar Chart + 2D Dimensionality Reduction Scatter */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Singular Values */}
          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#080912] p-5 min-h-[280px] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-slate-300">
                SVD Singular Values (σ₁ ≥ σ₂ ≥ ...)
              </span>
              <span className="font-mono text-[10px] text-violet-300">
                Violet = retained
              </span>
            </div>

            <div className="flex-1 h-[220px]">
              {hasData ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart
                    data={singularValues}
                    margin={{ top: 10, right: 12, left: -14, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis
                      dataKey="label"
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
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
                        <Cell
                          key={entry.index}
                          fill={entry.retained ? "#8b5cf6" : "#334155"}
                        />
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

          {/* 2D Latent Space Scatter Plot */}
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
                    <XAxis
                      type="number"
                      dataKey="x"
                      name="Concept Axis 1"
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name="Concept Axis 2"
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
                    <ReferenceLine x={0} stroke="rgba(148,163,184,0.22)" />
                    <ReferenceLine y={0} stroke="rgba(148,163,184,0.22)" />
                    <Tooltip
                      cursor={{ strokeDasharray: "3 3" }}
                      content={<ProjectionTooltip />}
                    />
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
    </MathSectionCard>
  );
}
