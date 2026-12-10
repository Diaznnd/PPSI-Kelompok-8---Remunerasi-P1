import { useMemo } from "react"
import { jamTercatat, labelStatusHarian, labelTanggalPanjang } from "@/lib/absensiHarian"
import { GAYA_PENANDA, GAYA_STATUS, gayaStatus, susunKalender, type HariKalender, type JenisPenanda, type PenandaHari } from "./kalender"
import { cn } from "@/lib/utils"

const NAMA_HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
const LEGENDA = ["H", "DL", "TD", "TL", "C", "I", "S", "A", "OFF"]

/**
 * Kalender absensi harian satu pegawai untuk satu bulan absensi.
 * Dipakai di halaman Rekap Absensi Pegawai dan Presensi Kepegawaian.
 */
export function KalenderAbsensi({
  bulanAbsensi,
  cells,
  tampilkanJam,
  tanggalDipilih,
  onPilih,
  bisaDipilih,
  penanda,
}: {
  bulanAbsensi: string
  cells: Record<string, string> | null | undefined
  /** Tampilkan jam IN/OUT (Tendik). */
  tampilkanJam: boolean
  tanggalDipilih?: string
  onPilih?: (hari: HariKalender) => void
  /** Batasi tanggal yang bisa diklik; default semua tanggal. */
  bisaDipilih?: (hari: HariKalender) => boolean
  /** Penanda titik pada tanggal tertentu (pengaduan, koreksi Kepegawaian). */
  penanda?: (tanggal: string) => PenandaHari[] | undefined
}) {
  const hari = useMemo(() => susunKalender(bulanAbsensi, cells), [bulanAbsensi, cells])
  const jenisTampil = useMemo(() => {
    const ada = new Set<JenisPenanda>()
    hari.forEach((k) => k && penanda?.(k.tanggal)?.forEach((p) => ada.add(p.jenis)))
    return (Object.keys(GAYA_PENANDA) as JenisPenanda[]).filter((j) => ada.has(j))
  }, [hari, penanda])

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-muted-foreground">
        {NAMA_HARI.map((h) => (
          <div key={h} className={h === "Sab" || h === "Min" ? "text-rose-500/80" : undefined}>
            {h}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {hari.map((k, idx) => {
          if (!k) return <div key={`pad-${idx}`} />
          const gaya = gayaStatus(k.kode)
          const jam = tampilkanJam ? jamTercatat(k.raw) : { masuk: "", pulang: "" }
          const tanda = penanda?.(k.tanggal) ?? []
          const dapatDiklik = !!onPilih && (bisaDipilih ? bisaDipilih(k) : true)
          return (
            <button
              key={k.tanggal}
              type="button"
              disabled={!dapatDiklik}
              onClick={dapatDiklik ? () => onPilih?.(k) : undefined}
              className={cn(
                "relative flex min-h-[68px] flex-col items-start gap-1 rounded-lg border p-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                gaya.sel,
                dapatDiklik ? "cursor-pointer hover:shadow-sm" : "cursor-default",
                k.tanggal === tanggalDipilih && "ring-2 ring-primary ring-offset-1 ring-offset-background"
              )}
              aria-label={[`${labelTanggalPanjang(k.tanggal)}: ${labelStatusHarian(k.kode)}`, ...tanda.map((t) => t.label)].join(". ")}
              title={[k.raw || labelStatusHarian(k.kode), ...tanda.map((t) => t.label)].join("\n")}
            >
              <span className={cn("text-xs font-semibold", k.akhirPekan && "text-muted-foreground")}>{k.hari}</span>
              {k.kode && (
                <span className={cn("rounded px-1.5 py-px text-[10px] font-bold leading-tight", gaya.chip)}>
                  {k.kode === "OFF" ? "Libur" : k.kode}
                </span>
              )}
              {jam.masuk && (
                <span className="hidden font-mono text-[9px] leading-tight text-muted-foreground sm:block">
                  {jam.masuk}
                  {jam.pulang ? `–${jam.pulang}` : ""}
                </span>
              )}
              {tanda.length > 0 && (
                <span className="absolute top-1.5 right-1.5 flex gap-0.5">
                  {tanda.map((t) => (
                    <span key={t.jenis} className={cn("size-2 rounded-full", GAYA_PENANDA[t.jenis].titik)} />
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t pt-3 text-[11px] text-muted-foreground">
        {LEGENDA.map((kode) => (
          <span key={kode} className="flex items-center gap-1.5">
            <span className={cn("rounded px-1 text-[9px] font-bold", GAYA_STATUS[kode].chip)}>{kode === "OFF" ? "Libur" : kode}</span>
            {labelStatusHarian(kode)}
          </span>
        ))}
        {jenisTampil.map((j) => (
          <span key={j} className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", GAYA_PENANDA[j].titik)} /> {GAYA_PENANDA[j].legenda}
          </span>
        ))}
      </div>
    </div>
  )
}
