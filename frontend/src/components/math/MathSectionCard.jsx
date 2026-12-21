import { useState } from "react";
import { ChevronDown, ChevronUp, Code2 } from "lucide-react";
import Badge from "../ui/Badge";

export default function MathSectionCard({
  id,
  index,
  title,
  subtitle,
  formula,
  endpoint,
  statusLabel = "Awaiting Backend Engine",
  hasLiveData = false,
  schemaPreview,
  children,
}) {
  const [showSchema, setShowSchema] = useState(false);

  return (
    <section
      id={id}
      className="glass-panel rounded-3xl p-6 sm:p-7 space-y-6 border-white/10 scroll-mt-24"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-semibold text-violet-300 bg-violet-500/15 border border-violet-400/30 px-2 py-0.5 rounded-md">
              MODULE 0{index}
            </span>
            <Badge tone={hasLiveData ? "emerald" : "blue"}>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  hasLiveData ? "bg-emerald-400" : "bg-blue-400"
                }`}
              />
              {statusLabel}
            </Badge>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            {title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">{subtitle}</p>
        </div>

        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          <div className="rounded-xl bg-[#070811] border border-violet-400/25 px-3.5 py-2 font-mono text-xs sm:text-sm text-violet-200">
            {formula}
          </div>
          {endpoint && (
            <button
              type="button"
              onClick={() => setShowSchema((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 hover:text-violet-300 transition cursor-pointer"
            >
              <Code2 size={13} />
              <span>{endpoint}</span>
              {showSchema ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Expected API Contract */}
      {showSchema && schemaPreview && (
        <div className="rounded-2xl bg-[#06070f] border border-white/10 p-4 space-y-2">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Expected Backend Response Contract
          </p>
          <pre className="text-xs font-mono text-blue-200/90 overflow-x-auto leading-relaxed">
            {schemaPreview}
          </pre>
        </div>
      )}

      {/* Main Visualization Body */}
      <div>{children}</div>
    </section>
  );
}
