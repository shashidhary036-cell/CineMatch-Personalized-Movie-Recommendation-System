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

function getSimilarityHeatColor(val) {
  if (val >= 0.75) return "bg-violet-500/75 text-white border-violet-300/60";
  if (val >= 0.4) return "bg-blue-500/55 text-white border-blue-300/50";
  if (val > 0.05) return "bg-indigo-500/25 text-indigo-100 border-indigo-400/30";
  if (val >= -0.05) return "bg-white/[0.04] text-slate-400 border-white/10";
  if (val >= -0.45) return "bg-amber-500/25 text-amber-200 border-amber-400/30";
  return "bg-rose-500/45 text-rose-100 border-rose-400/45";
}

export default function CosineSimilarityPanel({
  normalization = "mean-centered",
  similarityMatrixData = null,
  cosineData = null,
}) {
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

  return (
    <MathSectionCard
      id="cosine-similarity"
      index={2}
      title="User Similarity Matrix & Cosine Similarity Scores"
      subtitle={`Exact pairwise cosine similarity computed over SQLite ratings (${normalization}). Displays both the full m × m User Similarity Matrix and nearest-neighbor cosine scores for ${cosineData?.target_user_name || "the active user"}.`}
      formula="cos(u, v) = (u · v) / (‖u‖₂ · ‖v‖₂) ∈ [-1, 1]"
      endpoint="GET /api/v1/math/analysis → user_similarity_matrix, cosine_similarity"
      hasLiveData={hasMatrix}
      statusLabel={
        hasMatrix
          ? `Live ${users.length}×${users.length} Similarity Matrix`
          : "Loading Similarity Scores..."
      }
      schemaPreview={`{
  "user_similarity_matrix": { "users": [...], "matrix": [[1.0, 0.61, ...], ...] },
  "cosine_similarity": {
    "target_user_name": "...",
    "neighbors": [{ "name": "...", "similarity": number, "co_rated_movies": number }]
  }
}`}
    >
      <div className="space-y-6">
        {/* 1. Full m x m User-User Similarity Matrix Heatmap */}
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

        {/* 2. Target User Cosine Similarity Bar Chart + Neighbor Breakdown */}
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
                  <BarChart
                    data={chartData}
                    margin={{ top: 10, right: 16, left: -12, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis
                      dataKey="label"
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
                    <YAxis
                      domain={[-1, 1]}
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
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
                        <Cell
                          key={idx}
                          fill={entry.similarity >= 0 ? "#8b5cf6" : "#f43f5e"}
                        />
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
    </MathSectionCard>
  );
}
