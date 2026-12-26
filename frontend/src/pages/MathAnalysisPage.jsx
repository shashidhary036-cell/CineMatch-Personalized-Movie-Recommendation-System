import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, RefreshCw, Sigma, Sliders, Terminal } from "lucide-react";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PreferenceVectorsPanel from "../components/math/PreferenceVectorsPanel";
import RatingMatrixPanel from "../components/math/RatingMatrixPanel";
import CosineSimilarityPanel from "../components/math/CosineSimilarityPanel";
import MatrixFactorizationPanel from "../components/math/MatrixFactorizationPanel";
import EigenvalueAnalysisPanel from "../components/math/EigenvalueAnalysisPanel";
import SVDVisualizationPanel from "../components/math/SVDVisualizationPanel";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError, mathApi } from "../services/apiClient";

const MODULES = [
  { id: "all", label: "All Experiments (6)" },
  { id: "preference-vectors", label: "1. Preference Vectors" },
  { id: "rating-matrix", label: "2. Rating Matrix" },
  { id: "cosine-similarity", label: "3. Cosine Similarity" },
  { id: "matrix-factorization", label: "4. Matrix Factorization" },
  { id: "eigenvalue-analysis", label: "5. Eigenvalues" },
  { id: "svd-visualization", label: "6. SVD" },
];

export default function MathAnalysisPage() {
  const { user, mathRevision } = useCineMatch();

  const [activeModule, setActiveModule] = useState("all");
  const [latentFactors, setLatentFactors] = useState(4);
  const [regularization, setRegularization] = useState(0.05);
  const [normalization, setNormalization] = useState("mean-centered");
  const [eigenMode, setEigenMode] = useState("item_covariance");
  const [showRequestPreview, setShowRequestPreview] = useState(false);

  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestSeqRef = useRef(0);

  const fetchAnalysis = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await mathApi.getAnalysis({
        latent_factors: latentFactors,
        regularization,
        normalization,
        eigen_mode: eigenMode,
      });
      if (reqId === requestSeqRef.current) {
        setAnalysis(data);
      }
    } catch (err) {
      if (reqId === requestSeqRef.current) {
        setError(
          extractApiError(
            err,
            "Unable to compute mathematical analysis. Ensure the CineMatch FastAPI backend is reachable."
          )
        );
      }
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [latentFactors, regularization, normalization, eigenMode]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchAnalysis();
    }, 140);
    return () => window.clearTimeout(timer);
  }, [fetchAnalysis, mathRevision, user?.id]);

  const showSection = (id) => activeModule === "all" || activeModule === id;

  const requestConfigPreview = JSON.stringify(
    {
      endpoint: "GET /api/v1/math/analysis",
      sandbox_endpoints: "/api/v1/math/experiments/{preference-vectors|rating-matrix|cosine-similarity|matrix-factorization|eigenvalues|svd}",
      params: {
        latent_factors: latentFactors,
        regularization,
        normalization,
        eigen_mode: eigenMode,
      },
      target_user_id: analysis?.parameters?.target_user_id ?? user?.id ?? null,
    },
    null,
    2
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">
              <Sigma size={12} />
              Interactive Python Linear Algebra Lab
            </Badge>
            <Badge tone={analysis ? "emerald" : loading ? "blue" : "rose"}>
              <Activity size={12} />
              {analysis
                ? `Live DB (${analysis.rating_matrix.observed_count} Ratings · ${analysis.rating_matrix.movies.length} Movies) + 6 Interactive Sandboxes`
                : loading
                  ? "Computing in NumPy..."
                  : "Backend Unreachable"}
            </Badge>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Maths Lab &amp; Linear Algebra Analysis
          </h1>
          <p className="text-sm text-slate-400 max-w-3xl">
            Every calculation runs live in Python (NumPy, Pandas, Scikit-learn). Inspect real
            database matrices or switch any module into its isolated Interactive Sandbox to enter
            custom vectors &amp; matrices and verify step-by-step calculations.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={fetchAnalysis}
          disabled={loading}
          className="shrink-0"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          {loading ? "Recalculating..." : "Recalculate Live DB"}
        </Button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <span className="font-mono text-[11px] text-rose-300">GET /api/v1/math/analysis</span>
        </div>
      )}

      {/* Interactive Hyperparameter Bar */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5 border-violet-400/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/20 border border-violet-400/30 text-violet-300">
              <Sliders size={15} />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Live Hyperparameters &amp; Experiment Selector
              </h2>
              <p className="text-xs text-slate-400">
                Adjust global DB model parameters or pick any of the 6 interactive Linear Algebra experiments below.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRequestPreview((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/10 px-3 py-1.5 text-xs font-mono text-slate-300 hover:text-white hover:border-violet-400/40 transition cursor-pointer self-start sm:self-auto"
          >
            <Terminal size={13} />
            {showRequestPreview ? "Hide Request" : "Inspect API"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-[#090a14] border border-white/10 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="rank-k" className="font-medium text-slate-300">
                Latent Rank (k)
              </label>
              <span className="font-mono font-semibold text-violet-300">
                k = {latentFactors}
              </span>
            </div>
            <input
              id="rank-k"
              type="range"
              min={2}
              max={10}
              step={1}
              value={latentFactors}
              onChange={(e) => setLatentFactors(Number(e.target.value))}
              className="w-full h-2 rounded-full appearance-none bg-white/10 accent-violet-500 cursor-pointer"
            />
          </div>

          <div className="rounded-2xl bg-[#090a14] border border-white/10 p-4 space-y-2">
            <label htmlFor="lambda-select" className="block text-xs font-medium text-slate-300">
              Regularization (λ)
            </label>
            <select
              id="lambda-select"
              value={regularization}
              onChange={(e) => setRegularization(Number(e.target.value))}
              className="w-full rounded-xl border border-white/12 bg-[#121322] px-3 py-2 text-xs font-mono text-slate-200 focus:border-violet-400 focus:outline-none cursor-pointer"
            >
              <option value={0.01}>λ = 0.01 (Low penalty)</option>
              <option value={0.05}>λ = 0.05 (Balanced)</option>
              <option value={0.1}>λ = 0.10 (Moderate)</option>
              <option value={0.5}>λ = 0.50 (Strong L2)</option>
            </select>
          </div>

          <div className="rounded-2xl bg-[#090a14] border border-white/10 p-4 space-y-2">
            <p className="text-xs font-medium text-slate-300">Rating Normalization</p>
            <div className="grid grid-cols-2 gap-2">
              {["mean-centered", "raw-ratings"].map((mode) => {
                const active = normalization === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setNormalization(mode)}
                    className={`rounded-xl px-2.5 py-2 text-[11px] font-mono border transition cursor-pointer ${
                      active
                        ? "accent-gradient border-violet-300/40 text-white"
                        : "bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    {mode === "mean-centered" ? "Mean-Centered" : "Raw Scale"}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {showRequestPreview && (
          <div className="rounded-2xl bg-[#06070f] border border-white/10 p-4 space-y-1.5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Active Backend Query Parameters &amp; Sandbox Routes
            </p>
            <pre className="text-xs font-mono text-violet-200 overflow-x-auto">
              {requestConfigPreview}
            </pre>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {MODULES.map((mod) => {
            const active = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setActiveModule(mod.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium border transition cursor-pointer ${
                  active
                    ? "bg-violet-500/20 border-violet-400/50 text-white"
                    : "bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                {mod.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Six Complete Interactive Linear Algebra Modules */}
      <div className="space-y-7">
        {showSection("preference-vectors") && (
          <PreferenceVectorsPanel liveData={analysis?.preference_vector || null} />
        )}

        {showSection("rating-matrix") && (
          <RatingMatrixPanel
            matrixData={analysis?.rating_matrix || null}
            targetUserId={analysis?.parameters?.target_user_id ?? user?.id ?? null}
          />
        )}

        {showSection("cosine-similarity") && (
          <CosineSimilarityPanel
            normalization={normalization}
            similarityMatrixData={analysis?.user_similarity_matrix || null}
            cosineData={analysis?.cosine_similarity || null}
          />
        )}

        {showSection("matrix-factorization") && (
          <MatrixFactorizationPanel
            latentFactors={latentFactors}
            regularization={regularization}
            data={analysis?.matrix_factorization || null}
          />
        )}

        {showSection("eigenvalue-analysis") && (
          <EigenvalueAnalysisPanel
            latentFactors={latentFactors}
            eigenMode={eigenMode}
            onChangeEigenMode={setEigenMode}
            data={analysis?.eigen_analysis || null}
          />
        )}

        {showSection("svd-visualization") && (
          <SVDVisualizationPanel
            latentFactors={latentFactors}
            data={analysis?.svd || null}
          />
        )}
      </div>
    </div>
  );
}
