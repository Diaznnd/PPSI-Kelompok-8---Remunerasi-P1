import { useEffect, useState } from "react"
import { CalendarDays, Clock } from "lucide-react"
import { getPeriodeSekarang, labelPencairan } from "@/lib/periode"

export function NavbarTimePhaseIndicator() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const hari = new Intl.DateTimeFormat("id-ID", { weekday: "long" }).format(now)
  const tanggal = now.getDate()
  const bulan = new Intl.DateTimeFormat("id-ID", { month: "long" }).format(now)
  const tahun = now.getFullYear()
  const jam = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(now)
    .replace(/\./g, ":")

  // Periode = bulan absensi yang diolah (bulan lalu); pencairan pada bulan berikutnya.
  const periode = getPeriodeSekarang()
  const pencairan = labelPencairan(periode.kode)

  return (
    <div className="flex min-w-0 items-center gap-2.5 text-xs">
      {/* Indikator Periode & Tanggal Lengkap */}
      <div
        className="flex min-w-0 items-center gap-2 rounded-lg border bg-muted/40 px-2.5 py-1.5 text-foreground sm:px-3"
        title={`Periode diolah (bulan absensi) ${periode.label} — pencairan ${pencairan}`}
      >
        <CalendarDays className="size-3.5 text-primary shrink-0" />
        <span className="shrink-0 whitespace-nowrap font-semibold text-primary">Periode {periode.label}</span>
        <span className="hidden min-w-0 truncate whitespace-nowrap text-muted-foreground md:inline">(cair {pencairan})</span>
        <span className="hidden text-muted-foreground lg:inline">•</span>
        <span className="hidden min-w-0 truncate whitespace-nowrap text-muted-foreground lg:inline">
          {hari}, {tanggal} {bulan} {tahun}
        </span>
      </div>

      {/* Jam Real-time */}
      <div className="hidden items-center gap-1.5 rounded-lg border bg-muted/40 px-2.5 py-1.5 font-mono text-foreground xl:flex">
        <Clock className="size-3.5 text-primary shrink-0" />
        <span>{jam} WIB</span>
      </div>
    </div>
  )
}
