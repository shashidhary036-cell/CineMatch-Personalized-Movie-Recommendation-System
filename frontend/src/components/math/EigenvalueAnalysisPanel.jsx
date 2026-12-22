import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import MathSectionCard from "./MathSectionCard";

export default function EigenvalueAnalysisPanel({
  latentFactors = 4,
  eigenMode = "item_covariance",
  onChangeEigenMode,
  data = null,
}) {
  const spectrum = data?.spectrum || [];
  const interpretations = data?.interpretations || [];
  const hasData = spectrum.length > 0;

  return (
    <MathSectionCard
      id="eigenvalue-analysis"
      index={4}
      title="Eigenvalue & Eigenvector Spectral Analysis"
      subtitle="Diagonalizes the symmetric positive semi-definite covariance matrix via NumPy `eigh` to extract orthogonal taste axes and explain variance structure."
      formula={
        eigenMode === "user_covariance"
          ? "A = R_c R_cᵀ / (n-1),  A vᵢ = λᵢ vᵢ"
          : "A = R_cᵀ R_c / (m-1),  A vᵢ = λᵢ vᵢ"
      }
      endpoint="GET /api/v1/math/analysis → eigen_analysis"
      hasLiveData={hasData}
      statusLabel={
        hasData
          ? `Top-${latentFactors} Captures ${(data.top_k_variance * 100).toFixed(1)}% Variance`
          : "Computing Eigen-Spectrum..."
      }
      schemaPreview={`{
  "matrix_type": "${eigenMode}",
  "trace": number,
  "leading_eigenvalue": number,
  "top_k_variance": number,
  "max_eigen_residual": number,
  "spectrum": [{ "component": "λ1", "eigenvalue": number, "explained_variance_ratio": number }],
  "interpretations": [{ "component_index": 1, "summary": "..." }]
}`}
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-blue-400/20 bg-blue-500/[0.07] px-3.5 py-2.5 text-[11px] text-blue-100/90 leading-relaxed">
          <span className="font-semibold text-blue-200">Role in CineMatch (Spectral Diagnostic):</span>{" "}
          Eigenvalues &amp; eigenvectors analyze variance directions of the rating covariance matrix
          (linked mathematically to SVD via <code className="font-mono text-violet-200">σᵢ² = (m−1)λᵢ</code>).
          They serve as an analytical &amp; educational demonstration rather than a separate direct recommendation weight.
        </div>

        {/* Symmetric Matrix Mode Toggle */}
        {onChangeEigenMode && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">Symmetric Matrix Basis:</span>
            <div className="inline-flex rounded-xl border border-white/10 bg-[#090a14] p-1 gap-1">
              {[
                { id: "item_covariance", label: "Item Covariance (Rᶜᵀ Rᶜ)" },
                { id: "user_covariance", label: "User Covariance (Rᶜ Rᶜᵀ)" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeEigenMode(opt.id)}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-mono transition cursor-pointer ${
                    eigenMode === opt.id
                      ? "accent-gradient text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Scree Chart + Diagnostics */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#080912] p-5 min-h-[260px]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-slate-300">
                Live Eigenvalue Scree Spectrum (λ₁ ≥ λ₂ ≥ ... ≥ λₙ)
              </span>
              <span className="font-mono text-[11px] text-violet-300">
                Top-k Cutoff: k = {latentFactors}
              </span>
            </div>

            <div className="h-[210px]">
              {hasData ? (
                <ResponsiveContainer width="100%" height={210}>
                  <AreaChart
                    data={spectrum}
                    margin={{ top: 10, right: 16, left: -12, bottom: 5 }}
                  >
                    <defs>
                      <linearGradient id="eigenGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.5} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.04} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis
                      dataKey="component"
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
                    <YAxis stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                    <Tooltip
                      formatter={(val, _name, item) => [
                        `${Number(val).toFixed(4)} (${(item.payload.explained_variance_ratio * 100).toFixed(1)}% var)`,
                        item.payload.component,
                      ]}
                      contentStyle={{
                        backgroundColor: "#0f101d",
                        borderColor: "rgba(139,92,246,0.4)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="eigenvalue"
                      stroke="#a78bfa"
                      strokeWidth={2.5}
                      fill="url(#eigenGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Loading live spectral decomposition...
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#090a14] p-5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              Spectral Diagnostics
            </p>
            <div className="space-y-2.5">
              {[
                {
                  label: "Leading Eigenvalue (λ₁)",
                  value: data ? data.leading_eigenvalue.toFixed(4) : "—",
                },
                {
                  label: "Trace tr(A) = Σ λᵢ",
                  value: data ? data.trace.toFixed(4) : "—",
                },
                {
                  label: `Top-${latentFactors} Variance`,
                  value: data ? `${(data.top_k_variance * 100).toFixed(1)}%` : "—",
                },
                {
                  label: "Condition Number",
                  value:
                    data?.condition_number !== null && data?.condition_number !== undefined
                      ? data.condition_number.toFixed(2)
                      : "—",
                },
                {
                  label: "Max ‖Av - λv‖ Residual",
                  value: data ? data.max_eigen_residual.toExponential(1) : "—",
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="flex items-center justify-between rounded-xl bg-white/[0.03] border border-white/[0.07] px-3.5 py-2 text-xs"
                >
                  <span className="text-slate-400">{metric.label}</span>
                  <span className="font-mono text-slate-100">{metric.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Real Principal Component Interpretations */}
        {interpretations.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
              What the Resulting Eigenvector Components Represent
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {interpretations.slice(0, 4).map((comp) => (
                <div
                  key={comp.component_index}
                  className="rounded-2xl border border-white/10 bg-[#090a14] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-violet-300">
                      Eigenvector v{comp.component_index} (λ = {comp.eigenvalue.toFixed(3)})
                    </span>
                    <span className="font-mono text-blue-300">
                      {(comp.explained_variance_ratio * 100).toFixed(1)}% variance
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{comp.summary}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </MathSectionCard>
  );
}
