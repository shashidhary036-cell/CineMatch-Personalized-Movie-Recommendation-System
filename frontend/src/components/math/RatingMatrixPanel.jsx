import { useEffect, useState } from "react";
import { Calculator, Grid3X3, Play, PlusCircle, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import MathSectionCard from "./MathSectionCard";
import {
  ExperimentPedagogyStrip,
  MatrixTablePreview,
  StepByStepBlock,
} from "./MatrixTablePreview";
import Button from "../ui/Button";
import { extractApiError, mathApi } from "../../services/apiClient";

const DEFAULT_USERS = ["Alice", "Bob", "Cara", "Dan"];
const DEFAULT_MOVIES = ["Interstellar", "Inception", "The Matrix", "La La Land"];
const DEFAULT_GRID = [
  ["5", "5", "", "2"],
  ["4", "5", "4", ""],
  ["", "2", "", "5"],
  ["5", "", "4", "1"],
];

function getHeatmapCellStyle(score) {
  if (score === null || score === undefined) {
    return "bg-white/[0.02] border-dashed border-white/10 text-slate-600";
  }
  if (score >= 4.5) {
    return "bg-violet-500/75 border-violet-300/60 text-white shadow-[0_0_12px_rgba(139,92,246,0.35)]";
  }
  if (score >= 3.5) {
    return "bg-blue-500/55 border-blue-300/50 text-white";
  }
  if (score >= 2.5) {
    return "bg-indigo-500/30 border-indigo-400/35 text-indigo-100";
  }
  if (score >= 1.5) {
    return "bg-amber-500/30 border-amber-400/35 text-amber-100";
  }
  return "bg-rose-500/35 border-rose-400/40 text-rose-100";
}

function parseRatingGrid(grid) {
  return grid.map((row) =>
    row.map((cell) => {
      const trimmed = String(cell ?? "").trim();
      if (!trimmed) return null;
      const num = Number(trimmed);
      return Number.isFinite(num) ? num : NaN;
    })
  );
}

export default function RatingMatrixPanel({
  matrixData = null,
  targetUserId = null,
}) {
  const [viewMode, setViewMode] = useState("live");
  const [showAllColumns, setShowAllColumns] = useState(false);

  // Interactive sandbox state
  const [grid, setGrid] = useState(DEFAULT_GRID);
  const [sandboxRes, setSandboxRes] = useState(null);
  const [running, setRunning] = useState(false);
  const [sandboxError, setSandboxError] = useState("");

  const hasData = Boolean(
    matrixData && matrixData.users?.length > 0 && matrixData.movies?.length > 0
  );
  const allMovies = matrixData?.movies || [];
  const displayedCount = showAllColumns ? allMovies.length : Math.min(allMovies.length, 10);
  const displayedMovies = allMovies.slice(0, displayedCount);
  const users = matrixData?.users || [];
  const rows = matrixData?.matrix || [];

  const runSandbox = async (targetGrid = grid) => {
    setRunning(true);
    setSandboxError("");
    const parsed = parseRatingGrid(targetGrid);
    if (parsed.some((r) => r.some((v) => typeof v === "number" && Number.isNaN(v)))) {
      setSandboxError("Every cell must be blank (unrated) or a number between 1 and 5.");
      setRunning(false);
      return;
    }
    try {
      const res = await mathApi.runRatingMatrixExperiment({
        users: DEFAULT_USERS,
        movies: DEFAULT_MOVIES,
        matrix: parsed,
      });
      setSandboxRes(res);
    } catch (err) {
      setSandboxError(extractApiError(err, "Could not compute rating matrix."));
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runSandbox(DEFAULT_GRID);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <MathSectionCard
      id="rating-matrix"
      index={2}
      title="User-Item Rating Matrix Heatmap (R)"
      subtitle="Rows represent users, columns represent movies, and unobserved entries are preserved as ∅ (NaN) rather than zero-star ratings. Inspect live database ratings or test mean-centering on your own custom matrix."
      formula="R ∈ ℝᵐˣⁿ,  rᵢⱼ ∈ {1..5} ∪ {∅},  R_c[u,j] = rᵤⱼ − bᵤ"
      endpoint={
        viewMode === "live"
          ? "GET /api/v1/math/analysis → rating_matrix"
          : "POST /api/v1/math/experiments/rating-matrix"
      }
      hasLiveData={viewMode === "live" ? hasData : Boolean(sandboxRes)}
      statusLabel={
        viewMode === "live"
          ? hasData
            ? `Live ${users.length}×${allMovies.length} DB Matrix`
            : "Loading Rating Matrix..."
          : sandboxRes
            ? `Sandbox ${sandboxRes.shape[0]}×${sandboxRes.shape[1]} (${sandboxRes.sparsity_percent}% sparse)`
            : "Sandbox Ready"
      }
      schemaPreview={`{
  "shape": [m, n],
  "raw_matrix": [[5, null, 4], ...],
  "centered_matrix": [[0.5, 0.0, -0.5], ...],
  "sparsity_percent": number,
  "global_mean": number
}`}
    >
      <div className="space-y-5">
        <ExperimentPedagogyStrip
          purpose="Construct the sparse User–Movie matrix R, measure sparsity, and compute row-wise mean-centered deviations R_c without treating missing entries as 0 stars."
          cineMatchRole="Forms the core input matrix for Cosine Similarity, Matrix Factorization, Eigenvalue covariance analysis, and SVD collaborative filtering."
          dataMode={viewMode}
        />

        {/* Mode Switch */}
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
              Live DB Heatmap
            </button>
            <button
              type="button"
              onClick={() => setViewMode("sandbox")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "sandbox" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Calculator size={13} />
              Interactive Matrix Sandbox
            </button>
          </div>

          {viewMode === "live" && (
            <div className="flex items-center gap-2">
              {allMovies.length > 10 && (
                <button
                  type="button"
                  onClick={() => setShowAllColumns((prev) => !prev)}
                  className="rounded-xl px-3 py-1.5 text-xs font-medium border bg-white/[0.04] border-white/10 text-slate-300 hover:border-violet-400/40 hover:text-white transition cursor-pointer"
                >
                  {showAllColumns
                    ? "Compact (10 Columns)"
                    : `Show All ${allMovies.length} Movies`}
                </button>
              )}
              <Button to="/discover" variant="secondary" size="sm">
                <PlusCircle size={13} />
                Rate More Movies
              </Button>
            </div>
          )}
        </div>

        {viewMode === "live" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-mono text-slate-300">
                <Grid3X3 size={14} className="text-violet-400" />
                Observed: <strong className="text-white">{matrixData?.observed_count ?? 0}</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span className="font-mono text-slate-300">
                Sparsity:{" "}
                <strong className="text-violet-300">
                  {matrixData ? `${(matrixData.sparsity * 100).toFixed(1)}%` : "—"}
                </strong>
              </span>
              <span className="text-slate-600">|</span>
              <span className="font-mono text-slate-300">
                Global Mean μ:{" "}
                <strong className="text-blue-300">
                  {matrixData ? matrixData.global_mean.toFixed(2) : "—"}
                </strong>
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-[11px] text-slate-400">
                Non-cohort member names are anonymized for privacy.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
              <span>Heatmap Scale:</span>
              {[
                { label: "∅ Unrated", cls: getHeatmapCellStyle(null) },
                { label: "1★", cls: getHeatmapCellStyle(1) },
                { label: "2★", cls: getHeatmapCellStyle(2) },
                { label: "3★", cls: getHeatmapCellStyle(3) },
                { label: "4★", cls: getHeatmapCellStyle(4) },
                { label: "5★", cls: getHeatmapCellStyle(5) },
              ].map((item) => (
                <span
                  key={item.label}
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 ${item.cls}`}
                >
                  {item.label}
                </span>
              ))}
            </div>

            {hasData ? (
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#080912]">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.03]">
                      <th className="py-3 px-4 text-[11px] font-mono uppercase tracking-wider text-slate-400 sticky left-0 z-10 bg-[#0d0e1a] border-r border-white/10">
                        User \ Movie
                      </th>
                      {displayedMovies.map((movie, idx) => (
                        <th
                          key={movie.id}
                          className="py-3 px-2.5 text-center text-[11px] font-medium text-slate-300 max-w-[105px]"
                        >
                          <Link
                            to={`/movies/${movie.slug}`}
                            className="hover:text-violet-300 transition block truncate"
                            title={`${movie.title} (${movie.genre})`}
                          >
                            <span className="font-mono text-[10px] text-slate-500 block">
                              m{idx + 1}
                            </span>
                            {movie.title}
                          </Link>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] font-mono text-xs">
                    {users.map((u, rIdx) => {
                      const isTarget = u.id === targetUserId;
                      const rowVals = rows[rIdx] || [];
                      return (
                        <tr
                          key={u.id}
                          className={isTarget ? "bg-violet-500/[0.08]" : "hover:bg-white/[0.02]"}
                        >
                          <td
                            className={`py-3 px-4 font-sans text-xs sticky left-0 z-10 border-r border-white/10 whitespace-nowrap ${
                              isTarget
                                ? "bg-[#15122b] font-semibold text-white"
                                : "bg-[#0a0b15] text-slate-300"
                            }`}
                          >
                            <span className="font-mono text-[10px] text-violet-300 mr-2">
                              u{rIdx + 1}
                            </span>
                            {u.name}
                            {isTarget && (
                              <span className="ml-1.5 text-[10px] font-mono text-violet-300">
                                (Active)
                              </span>
                            )}
                          </td>
                          {displayedMovies.map((movie, cIdx) => {
                            const val = rowVals[cIdx];
                            return (
                              <td key={movie.id} className="py-2.5 px-2 text-center">
                                <span
                                  title={
                                    val !== null && val !== undefined
                                      ? `${u.name} rated ${movie.title}: ${val}/5`
                                      : `${u.name} has not rated ${movie.title}`
                                  }
                                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg font-semibold border transition-transform hover:scale-110 ${getHeatmapCellStyle(val)}`}
                                >
                                  {val !== null && val !== undefined ? val : "∅"}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-[#080912] p-8 text-center text-xs text-slate-400">
                No rating matrix data available yet. Ensure the FastAPI backend is reachable.
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#080912] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-300">
                  Edit ratings (<code className="font-mono text-violet-300">1–5</code>) or leave blank for missing (<code className="font-mono text-slate-400">∅</code>):
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setGrid(DEFAULT_GRID);
                      runSandbox(DEFAULT_GRID);
                    }}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    Reset Demo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sparse = [
                        ["5", "", "", ""],
                        ["", "", "", ""],
                        ["", "3", "", ""],
                        ["", "", "", ""],
                      ];
                      setGrid(sparse);
                      runSandbox(sparse);
                    }}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    Ultra-Sparse Edge Case
                  </button>
                  <Button size="sm" onClick={() => runSandbox(grid)} disabled={running}>
                    <Play size={13} className="fill-current" />
                    {running ? "Calculating..." : "Calculate Matrix"}
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-center border-collapse">
                  <thead>
                    <tr className="text-[11px] font-mono text-slate-400 border-b border-white/10">
                      <th className="py-2 px-3 text-left">User \ Movie</th>
                      {DEFAULT_MOVIES.map((m) => (
                        <th key={m} className="py-2 px-2">
                          {m}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {DEFAULT_USERS.map((u, rIdx) => (
                      <tr key={u}>
                        <td className="py-2 px-3 text-left text-xs font-medium text-slate-200">
                          {u}
                        </td>
                        {DEFAULT_MOVIES.map((m, cIdx) => (
                          <td key={m} className="py-1.5 px-2">
                            <input
                              aria-label={`${u} rating for ${m}`}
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

              {sandboxError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
                  {sandboxError}
                </div>
              )}
            </div>

            {sandboxRes && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Dimensions</p>
                    <p className="text-lg font-bold text-white">
                      {sandboxRes.shape[0]} &times; {sandboxRes.shape[1]}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Observed / Missing</p>
                    <p className="text-lg font-bold text-violet-300">
                      {sandboxRes.observed_count} / {sandboxRes.missing_count}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Sparsity</p>
                    <p className="text-lg font-bold text-blue-300">
                      {sandboxRes.sparsity_percent}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                    <p className="text-[10px] text-slate-400">Global Mean μ</p>
                    <p className="text-lg font-bold text-emerald-300">
                      {sandboxRes.global_mean.toFixed(2)}★
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <MatrixTablePreview
                    title="Raw Rating Matrix R (∅ = Unrated)"
                    shape={sandboxRes.shape}
                    matrix={sandboxRes.raw_matrix}
                    rowLabels={sandboxRes.users}
                    colLabels={sandboxRes.movies}
                    highlightNull
                  />
                  <MatrixTablePreview
                    title="Mean-Centered Matrix R_c = R − bᵤ"
                    shape={sandboxRes.shape}
                    matrix={sandboxRes.centered_matrix}
                    rowLabels={sandboxRes.users}
                    colLabels={sandboxRes.movies}
                    accentClass="text-blue-300"
                  />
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
