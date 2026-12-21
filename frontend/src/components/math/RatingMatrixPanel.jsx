import { useState } from "react";
import { Grid3X3, PlusCircle } from "lucide-react";
import { Link } from "react-router-dom";
import MathSectionCard from "./MathSectionCard";
import Button from "../ui/Button";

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

export default function RatingMatrixPanel({
  matrixData = null,
  targetUserId = null,
}) {
  const [showAllColumns, setShowAllColumns] = useState(false);

  const hasData = Boolean(matrixData && matrixData.users?.length > 0 && matrixData.movies?.length > 0);
  const allMovies = matrixData?.movies || [];
  const displayedCount = showAllColumns ? allMovies.length : Math.min(allMovies.length, 10);
  const displayedMovies = allMovies.slice(0, displayedCount);
  const users = matrixData?.users || [];
  const rows = matrixData?.matrix || [];

  return (
    <MathSectionCard
      id="rating-matrix"
      index={1}
      title="User-Item Rating Matrix Heatmap (R)"
      subtitle="Live heatmap generated from actual SQLite Users, Movies, and Ratings tables. Rows represent users, columns represent movies, and unobserved entries are preserved as ∅ (NaN)."
      formula="R ∈ ℝᵐˣⁿ,  rᵢⱼ ∈ {1, 2, 3, 4, 5} ∪ {∅}"
      endpoint="GET /api/v1/math/analysis → rating_matrix"
      hasLiveData={hasData}
      statusLabel={
        hasData
          ? `Live ${users.length}×${allMovies.length} SQLite Matrix`
          : "Loading SQLite Matrix..."
      }
      schemaPreview={`{
  "users": [{ "id": 1, "name": "...", "handle": "..." }],
  "movies": [{ "id": 1, "slug": "...", "title": "...", "genre": "..." }],
  "matrix": [[5, null, 4, ...], ...],
  "sparsity": number,
  "observed_count": number,
  "global_mean": number
}`}
    >
      <div className="space-y-4">
        {/* Summary & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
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
          </div>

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
        </div>

        {/* Heatmap Legend */}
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

        {/* Heatmap Table */}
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
            No rating matrix data available yet. Ensure FastAPI is running on port 8000.
          </div>
        )}
      </div>
    </MathSectionCard>
  );
}
