interface ApprovalStampProps {
  approved?: boolean
  label?: string
  actor?: string | null
  timestamp?: string | null
  compact?: boolean
}

export function ApprovalStamp({
  approved = true,
  label,
  actor,
  timestamp,
  compact = false,
}: ApprovalStampProps) {
  const statusLabel = label || (approved ? "DISETUJUI & DISAHKAN" : "MENUNGGU PENGESAHAN")

  if (!approved) {
    return (
      <div className="my-2.5 flex items-center justify-center rounded border border-dashed border-amber-400 bg-amber-50/70 px-3 py-2 font-sans text-xs text-amber-800">
        [{statusLabel}]
      </div>
    )
  }

  return (
    <div
      className={`my-2.5 flex items-center gap-2.5 rounded border-[1.5px] border-emerald-700 bg-emerald-50/90 text-left font-sans text-emerald-900 [print-color-adjust:exact] [-webkit-print-color-adjust:exact] ${
        compact ? "px-2.5 py-1.5" : "px-3 py-2"
      }`}
    >
      <img
        src="/LOGO UNAND.svg"
        alt="Logo UNAND"
        className={`${compact ? "size-7" : "size-8"} shrink-0 object-contain`}
      />
      <div className="min-w-0 leading-tight">
        <p className={`${compact ? "text-[10px]" : "text-xs"} font-bold tracking-wide`}>
          ✓ {statusLabel}
        </p>
        {actor && (
          <p className={`${compact ? "text-[9px]" : "text-[11px]"} mt-0.5 truncate`}>{actor}</p>
        )}
        {timestamp && (
          <p className={`${compact ? "text-[9px]" : "text-[10px]"} mt-0.5 opacity-90`}>{timestamp}</p>
        )}
      </div>
    </div>
  )
}
