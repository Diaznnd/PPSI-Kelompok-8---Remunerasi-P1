import type { ReactNode } from "react"
import { CircleCheck, CircleMinus, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

// Type definition untuk status pengaduan
type StatusPengaduan = "Diajukan" | "Ditindaklanjuti" | "Diteruskan" | "Selesai"

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-xl border bg-card p-6 text-card-foreground shadow-xs", className)}>{children}</div>
}

export function IconBox({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-100/80 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <Icon className="size-5" />
    </div>
  )
}

export function PanelTitle({ icon, title, desc, right }: { icon: LucideIcon; title: string; desc?: string; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <IconBox icon={icon} />
        <div>
          <h2 className="font-semibold leading-tight">{title}</h2>
          {desc && <p className="text-xs text-muted-foreground">{desc}</p>}
        </div>
      </div>
      {right}
    </div>
  )
}

export function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold">{value}</p>
    </div>
  )
}

export function PageHeading({ title, desc, action }: { title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight break-words sm:text-2xl">{title}</h1>
        {desc && <p className="mt-1 text-sm break-words text-muted-foreground">{desc}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}

const warnaStatus: Record<StatusPengaduan, string> = {
  Diajukan: "border-sky-200 dark:border-sky-800/60 bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200",
  Ditindaklanjuti: "border-amber-200 dark:border-amber-800/60 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200",
  Diteruskan: "border-purple-200 dark:border-purple-800/60 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200",
  Selesai: "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200",
}

/** Label status pengaduan yang menyebut pelakunya. */
const labelStatusPengaduan: Record<StatusPengaduan, string> = {
  Diajukan: "Diajukan · Menunggu Kepegawaian",
  Ditindaklanjuti: "Ditindaklanjuti Kepegawaian",
  Diteruskan: "Diteruskan Kepegawaian",
  Selesai: "Selesai · Diputuskan Kepegawaian",
}

export function StatusBadge({ status }: { status: StatusPengaduan }) {
  return (
    <Badge variant="outline" className={cn("font-medium", warnaStatus[status])}>
      {labelStatusPengaduan[status] ?? status}
    </Badge>
  )
}

/**
 * Pembeda hasil pengaduan absensi yang sudah selesai: absensi benar-benar dikoreksi,
 * atau diselesaikan tanpa koreksi (mis. rekap sudah disetujui PJ Unit / pengaduan tidak diterima).
 * Tidak tampil untuk pengaduan yang masih diproses atau yang tidak menyangkut tanggal absensi.
 */
export function HasilPengaduanBadge({
  status,
  koreksiDiterapkan,
  adaTanggal,
  className,
}: {
  status?: string | null
  koreksiDiterapkan?: boolean | null
  adaTanggal: boolean
  className?: string
}) {
  if (!adaTanggal || !["selesai", "ditolak"].includes(String(status ?? "").toLowerCase())) return null
  return koreksiDiterapkan ? (
    <Badge
      variant="outline"
      className={cn("gap-1 border-emerald-300 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200", className)}
    >
      <CircleCheck className="size-3.5" /> Absensi dikoreksi
    </Badge>
  ) : (
    <Badge
      variant="outline"
      className={cn("gap-1 border-amber-300 bg-amber-50 font-semibold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200", className)}
    >
      <CircleMinus className="size-3.5" /> Tanpa koreksi
    </Badge>
  )
}
