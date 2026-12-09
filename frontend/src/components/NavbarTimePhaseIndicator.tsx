import { useEffect, useState } from "react"
import { CalendarDays, Clock } from "lucide-react"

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

  const periodeLabel = `${bulan} ${tahun}`

  return (
    <div className="flex flex-wrap items-center gap-2.5 text-xs">
      {/* Indikator Periode & Tanggal Lengkap */}
      <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-1.5 text-foreground">
        <CalendarDays className="size-3.5 text-primary shrink-0" />
        <span className="font-semibold text-primary">Periode {periodeLabel}</span>
        <span className="hidden text-muted-foreground sm:inline">•</span>
        <span className="hidden text-muted-foreground sm:inline">
          {hari}, {tanggal} {bulan} {tahun}
        </span>
      </div>

      {/* Jam Real-time */}
      <div className="hidden items-center gap-1.5 rounded-lg border bg-muted/40 px-2.5 py-1.5 font-mono text-foreground md:flex">
        <Clock className="size-3.5 text-primary shrink-0" />
        <span>{jam} WIB</span>
      </div>
    </div>
  )
}
