import { useEffect, useState } from "react";
import { Calculator, Play, Sparkles } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "react-router-dom";
import MathSectionCard from "./MathSectionCard";
import {
  ExperimentPedagogyStrip,
  MatrixTablePreview,
  StepByStepBlock,
} from "./MatrixTablePreview";
import Button from "../ui/Button";
import { extractApiError, mathApi } from "../../services/apiClient";

const MF_USERS = ["Alice", "Bob", "Cara", "Dan"];
const MF_MOVIES = ["Sci-Fi 1", "Sci-Fi 2", "Romance 1", "Romance 2"];
const MF_DEFAULT_GRID = [
  ["5", "5", "1", ""],
  ["5", "", "2", "1"],
  ["1", "2", "5", "5"],
  ["", "1", "5", "4"],
];

function parseGrid(grid) {
  return grid.map((row) =>
    row.map((cell) => {
      const s = String(cell ?? "").trim();
      if (!s) return null;
      const n = Number(s);
      return Number.isFinite(n) ? n : NaN;
    })
  );
}

export default function MatrixFactorizationPanel({
  latentFactors = 4,
  regularization = 0.05,
  data = null,
}) {
  const [viewMode, setViewMode] = useState("live");
  const [grid, setGrid] = useState(MF_DEFAULT_GRID);
  const [sandboxK, setSandboxK] = useState(2);
  const [sandboxReg, setSandboxReg] = useState(0.05);
  const [sandboxRes, setSandboxRes] = useState(null);
  const [running, setRunning] = useState(false);
  const [sandboxErr, setSandboxErr] = useState("");

  const lossHistory = data?.loss_history || [];
  const hasData = lossHistory.length > 0;
  const userShape = data?.user_factors_shape || [0, latentFactors];
  const itemShape = data?.item_factors_shape || [0, latentFactors];
  const topPredictions = data?.top_predicted_movies || [];

  const runSandbox = async (targetGrid = grid, kVal = sandboxK, regVal = sandboxReg) => {
    setRunning(true);
    setSandboxErr("");
    const parsed = parseGrid(targetGrid);
    if (parsed.some((r) => r.some((v) => typeof v === "number" && Number.isNaN(v)))) {
      setSandboxErr("All matrix cells must be blank (∅) or numbers between 1 and 5.");
      setRunning(false);
      return;
    }
    try {
      const res = await mathApi.runMatrixFactorizationExperiment({
        users: MF_USERS,
        movies: MF_MOVIES,
        matrix: parsed,
        latent_factors: Number(kVal),
        regularization: Number(regVal),
        epochs: 140,
      });
      setSandboxRes(res);
    } catch (err) {
      setSandboxErr(extractApiError(err, "Matrix Factorization failed."));
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runSandbox(MF_DEFAULT_GRID, 2, 0.05);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <MathSectionCard
      id="matrix-factorization"
      index={4}
      title="Matrix Factorization (R ≈ μ + bᵤ + bᵢ + P · Qᵀ)"
      subtitle="Regularized SGD Matrix Factorization discovers latent user (P) and movie (Qᵀ) factors strictly over observed ratings while minimizing L2-penalized RMSE."
      formula={`min Σ (rᵢⱼ - r̂ᵢⱼ)² + λ(‖pᵢ‖² + ‖qⱼ‖²),  k = ${viewMode === "live" ? latentFactors : sandboxK}, λ = ${viewMode === "live" ? regularization : sandboxReg}`}
      endpoint={
        viewMode === "live"
          ? "GET /api/v1/math/analysis → matrix_factorization"
          : "POST /api/v1/math/experiments/matrix-factorization"
      }
      hasLiveData={viewMode === "live" ? hasData : Boolean(sandboxRes)}
      statusLabel={
        viewMode === "live"
          ? hasData
            ? `Live Converged · RMSE ${data.rmse.toFixed(4)}`
            : "Computing Matrix Factorization..."
          : sandboxRes
            ? `Sandbox RMSE ${sandboxRes.initial_rmse.toFixed(3)} → ${sandboxRes.final_rmse.toFixed(3)}`
            : "Ready"
      }
      schemaPreview={`{
  "shapes": { "R": [4, 4], "P": [4, 2], "Q_T": [2, 4], "R_hat": [4, 4] },
  "P_matrix": [[...]],
  "Q_T_matrix": [[...]],
  "reconstructed_matrix": [[...]],
  "final_rmse": number
}`}
    >
      <div className="space-y-5">
        <ExperimentPedagogyStrip
          purpose="Decompose a sparse rating matrix R into compact latent user factors P and movie factors Qᵀ so missing ratings can be predicted via dot products."
          cineMatchRole="Directly contributes latent factor rating predictions to CineMatch's hybrid personalized recommendation score even when users don't share exact co-rated films."
          dataMode={viewMode}
        />

        {/* Mode Toggle */}
        <div className="inline-flex rounded-xl border border-white/10 bg-[#090a14] p-1 gap-1">
          <button
            type="button"
            onClick={() => setViewMode("live")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              viewMode === "live" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Sparkles size={13} />
            Live DB Factorization
          </button>
          <button
            type="button"
            onClick={() => setViewMode("sandbox")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              viewMode === "sandbox" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Calculator size={13} />
            Interactive Factor Matrices (P, Qᵀ, R̂)
          </button>
        </div>

        {viewMode === "live" ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-white/10 bg-[#080912] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono uppercase tracking-wider text-slate-400">
                  Factorized Matrices &amp; Live Metrics
                </span>
                <span className="font-mono text-emerald-300">
                  Final Observed RMSE:{" "}
                  <strong>{data ? data.rmse.toFixed(4) : "—"}</strong> ({data?.observed_count ?? 0}{" "}
                  ratings, {data?.epochs ?? 0} epochs)
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 text-center">
                <div className="rounded-2xl border border-white/15 bg-white/[0.04] px-5 py-3.5 min-w-[125px]">
                  <p className="font-mono text-lg font-bold text-white">R</p>
                  <p className="font-mono text-xs text-slate-400 mt-1">
                    {userShape[0]} &times; {itemShape[0]}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Live Rating Matrix</p>
                </div>

                <span className="font-mono text-xl text-violet-400">≈</span>

                <div className="rounded-2xl border border-violet-400/35 bg-violet-500/12 px-5 py-3.5 min-w-[125px]">
                  <p className="font-mono text-lg font-bold text-violet-200">P</p>
                  <p className="font-mono text-xs text-violet-300 mt-1">
                    {userShape[0]} &times; {userShape[1]}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">User Latent Factors</p>
                </div>

                <span className="font-mono text-xl text-blue-400">&middot;</span>

                <div className="rounded-2xl border border-blue-400/35 bg-blue-500/12 px-5 py-3.5 min-w-[125px]">
                  <p className="font-mono text-lg font-bold text-blue-200">Qᵀ</p>
                  <p className="font-mono text-xs text-blue-300 mt-1">
                    {itemShape[1]} &times; {itemShape[0]}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Movie Latent Factors</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#080912] p-5 min-h-[250px]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-slate-300">
                    SGD Training Convergence (Observed RMSE per Epoch)
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    k = {latentFactors} &middot; λ = {regularization}
                  </span>
                </div>

                <div className="h-[205px]">
                  {hasData ? (
                    <ResponsiveContainer width="100%" height={205}>
                      <LineChart data={lossHistory} margin={{ top: 10, right: 16, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="epoch" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <YAxis stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <Tooltip
                          formatter={(val) => [Number(val).toFixed(5), "RMSE"]}
                          labelFormatter={(epoch) => `Epoch ${epoch}`}
                          contentStyle={{
                            backgroundColor: "#0f101d",
                            borderColor: "rgba(59,130,246,0.4)",
                            borderRadius: "12px",
                            fontSize: "12px",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="rmse"
                          stroke="#3b82f6"
                          strokeWidth={2.5}
                          dot={{ r: 2.5, fill: "#60a5fa" }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      Add ratings to train Matrix Factorization and plot RMSE convergence.
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#090a14] p-5 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                  Top MF Latent Predictions
                </p>
                <div className="space-y-2">
                  {topPredictions.map((pred) => (
                    <Link
                      key={pred.movie_id}
                      to={`/movies/${pred.slug}`}
                      className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/[0.07] px-3 py-2 text-xs hover:border-blue-400/40 transition"
                    >
                      <span className="text-slate-200 truncate pr-2">{pred.title}</span>
                      <span className="font-mono font-semibold text-blue-300 shrink-0">
                        {pred.predicted_rating.toFixed(2)}★
                      </span>
                    </Link>
                  ))}
                  {topPredictions.length === 0 && (
                    <p className="text-xs text-slate-500">No predictions available yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#080912] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-2 font-mono text-slate-300">
                    Latent k:
                    <select
                      aria-label="Sandbox latent factors k"
                      value={sandboxK}
                      onChange={(e) => setSandboxK(Number(e.target.value))}
                      className="rounded-lg border border-white/15 bg-[#121426] px-2 py-1 text-white"
                    >
                      {[1, 2, 3, 4].map((v) => (
                        <option key={v} value={v}>k = {v}</option>
                      ))}
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-2 font-mono text-slate-300">
                    λ:
                    <select
                      aria-label="Sandbox regularization"
                      value={sandboxReg}
                      onChange={(e) => setSandboxReg(Number(e.target.value))}
                      className="rounded-lg border border-white/15 bg-[#121426] px-2 py-1 text-white"
                    >
                      {[0.01, 0.05, 0.1, 0.3].map((v) => (
                        <option key={v} value={v}>λ = {v}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <Button
                  size="sm"
                  onClick={() => runSandbox(grid, sandboxK, sandboxReg)}
                  disabled={running}
                >
                  <Play size={13} className="fill-current" />
                  {running ? "Factorizing..." : "Factorize Matrix"}
                </Button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-center border-collapse">
                  <thead>
                    <tr className="text-[11px] font-mono text-slate-400 border-b border-white/10">
                      <th className="py-1.5 px-3 text-left">User \ Film</th>
                      {MF_MOVIES.map((m) => (
                        <th key={m} className="py-1.5 px-2">{m}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {MF_USERS.map((u, rIdx) => (
                      <tr key={u}>
                        <td className="py-1.5 px-3 text-left text-xs text-slate-200">{u}</td>
                        {MF_MOVIES.map((m, cIdx) => (
                          <td key={m} className="py-1.5 px-2">
                            <input
                              aria-label={`MF ${u} ${m}`}
                              type="text"
                              value={grid[rIdx][cIdx]}
                              placeholder="∅"
                              onChange={(e) => {
                                const val = e.target.value;
                                setGrid((prev) =>
                                  prev.map((row, ri) =>
                                    ri === rIdx
                                      ? row.map((cell, ci) => (ci === cIdx ? val : cell))
                                      : row
                                  )
                                );
                              }}
                              className="w-16 text-center rounded-lg border border-white/15 bg-[#121426] py-1 text-xs font-mono text-white placeholder:text-slate-600 focus:border-violet-400 focus:outline-none"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {sandboxErr && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
                  {sandboxErr}
                </div>
              )}
            </div>

            {sandboxRes && (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <MatrixTablePreview
                    title="Original Sparse Matrix R (∅ = Unseen)"
                    shape={sandboxRes.shapes.R}
                    matrix={sandboxRes.original_matrix}
                    rowLabels={sandboxRes.users}
                    colLabels={sandboxRes.movies}
                    highlightNull
                  />
                  <MatrixTablePreview
                    title="Reconstructed Matrix R̂ = μ + bᵤ + bᵢ + P·Qᵀ"
                    shape={sandboxRes.shapes.R_hat}
                    matrix={sandboxRes.reconstructed_matrix}
                    rowLabels={sandboxRes.users}
                    colLabels={sandboxRes.movies}
                    accentClass="text-emerald-300"
                  />
                  <MatrixTablePreview
                    title="User Latent Factor Matrix P"
                    shape={sandboxRes.shapes.P}
                    matrix={sandboxRes.P_matrix}
                    rowLabels={sandboxRes.users}
                    colLabels={Array.from({ length: sandboxRes.shapes.P[1] }, (_, i) => `f${i + 1}`)}
                    accentClass="text-violet-300"
                  />
                  <MatrixTablePreview
                    title="Movie Latent Factor Matrix Qᵀ"
                    shape={sandboxRes.shapes.Q_T}
                    matrix={sandboxRes.Q_T_matrix}
                    rowLabels={Array.from({ length: sandboxRes.shapes.Q_T[0] }, (_, i) => `f${i + 1}`)}
                    colLabels={sandboxRes.movies}
                    accentClass="text-blue-300"
                  />
                </div>

                {sandboxRes.missing_predictions?.length > 0 && (
                  <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4 space-y-2">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                      Predicted Ratings for Previously Unrated (∅) Cells
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {sandboxRes.missing_predictions.map((p, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg border border-white/10 bg-[#090a14] px-3 py-1.5 text-xs font-mono text-slate-200"
                        >
                          {p.user} → <strong className="text-white">{p.movie}</strong>:{" "}
                          <span className="text-emerald-300">{p.predicted_rating.toFixed(2)}★</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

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
