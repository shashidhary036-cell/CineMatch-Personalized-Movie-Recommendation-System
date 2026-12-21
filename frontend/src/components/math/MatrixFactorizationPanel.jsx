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

export default function MatrixFactorizationPanel({
  latentFactors = 4,
  regularization = 0.05,
  data = null,
}) {
  const lossHistory = data?.loss_history || [];
  const hasData = lossHistory.length > 0;
  const userShape = data?.user_factors_shape || [0, latentFactors];
  const itemShape = data?.item_factors_shape || [0, latentFactors];
  const topPredictions = data?.top_predicted_movies || [];

  return (
    <MathSectionCard
      id="matrix-factorization"
      index={3}
      title="Matrix Factorization Results (R ≈ μ + bᵤ + bᵢ + P · Qᵀ)"
      subtitle="Regularized SGD Matrix Factorization trained live over observed SQLite ratings, discovering latent user and movie embeddings while minimizing L2-penalized RMSE."
      formula={`min Σ (rᵢⱼ - r̂ᵢⱼ)² + λ(‖pᵢ‖² + ‖qⱼ‖²),  k = ${latentFactors}, λ = ${regularization}`}
      endpoint="GET /api/v1/math/analysis → matrix_factorization"
      hasLiveData={hasData}
      statusLabel={
        hasData
          ? `Converged · RMSE ${data.rmse.toFixed(4)}`
          : "Computing Matrix Factorization..."
      }
      schemaPreview={`{
  "latent_factors": ${latentFactors},
  "regularization": ${regularization},
  "epochs": 120,
  "rmse": number,
  "user_factors_shape": [m, k],
  "item_factors_shape": [n, k],
  "loss_history": [{ "epoch": number, "rmse": number }]
}`}
    >
      <div className="space-y-5">
        {/* Live Dimension Architecture & Key Metrics */}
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
              <p className="text-[10px] text-slate-500 mt-0.5">SQLite Matrix</p>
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

        {/* Convergence Chart + Top MF Predictions */}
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
                  <LineChart
                    data={lossHistory}
                    margin={{ top: 10, right: 16, left: -10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis
                      dataKey="epoch"
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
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
    </MathSectionCard>
  );
}
