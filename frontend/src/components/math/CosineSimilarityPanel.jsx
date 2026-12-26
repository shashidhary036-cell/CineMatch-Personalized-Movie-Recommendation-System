import { useEffect, useState } from "react";
import { Calculator, Play, Sparkles } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import MathSectionCard from "./MathSectionCard";
import { ExperimentPedagogyStrip, StepByStepBlock } from "./MatrixTablePreview";
import Button from "../ui/Button";
import { extractApiError, mathApi } from "../../services/apiClient";

function getSimilarityHeatColor(val) {
  if (val >= 0.75) return "bg-violet-500/75 text-white border-violet-300/60";
  if (val >= 0.4) return "bg-blue-500/55 text-white border-blue-300/50";
  if (val > 0.05) return "bg-indigo-500/25 text-indigo-100 border-indigo-400/30";
  if (val >= -0.05) return "bg-white/[0.04] text-slate-400 border-white/10";
  if (val >= -0.45) return "bg-amber-500/25 text-amber-200 border-amber-400/30";
  return "bg-rose-500/45 text-rose-100 border-rose-400/45";
}

const COSINE_PRESETS = [
  { label: "Similar Users", a: "5, 4, 1, 5", b: "4, 5, 1, 4" },
  { label: "Identical Direction", a: "1, -1, 0, 2", b: "2, -2, 0, 4" },
  { label: "Orthogonal (0)", a: "1, 0, 1, 0", b: "0, 1, 0, 1" },
  { label: "Opposite (−1)", a: "2, -1, 3", b: "-2, 1, -3" },
  { label: "Zero Vector (Safe)", a: "0, 0, 0, 0", b: "5, 4, 3, 2" },
];

function parseVectorCsv(text) {
  const parts = text
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  return nums;
}

export default function CosineSimilarityPanel({
  normalization = "mean-centered",
  similarityMatrixData = null,
  cosineData = null,
}) {
  const [viewMode, setViewMode] = useState("sandbox");
  const [vecAText, setVecAText] = useState("5, 4, 1, 5");
  const [vecBText, setVecBText] = useState("4, 5, 1, 4");
  const [calcResult, setCalcResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [calcError, setCalcError] = useState("");

  const neighbors = cosineData?.neighbors || [];
  const hasNeighbors = neighbors.length > 0;
  const users = similarityMatrixData?.users || [];
  const matrix = similarityMatrixData?.matrix || [];
  const hasMatrix = users.length > 0 && matrix.length > 0;

  const chartData = neighbors.map((n) => ({
    label: n.name.split(" ")[0],
    fullName: n.name,
    similarity: Number(n.similarity.toFixed(4)),
    coRated: n.co_rated_movies,
  }));

  const runCalculator = async (rawA = vecAText, rawB = vecBText) => {
    setRunning(true);
    setCalcError("");
    const a = parseVectorCsv(rawA);
    const b = parseVectorCsv(rawB);
    if (!a || !b) {
      setCalcError("Enter comma-separated finite numbers for both Vector A and Vector B (e.g., 5, 4, 1, 5).");
      setRunning(false);
      return;
    }
    try {
      const res = await mathApi.runCosineSimilarityExperiment({
        vector_a: a,
        vector_b: b,
      });
      setCalcResult(res);
    } catch (err) {
      setCalcError(extractApiError(err, "Could not calculate cosine similarity."));
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runCalculator("5, 4, 1, 5", "4, 5, 1, 4");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <MathSectionCard
      id="cosine-similarity"
      index={3}
      title="Cosine Similarity & User Similarity Matrix"
      subtitle={`Compute step-by-step cosine similarity between any two vectors (with zero-vector division protection) or inspect the live ${normalization} user-user similarity matrix from CineMatch's database.`}
      formula="cos(A, B) = (A · B) / (‖A‖₂ · ‖B‖₂) ∈ [-1, 1]"
      endpoint={
        viewMode === "sandbox"
          ? "POST /api/v1/math/experiments/cosine-similarity"
          : "GET /api/v1/math/analysis → user_similarity_matrix, cosine_similarity"
      }
      hasLiveData={viewMode === "sandbox" ? Boolean(calcResult) : hasMatrix}
      statusLabel={
        viewMode === "sandbox"
          ? calcResult
            ? `cos(θ) = ${calcResult.cosine_similarity.toFixed(4)} (${calcResult.angle_degrees.toFixed(1)}°)`
            : "Ready"
          : hasMatrix
            ? `Live ${users.length}×${users.length} Similarity Matrix`
            : "Loading Similarity Scores..."
      }
      schemaPreview={`{
  "vector_a": [5, 4, 1, 5],
  "vector_b": [4, 5, 1, 4],
  "dot_product": number,
  "magnitude_a": number,
  "magnitude_b": number,
  "cosine_similarity": number,
  "angle_degrees": number
}`}
    >
      <div className="space-y-6">
        <ExperimentPedagogyStrip
          purpose="Measure the cosine of the angle θ between two vectors, showing dot product, vector magnitudes, zero-vector safeguards, and similarity interpretation."
          cineMatchRole="Identifies nearest-neighbor users for User-Based Collaborative Filtering and computes column-wise movie-to-movie similarity on every Movie Details page."
          dataMode={viewMode}
        />

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#090a14] p-1 gap-1">
            <button
              type="button"
              onClick={() => setViewMode("sandbox")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "sandbox" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Calculator size={13} />
              Interactive Vector Calculator
            </button>
            <button
              type="button"
              onClick={() => setViewMode("live")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "live" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Sparkles size={13} />
              Live DB User Matrix ({users.length}×{users.length})
            </button>
          </div>

          {viewMode === "sandbox" && (
            <div className="flex flex-wrap items-center gap-1.5">
              {COSINE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setVecAText(preset.a);
                    setVecBText(preset.b);
                    runCalculator(preset.a, preset.b);
                  }}
                  className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:border-violet-400/40 hover:text-white transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {viewMode === "sandbox" ? (
          <div className="space-y-5">
            {/* Vector Inputs */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runCalculator(vecAText, vecBText);
              }}
              className="rounded-2xl border border-white/10 bg-[#080912] p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="cosine-vec-a" className="text-xs font-mono text-violet-300 block">
                    Vector A (comma-separated numbers)
                  </label>
                  <input
                    id="cosine-vec-a"
                    type="text"
                    value={vecAText}
                    onChange={(e) => setVecAText(e.target.value)}
                    placeholder="e.g., 5, 4, 1, 5"
                    className="w-full rounded-xl border border-white/15 bg-[#121426] px-3.5 py-2.5 text-sm font-mono text-white focus:border-violet-400 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="cosine-vec-b" className="text-xs font-mono text-blue-300 block">
                    Vector B (must match length of Vector A)
                  </label>
                  <input
                    id="cosine-vec-b"
                    type="text"
                    value={vecBText}
                    onChange={(e) => setVecBText(e.target.value)}
                    placeholder="e.g., 4, 5, 1, 4"
                    className="w-full rounded-xl border border-white/15 bg-[#121426] px-3.5 py-2.5 text-sm font-mono text-white focus:border-blue-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-400">
                  Tip: Try negative values (mean-centered ratings), identical scaled vectors, or <code className="font-mono text-slate-300">0, 0, 0, 0</code> to test zero-vector protection.
                </p>
                <Button type="submit" size="sm" disabled={running}>
                  <Play size={13} className="fill-current" />
                  {running ? "Calculating..." : "Calculate Cosine Similarity"}
                </Button>
              </div>

              {calcError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  {calcError}
                </div>
              )}
            </form>

            {/* Step-by-Step Result Metrics */}
            {calcResult && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Dot Product (A·B)</p>
                    <p className="text-base font-bold text-white mt-0.5">{calcResult.dot_product.toFixed(4)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Magnitude ‖A‖₂</p>
                    <p className="text-base font-bold text-violet-300 mt-0.5">{calcResult.magnitude_a.toFixed(4)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Magnitude ‖B‖₂</p>
                    <p className="text-base font-bold text-blue-300 mt-0.5">{calcResult.magnitude_b.toFixed(4)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">‖A‖₂ × ‖B‖₂</p>
                    <p className="text-base font-bold text-slate-200 mt-0.5">{calcResult.denominator.toFixed(4)}</p>
                  </div>
                  <div className="rounded-xl border border-violet-400/40 bg-violet-500/15 p-3">
                    <p className="text-[10px] text-violet-200">Final cos(θ)</p>
                    <p className="text-base font-bold text-white mt-0.5">{calcResult.cosine_similarity.toFixed(4)}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Angle θ</p>
                    <p className="text-base font-bold text-emerald-300 mt-0.5">{calcResult.angle_degrees.toFixed(2)}°</p>
                  </div>
                </div>

                {/* Element-wise Input & Product Breakdown */}
                <div className="rounded-2xl border border-white/10 bg-[#070812] p-4 overflow-x-auto">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                    Input Vectors &amp; Element-Wise Products
                  </p>
                  <table className="w-full text-center font-mono text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-1.5 px-2 text-left">Row</th>
                        {calcResult.labels.map((lbl) => (
                          <th key={lbl} className="py-1.5 px-2">{lbl}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      <tr>
                        <td className="py-1.5 px-2 text-left text-violet-300">Vector A</td>
                        {calcResult.vector_a.map((v, i) => <td key={i} className="py-1.5 px-2 text-white">{v}</td>)}
                      </tr>
                      <tr>
                        <td className="py-1.5 px-2 text-left text-blue-300">Vector B</td>
                        {calcResult.vector_b.map((v, i) => <td key={i} className="py-1.5 px-2 text-white">{v}</td>)}
                      </tr>
                      <tr className="bg-white/[0.03]">
                        <td className="py-1.5 px-2 text-left text-emerald-300">Aᵢ × Bᵢ</td>
                        {calcResult.elementwise_products.map((v, i) => <td key={i} className="py-1.5 px-2 text-emerald-200">{v}</td>)}
                      </tr>
                    </tbody>
                  </table>
                </div>

                <StepByStepBlock
                  steps={calcResult.steps}
                  interpretation={calcResult.interpretation}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {hasMatrix && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                    User-User Cosine Similarity Matrix (Sᵤ ∈ [-1, 1]ᵐˣᵐ)
                  </p>
                  <span className="text-[11px] font-mono text-slate-400">
                    Violet = similar (+1.0) &middot; Slate = orthogonal (0.0) &middot; Rose = opposite (-1.0)
                  </span>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#080912]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/[0.03]">
                        <th className="py-2.5 px-4 text-[11px] font-mono text-slate-400 sticky left-0 bg-[#0d0e1a] border-r border-white/10">
                          User
                        </th>
                        {users.map((u, idx) => (
                          <th
                            key={u.id}
                            className="py-2.5 px-2.5 text-center text-[11px] font-medium text-slate-300 whitespace-nowrap"
                            title={u.name}
                          >
                            <span className="font-mono text-[10px] text-slate-500 block">
                              u{idx + 1}
                            </span>
                            {u.name.split(" ")[0]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] font-mono text-xs">
                      {users.map((rowUser, rIdx) => (
                        <tr key={rowUser.id}>
                          <td className="py-2.5 px-4 font-sans text-xs text-slate-200 sticky left-0 bg-[#0a0b15] border-r border-white/10 whitespace-nowrap">
                            <span className="font-mono text-[10px] text-violet-300 mr-2">
                              u{rIdx + 1}
                            </span>
                            {rowUser.name}
                          </td>
                          {users.map((colUser, cIdx) => {
                            const val = matrix[rIdx]?.[cIdx] ?? 0;
                            return (
                              <td key={colUser.id} className="py-2 px-2 text-center">
                                <span
                                  title={`cos(${rowUser.name}, ${colUser.name}) = ${val.toFixed(4)}`}
                                  className={`inline-flex min-w-[54px] justify-center rounded-lg border px-2 py-1 text-[11px] font-semibold ${getSimilarityHeatColor(val)}`}
                                >
                                  {val.toFixed(2)}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#080912] p-5 min-h-[270px] flex flex-col">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-slate-300">
                    Cosine Similarity vs. {cosineData?.target_user_name || "Active User"}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Bounds: [-1.00, +1.00]
                  </span>
                </div>

                <div className="flex-1 w-full min-h-[210px]">
                  {hasNeighbors ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="label" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <YAxis domain={[-1, 1]} stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <ReferenceLine y={0} stroke="rgba(148,163,184,0.35)" />
                        <Tooltip
                          formatter={(val, _name, item) => [
                            `${Number(val).toFixed(4)} (${item.payload.coRated} co-rated)`,
                            item.payload.fullName,
                          ]}
                          contentStyle={{
                            backgroundColor: "#0f101d",
                            borderColor: "rgba(139,92,246,0.4)",
                            borderRadius: "12px",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="similarity" radius={[6, 6, 0, 0]}>
                          {chartData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.similarity >= 0 ? "#8b5cf6" : "#f43f5e"} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[210px] flex items-center justify-center text-xs text-slate-400">
                      Register or rate movies to compute user-user cosine similarity scores.
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#090a14] p-5 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                  Ranked Peer Similarities
                </p>
                <div className="space-y-2 max-h-[235px] overflow-y-auto pr-1">
                  {neighbors.map((neighbor) => (
                    <div
                      key={neighbor.user_id}
                      className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/[0.07] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-white truncate">{neighbor.name}</p>
                        <p className="text-[10px] font-mono text-slate-400">
                          {neighbor.handle} &middot; {neighbor.co_rated_movies} co-rated
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold px-2 py-0.5 rounded-md border ${getSimilarityHeatColor(neighbor.similarity)}`}
                      >
                        {neighbor.similarity >= 0 ? "+" : ""}
                        {neighbor.similarity.toFixed(3)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </MathSectionCard>
  );
}
