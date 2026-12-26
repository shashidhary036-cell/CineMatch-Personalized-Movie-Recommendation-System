export function MatrixTablePreview({
  title,
  shape,
  matrix,
  rowLabels = null,
  colLabels = null,
  highlightNull = false,
  accentClass = "text-violet-300",
}) {
  if (!Array.isArray(matrix) || matrix.length === 0) return null;
  const cols = matrix[0]?.length || 0;

  return (
    <div className="rounded-2xl border border-white/10 bg-[#070812] p-3.5 space-y-2 overflow-hidden">
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
        <span className={`font-semibold ${accentClass}`}>{title}</span>
        {shape && (
          <span className="text-slate-400">
            {shape[0]} &times; {shape[1]}
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-center border-collapse font-mono text-[11px]">
          {colLabels && (
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                {rowLabels && <th className="py-1.5 px-2 text-left" />}
                {colLabels.slice(0, cols).map((label, idx) => (
                  <th key={idx} className="py-1.5 px-2 font-medium truncate max-w-[85px]">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody className="divide-y divide-white/[0.05]">
            {matrix.map((row, rIdx) => (
              <tr key={rIdx}>
                {rowLabels && (
                  <td className="py-1.5 px-2 text-left text-slate-400 font-sans text-[11px] whitespace-nowrap">
                    {rowLabels[rIdx] ?? `r${rIdx + 1}`}
                  </td>
                )}
                {row.map((val, cIdx) => {
                  const isMissing = val === null || val === undefined;
                  return (
                    <td
                      key={cIdx}
                      className={`py-1.5 px-2 whitespace-nowrap ${
                        isMissing
                          ? highlightNull
                            ? "text-slate-600"
                            : "text-slate-500"
                          : "text-slate-100"
                      }`}
                    >
                      {isMissing
                        ? "∅"
                        : typeof val === "number"
                          ? Number(val).toFixed(2)
                          : String(val)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ExperimentPedagogyStrip({ purpose, cineMatchRole, dataMode = "live" }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
      <div className="rounded-xl border border-white/10 bg-[#090a15] px-4 py-3 space-y-1">
        <p className="text-[10px] font-mono uppercase tracking-wider text-violet-300">
          Purpose of This Experiment
        </p>
        <p className="text-slate-300 leading-relaxed">{purpose}</p>
      </div>
      <div className="rounded-xl border border-blue-400/20 bg-blue-500/[0.06] px-4 py-3 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-mono uppercase tracking-wider text-blue-300">
            Real-World Role in CineMatch
          </p>
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-md border ${
              dataMode === "sandbox"
                ? "border-amber-400/35 bg-amber-500/15 text-amber-200"
                : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
            }`}
          >
            {dataMode === "sandbox" ? "Isolated Sandbox Demo" : "Live CineMatch DB"}
          </span>
        </div>
        <p className="text-slate-300 leading-relaxed">{cineMatchRole}</p>
      </div>
    </div>
  );
}

export function StepByStepBlock({ steps = [], interpretation = "" }) {
  if (!steps.length && !interpretation) return null;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {steps.length > 0 && (
        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#070812] p-4 space-y-2">
          <p className="text-[11px] font-mono uppercase tracking-wider text-violet-300">
            Step-by-Step Python / NumPy Calculation
          </p>
          <ol className="space-y-1.5 text-xs font-mono text-slate-200 leading-relaxed">
            {steps.map((step, idx) => (
              <li key={idx} className="rounded-lg bg-white/[0.02] px-2.5 py-1.5 border border-white/[0.05]">
                {step}
              </li>
            ))}
          </ol>
        </div>
      )}
      {interpretation && (
        <div className="lg:col-span-5 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4 space-y-2">
          <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
            Plain-English Explanation
          </p>
          <p className="text-xs text-slate-200 leading-relaxed">{interpretation}</p>
        </div>
      )}
    </div>
  );
}
