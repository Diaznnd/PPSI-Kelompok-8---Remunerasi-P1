import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { CheckCircle2, ChevronRight, Clock, GitCompareArrows, Users, Wallet, CalendarDays, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { PageHeading, Panel, PanelTitle } from "@/components/pegawai/shared"
import { Stepper } from "@/components/bendahara/Stepper"
import { useAuth } from "@/context/AuthContext"
import { rupiah } from "@/lib/format"
import { getPeriodeSekarang } from "@/lib/periode"
import { pjUnitService } from "@/services/pjUnitService"
import { cn } from "@/lib/utils"
import { BannerTunggakanPeriode } from "@/components/BannerTunggakanPeriode"

const Tahap = ({ desk, status, warna }: { desk: string; status: string; warna: string }) => (
  <>
    <span className="max-w-40 text-[11px] text-muted-foreground">{desk}</span>
    <Badge variant="outline" className={cn("text-[10px]", warna)}>{status}</Badge>
  </>
)

export default function BerandaPjUnitPage() {
  const { akun } = useAuth()
  const [dash, setDash] = useState<any | null>(null)

  useEffect(() => {
    pjUnitService.getDashboard().then((res) => setDash(res)).catch(() => {})
  }, [])

  const periodeAktif = getPeriodeSekarang()
  const unitNama = dash?.unit || akun?.unit_nama || "Unit Kerja"
  const periodeTerkini = dash?.pengajuan_terkini?.periode || periodeAktif.label
  const bulanNama = periodeTerkini.split(" ")[0] || periodeAktif.label.split(" ")[0] || "Bulan Ini"
  const statusTerkini = dash?.pengajuan_terkini?.status || "Belum Diajukan"
  const waktuTerkini = dash?.pengajuan_terkini?.diajukan_at || "-"
  const statusLower = String(statusTerkini).toLowerCase()
  const tahapSelesai = ["disetujui", "selesai", "amprah_tersedia", "ditetapkan"].some((s) => statusLower.includes(s))
    ? 2
    : ["diajukan", "diverifikasi", "dikembalikan"].some((s) => statusLower.includes(s))
      ? 1
      : 0
  const menungguCount = Number(dash?.approval_presensi?.menunggu_count ?? dash?.statistik?.presensi_menunggu_approval ?? 0)
  const hukdisMenunggu = Number(dash?.statistik?.hukuman_menunggu ?? 0)

  const KARTU: [string, string, string, LucideIcon][] = [
    ["Jumlah Pegawai Aktif", String(dash?.statistik?.pegawai_aktif ?? 0), `Unit ${unitNama}`, Users],
    ["Menunggu Persetujuan PJ Unit (Presensi)", String(menungguCount), menungguCount > 0 ? "Diajukan Kepegawaian, perlu persetujuan Anda" : "Semua rekap presensi telah diputuskan PJ Unit", CheckCircle2],
    ["Proses Perubahan Jabatan", String(dash?.statistik?.usulan_proses ?? 0), "Usulan dalam proses", GitCompareArrows],
    ["Total P1 Setelah Potongan", dash?.statistik?.total_bruto ? rupiah(dash.statistik.total_bruto) : "Rp 0", `Estimasi ${periodeTerkini}`, Wallet],
  ]

  return (
    <>
      <PageHeading title="Beranda" desc={`Pemantauan remunerasi ${unitNama} periode ${periodeTerkini}.`} />

      <div className="space-y-6">
        <BannerTunggakanPeriode tunggakan={dash?.tunggakan_periode} peran="pj_unit" />
        {/* Banner Alert jika ada presensi menunggu approval */}
        {menungguCount > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 shadow-xs dark:border-amber-900/60 dark:bg-amber-950/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-200/80 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                  <Clock className="size-5" />
                </span>
                <div>
                  <p className="font-semibold text-sm text-amber-950 dark:text-amber-100">
                    {menungguCount} Berkas Rekap Absensi Menunggu Persetujuan Anda
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    Kepegawaian telah mengunggah rekap presensi unit. Persetujuan Anda diperlukan agar Bendahara dapat menjalankan perhitungan P1.
                  </p>
                </div>
              </div>
              <Link
                to="/pj-unit/approval-presensi"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 transition"
              >
                Tinjau & Setujui Sekarang <ChevronRight className="size-4" />
              </Link>
            </div>
          </div>
        )}

        {hukdisMenunggu > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
            <p className="text-sm font-semibold text-rose-900 dark:text-rose-100">
              {hukdisMenunggu} hukuman disiplin menunggu persetujuan Anda
              <span className="block text-xs font-normal text-rose-800 dark:text-rose-300">
                Hukuman belum memotong P1 sebelum Anda setujui. Periksa SK yang dilampirkan Kepegawaian.
              </span>
            </p>
            <Link
              to="/pj-unit/hukuman-disiplin"
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Tinjau Hukuman <ChevronRight className="size-4" />
            </Link>
          </div>
        )}

        <Panel className="border-primary/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold tracking-wide text-primary">STATUS PENGAJUAN BULAN BERJALAN</p>
              <p className="mt-1 text-lg font-semibold">Pengajuan P1 {periodeTerkini}</p>
              <p className="text-[11px] text-muted-foreground">Terakhir diperbarui {waktuTerkini}.</p>
            </div>
            <div className="flex items-center gap-4">
              <Badge variant="outline" className="border-purple-200 dark:border-purple-800/60 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200">{statusTerkini}</Badge>
              <Link to="/pj-unit/status" className="inline-flex items-center text-xs font-semibold text-primary hover:underline">Lihat status <ChevronRight className="size-4" /></Link>
            </div>
          </div>
        </Panel>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {KARTU.map(([l, v, s, Icon]) => (
            <Panel key={l} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">{l}</p>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
              </div>
              <p className="mt-2 text-2xl font-bold">{v}</p>
              <p className="mt-1 text-[10px] text-muted-foreground">{s}</p>
            </Panel>
          ))}
        </div>

        <Panel className="p-0">
          <div className="flex items-center justify-between p-5">
            <PanelTitle icon={CalendarDays} title="Jadwal Tahapan Bulan Ini" desc={`Tahapan pembayaran P1 ${periodeTerkini}`} />
          </div>
          <div className="border-t px-6 py-8">
            <Stepper
              steps={[`1–5 ${bulanNama}`, `6–8 ${bulanNama}`, `9–13 ${bulanNama}`]}
              done={tahapSelesai}
              notes={{
                0: (
                  <Tahap
                    desk="Rekap Absensi"
                    status={tahapSelesai >= 1 ? "Selesai" : "Berjalan"}
                    warna={
                      tahapSelesai >= 1
                        ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200"
                        : "border-amber-200 dark:border-amber-800/60 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200"
                    }
                  />
                ),
                1: (
                  <Tahap
                    desk="Penyusunan SK Penetapan Pembayaran P1"
                    status={tahapSelesai >= 2 ? "Selesai" : tahapSelesai === 1 ? "Berjalan" : "Akan datang"}
                    warna={
                      tahapSelesai >= 2
                        ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200"
                        : tahapSelesai === 1
                          ? "border-amber-200 dark:border-amber-800/60 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200"
                          : "bg-muted text-muted-foreground"
                    }
                  />
                ),
                2: (
                  <Tahap
                    desk="Pencairan"
                    status={tahapSelesai >= 2 ? "Selesai" : "Akan datang"}
                    warna={
                      tahapSelesai >= 2
                        ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200"
                        : "bg-muted text-muted-foreground"
                    }
                  />
                ),
              }}
            />
          </div>
        </Panel>
      </div>
    </>
  )
}
