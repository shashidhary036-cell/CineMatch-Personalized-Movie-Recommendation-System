import { useEffect, useState } from "react";
import { Calculator, Play, Sparkles } from "lucide-react";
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
import {
  ExperimentPedagogyStrip,
  MatrixTablePreview,
  StepByStepBlock,
} from "./MatrixTablePreview";
import Button from "../ui/Button";
import { extractApiError, mathApi } from "../../services/apiClient";

const EIGEN_PRESETS = [
  {
    label: "3×3 Symmetric Covariance",
    text: "2.5, 1.2, 0.4\n1.2, 1.8, 0.3\n0.4, 0.3, 0.9",
  },
  {
    label: "2×2 Symmetric",
    text: "4, 2\n2, 1",
  },
  {
    label: "3×3 Diagonal",
    text: "5, 0, 0\n0, 3, 0\n0, 0, 1",
  },
  {
    label: "2×2 Rotation (Non-Symmetric)",
    text: "0, -1\n1, 0",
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

export default function EigenvalueAnalysisPanel({
  latentFactors = 4,
  eigenMode = "item_covariance",
  onChangeEigenMode,
  data = null,
}) {
  const [viewMode, setViewMode] = useState("sandbox");
  const [matrixText, setMatrixText] = useState(EIGEN_PRESETS[0].text);
  const [sandboxRes, setSandboxRes] = useState(null);
  const [running, setRunning] = useState(false);
  const [sandboxErr, setSandboxErr] = useState("");

  const spectrum = data?.spectrum || [];
  const interpretations = data?.interpretations || [];
  const hasData = spectrum.length > 0;

  const runSandbox = async (rawText = matrixText) => {
    setRunning(true);
    setSandboxErr("");
    const parsed = parseMatrixText(rawText);
    if (!parsed) {
      setSandboxErr("Enter a valid square matrix with comma-separated finite numbers (one row per line).");
      setRunning(false);
      return;
    }
    try {
      const res = await mathApi.runEigenvalueExperiment({ matrix: parsed });
      setSandboxRes(res);
    } catch (err) {
      setSandboxErr(extractApiError(err, "Eigenvalue computation failed."));
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runSandbox(EIGEN_PRESETS[0].text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <MathSectionCard
      id="eigenvalue-analysis"
      index={5}
      title="Eigenvalues & Eigenvectors (Av = λv)"
      subtitle="Verify Av = λv on any square matrix using NumPy (with residual error ‖Av − λv‖₂) or inspect the live covariance spectrum of CineMatch's rating matrix."
      formula={
        viewMode === "sandbox"
          ? "A vᵢ = λᵢ vᵢ,   det(A − λI) = 0,   ‖A vᵢ − λᵢ vᵢ‖₂ ≈ 0"
          : eigenMode === "user_covariance"
            ? "A = R_c R_cᵀ / (n-1),  A vᵢ = λᵢ vᵢ"
            : "A = R_cᵀ R_c / (m-1),  A vᵢ = λᵢ vᵢ"
      }
      endpoint={
        viewMode === "sandbox"
          ? "POST /api/v1/math/experiments/eigenvalues"
          : "GET /api/v1/math/analysis → eigen_analysis"
      }
      hasLiveData={viewMode === "sandbox" ? Boolean(sandboxRes) : hasData}
      statusLabel={
        viewMode === "sandbox"
          ? sandboxRes
            ? `Verified · Max Residual ${Number(sandboxRes.max_verification_error).toExponential(1)}`
            : "Ready"
          : hasData
            ? `Top-${latentFactors} Captures ${(data.top_k_variance * 100).toFixed(1)}% Variance`
            : "Computing Eigen-Spectrum..."
      }
      schemaPreview={`{
  "original_matrix": [[2.5, 1.2, 0.4], ...],
  "is_symmetric": true,
  "trace": number,
  "max_verification_error": number,
  "eigenpairs": [{ "eigenvalue_display": "...", "eigenvector": [...], "Av": [...], "lambda_v": [...] }]
}`}
    >
      <div className="space-y-5">
        <ExperimentPedagogyStrip
          purpose="Compute eigenvalues λ and eigenvectors v of a square matrix A using NumPy and directly verify Av = λv along with trace and determinant identities."
          cineMatchRole="Acts as an honest spectral variance diagnostic (linked to SVD via σᵢ² = (m−1)λᵢ) rather than a direct ranking weight in recommendation scores."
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
              Interactive Av = λv Verifier
            </button>
            <button
              type="button"
              onClick={() => setViewMode("live")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "live" ? "accent-gradient text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Sparkles size={13} />
              Live DB Covariance Spectrum
            </button>
          </div>

          {viewMode === "sandbox" && (
            <div className="flex flex-wrap gap-1.5">
              {EIGEN_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setMatrixText(preset.text);
                    runSandbox(preset.text);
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
            <div className="rounded-2xl border border-white/10 bg-[#080912] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="eigen-matrix-input" className="text-xs font-mono text-violet-300">
                  Square Matrix A (2×2 up to 8×8, one row per line)
                </label>
                <Button size="sm" onClick={() => runSandbox(matrixText)} disabled={running}>
                  <Play size={13} className="fill-current" />
                  {running ? "Solving..." : "Compute & Verify Av = λv"}
                </Button>
              </div>
              <textarea
                id="eigen-matrix-input"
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
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5">
                    <MatrixTablePreview
                      title={`Input Square Matrix A (${sandboxRes.is_symmetric ? "Symmetric" : "Non-Symmetric"})`}
                      shape={sandboxRes.shape}
                      matrix={sandboxRes.original_matrix}
                    />
                  </div>
                  <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono text-xs">
                    <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                      <p className="text-[10px] text-slate-400">Trace tr(A) / Σλᵢ</p>
                      <p className="text-sm font-bold text-white mt-0.5">
                        {sandboxRes.trace.toFixed(3)} / {sandboxRes.eigenvalue_sum.toFixed(3)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#090a14] p-3">
                      <p className="text-[10px] text-slate-400">det(A) / Πλᵢ</p>
                      <p className="text-sm font-bold text-blue-300 mt-0.5">
                        {sandboxRes.determinant.toFixed(3)} / {sandboxRes.eigenvalue_product.toFixed(3)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3">
                      <p className="text-[10px] text-emerald-200">Max ‖Av − λv‖₂</p>
                      <p className="text-sm font-bold text-white mt-0.5">
                        {Number(sandboxRes.max_verification_error).toExponential(2)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Per-Eigenpair Verification Table */}
                <div className="rounded-2xl border border-white/10 bg-[#070812] p-4 overflow-x-auto">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-violet-300 mb-2.5">
                    Eigenpairs &amp; Direct Verification of A vᵢ = λᵢ vᵢ
                  </p>
                  <table className="w-full text-left font-mono text-xs border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-2 px-2.5">Pair</th>
                        <th className="py-2 px-2.5">Eigenvalue λᵢ</th>
                        <th className="py-2 px-2.5">Eigenvector vᵢ</th>
                        <th className="py-2 px-2.5">A · vᵢ</th>
                        <th className="py-2 px-2.5">λᵢ · vᵢ</th>
                        <th className="py-2 px-2.5">Error ‖Av−λv‖₂</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {sandboxRes.eigenpairs.map((pair) => (
                        <tr key={pair.index}>
                          <td className="py-2 px-2.5 text-violet-300">#{pair.index}</td>
                          <td className="py-2 px-2.5 font-bold text-white">
                            {pair.eigenvalue_display}
                            {pair.explained_variance_ratio !== null && (
                              <span className="block text-[10px] font-normal text-blue-300">
                                {(pair.explained_variance_ratio * 100).toFixed(1)}% var
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-slate-200">[{pair.eigenvector.join(", ")}]</td>
                          <td className="py-2 px-2.5 text-emerald-200">[{pair.Av.join(", ")}]</td>
                          <td className="py-2 px-2.5 text-blue-200">[{pair.lambda_v.join(", ")}]</td>
                          <td className="py-2 px-2.5 text-emerald-300">
                            {Number(pair.verification_error).toExponential(2)}
                          </td>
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
        ) : (
          <div className="space-y-5">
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
                      <AreaChart data={spectrum} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                        <defs>
                          <linearGradient id="eigenGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.04} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="component" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 11 }} />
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
                    { label: "Leading Eigenvalue (λ₁)", value: data ? data.leading_eigenvalue.toFixed(4) : "—" },
                    { label: "Trace tr(A) = Σ λᵢ", value: data ? data.trace.toFixed(4) : "—" },
                    { label: `Top-${latentFactors} Variance`, value: data ? `${(data.top_k_variance * 100).toFixed(1)}%` : "—" },
                    {
                      label: "Condition Number",
                      value:
                        data?.condition_number !== null && data?.condition_number !== undefined
                          ? data.condition_number.toFixed(2)
                          : "—",
                    },
                    { label: "Max ‖Av - λv‖ Residual", value: data ? data.max_eigen_residual.toExponential(1) : "—" },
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
        )}
      </div>
    </MathSectionCard>
  );
}
