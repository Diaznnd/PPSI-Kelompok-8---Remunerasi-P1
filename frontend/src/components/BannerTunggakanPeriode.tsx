import { useState } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, History } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export type PihakTunggakan = "kepegawaian" | "pj_unit" | "bendahara" | "verifikator" | "upt_remunerasi"

export interface TunggakanPeriode {
  periode: string
  periode_label: string
  unit_id: number
  unit: string
  tahap: string
  pihak: PihakTunggakan
  pihak_label: string
  status: string
}

/** Halaman tujuan bila tunggakan menjadi tanggung jawab peran yang sedang login. */
function tautan(t: TunggakanPeriode): string | null {
  switch (t.pihak) {
    case "bendahara":
      return t.status === "belum_dihitung" ? "/bendahara/perhitungan" : `/bendahara/perhitungan/hasil?periode=${t.periode}`
    case "kepegawaian":
      return "/kepegawaian/presensi"
    case "pj_unit":
      return "/pj-unit/approval-presensi"
    case "verifikator":
      return "/verifikator/pengajuan"
    case "upt_remunerasi":
      return "/upt-remunerasi/hitung"
    default:
      return null
  }
}

const BATAS_AWAL = 4

/**
 * Penanda proses periode lampau (bulan absensi sebelum periode yang sedang diolah) yang belum tuntas.
 * Baris milik peran yang sedang login ditonjolkan dan diberi tautan tindak lanjut.
 */
export function BannerTunggakanPeriode({
  tunggakan,
  peran,
  tampilkanUnit = false,
}: {
  tunggakan?: TunggakanPeriode[] | null
  peran: PihakTunggakan
  tampilkanUnit?: boolean
}) {
  const [semua, setSemua] = useState(false)
  const daftar = tunggakan ?? []
  if (daftar.length === 0) return null

  // Yang perlu ditindaklanjuti peran ini lebih dulu, lalu terlama.
  const urut = [...daftar].sort((a, b) => Number(b.pihak === peran) - Number(a.pihak === peran) || a.periode.localeCompare(b.periode))
  const milikSaya = daftar.filter((t) => t.pihak === peran).length
  const tampil = semua ? urut : urut.slice(0, BATAS_AWAL)
  const periodeUnik = [...new Set(daftar.map((t) => t.periode_label))]

  return (
    <div className="rounded-xl border border-orange-300 bg-orange-50/80 p-4 shadow-xs dark:border-orange-900/60 dark:bg-orange-950/30">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-orange-100 p-2 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
          <History className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-orange-950 dark:text-orange-100">
            Proses periode sebelumnya belum selesai
          </p>
          <p className="text-xs text-orange-900/80 dark:text-orange-200/80">
            {daftar.length} proses tertunda pada {periodeUnik.join(", ")}
            {milikSaya > 0 ? <> · <strong>{milikSaya} perlu tindakan Anda</strong></> : " · menunggu pihak lain"}
          </p>

          <ul className="mt-3 divide-y divide-orange-200/70 overflow-hidden rounded-lg border border-orange-200/80 bg-white/70 dark:divide-orange-900/40 dark:border-orange-900/50 dark:bg-background/40">
            {tampil.map((t) => {
              const milik = t.pihak === peran
              const ke = milik ? tautan(t) : null
              return (
                <li
                  key={`${t.unit_id}-${t.periode}-${t.status}`}
                  className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs", milik && "bg-orange-100/60 dark:bg-orange-900/20")}
                >
                  <span className="w-28 shrink-0 font-semibold">{t.periode_label}</span>
                  <span className="min-w-0 flex-1">
                    {tampilkanUnit && <span className="font-medium">{t.unit} · </span>}
                    {t.tahap}
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px] font-normal",
                      milik
                        ? "border-orange-400 bg-orange-200/60 text-orange-900 dark:border-orange-700 dark:bg-orange-900/40 dark:text-orange-100"
                        : "text-muted-foreground"
                    )}
                  >
                    {milik ? "Tindakan Anda" : t.pihak_label}
                  </Badge>
                  {ke && (
                    <Link to={ke} className="flex items-center gap-1 font-medium text-orange-800 hover:underline dark:text-orange-200">
                      Buka <ArrowRight className="size-3" />
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>

          {urut.length > BATAS_AWAL && (
            <button
              type="button"
              onClick={() => setSemua((s) => !s)}
              className="mt-2 text-xs font-medium text-orange-800 hover:underline dark:text-orange-200"
            >
              {semua ? "Tampilkan lebih sedikit" : `Tampilkan ${urut.length - BATAS_AWAL} lainnya`}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
