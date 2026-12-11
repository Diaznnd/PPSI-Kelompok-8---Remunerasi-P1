import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { CalendarDays, CheckCircle2, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { PageHeading, Panel, PanelTitle } from "@/components/pegawai/shared"
import { Stepper } from "@/components/bendahara/Stepper"
import { bendaharaService } from "@/services/bendaharaService"
import { getPeriodeSekarang } from "@/lib/periode"
import { cn } from "@/lib/utils"
import { BannerTunggakanPeriode } from "@/components/BannerTunggakanPeriode"

export default function BerandaBendaharaPage() {
  const { akun } = useAuth()
  const periodeAktif = getPeriodeSekarang()
  const bulanSingkat = periodeAktif.label.split(" ")[0].slice(0, 3)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any>(null)
  const [jadwal, setJadwal] = useState<{ tgl: string; judul: string; status: string; warna: string }[]>([])

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true)
        const [dashRes, amprahRes] = await Promise.allSettled([
          bendaharaService.getDashboard(periodeAktif.kode),
          bendaharaService.getAmprahList(),
        ])

        const res = dashRes.status === "fulfilled" ? dashRes.value : null
        const amprahList = amprahRes.status === "fulfilled" ? amprahRes.value : []

        if (res) {
          setData(res)
        }

        const alurApi = res?.alur_bulan_ini ?? {}
        const statusAlur = String(alurApi.status || "").toLowerCase()
        const doneStep = Number(alurApi.done_step ?? 0) // Default 0 jika belum ada data
        const dikembalikan = Boolean(alurApi.dikembalikan)
        const presensiSiap = Boolean(res?.kesiapan?.presensi_siap)

        const amprahPeriodeTersedia =
          (Array.isArray(amprahList) &&
            amprahList.some(
              (a) =>
                a.tersedia &&
                (a.periode?.toLowerCase() === periodeAktif.label.toLowerCase() || amprahList.length > 0)
            )) ||
          ["amprah_tersedia", "disahkan", "selesai"].includes(statusAlur) ||
          doneStep >= 5

        const badgeColor = (statusLabel: string) => {
          if (statusLabel === "Selesai" || statusLabel === "Siap Dijalankan") {
            return "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
          }
          if (statusLabel === "Perlu Perbaikan" || statusLabel === "Dikembalikan") {
            return "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200"
          }
          if (statusLabel === "Sedang Berjalan" || statusLabel === "Menunggu Approval") {
            return "border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300"
          }
          return "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300"
        }

        if (Array.isArray(res?.jadwal)) {
          setJadwal(
            res.jadwal.map((j: any, idx: number) => {
              const judulLower = String(j.judul || "").toLowerCase()
              let dynamicStatus = String(j.status || "Menunggu")

              // Step 1: Presensi
              if (idx === 0 || judulLower.includes("absensi") || judulLower.includes("presensi")) {
                if (presensiSiap && doneStep >= 1) {
                  dynamicStatus = "Selesai"
                } else if (presensiSiap) {
                  dynamicStatus = "Siap Dijalankan"
                } else {
                  dynamicStatus = "Menunggu"
                }
              } 
              // Step 2: Perhitungan & Pengajuan
              else if (
                idx === 1 ||
                judulLower.includes("perhitungan") ||
                judulLower.includes("pengajuan") ||
                judulLower.includes("bendahara")
              ) {
                if (
                  amprahPeriodeTersedia ||
                  doneStep >= 3 ||
                  ["diajukan", "diverifikasi", "terverifikasi", "disahkan", "amprah_tersedia", "selesai"].includes(
                    statusAlur
                  )
                ) {
                  dynamicStatus = "Selesai"
                } else if (dikembalikan) {
                  dynamicStatus = "Perlu Perbaikan"
                } else if (statusAlur === "draft" || doneStep >= 2) {
                  dynamicStatus = "Sedang Berjalan"
                } else if (presensiSiap && doneStep >= 1) {
                  dynamicStatus = "Siap Dijalankan"
                } else {
                  dynamicStatus = "Terkunci"
                }
              } 
              // Step 3: Verifikasi & Amprah
              else if (
                idx === 2 ||
                judulLower.includes("verifikasi") ||
                judulLower.includes("amprah")
              ) {
                if (amprahPeriodeTersedia) {
                  dynamicStatus = "Selesai"
                } else if (dikembalikan) {
                  dynamicStatus = "Dikembalikan"
                } else if (
                  ["diajukan", "diverifikasi", "terverifikasi"].includes(statusAlur) ||
                  doneStep >= 3
                ) {
                  dynamicStatus = "Sedang Berjalan"
                } else {
                  dynamicStatus = "Akan datang"
                }
              }

              return {
                tgl: j.tgl,
                judul: j.judul,
                status: dynamicStatus,
                warna: badgeColor(dynamicStatus),
              }
            })
          )
        }
      } catch (error) {
        console.error("Error fetching dashboard:", error)
        toast.error("Gagal memuat dashboard")
      } finally {
        setLoading(false)
      }
    }
    fetchDashboard()
  }, [periodeAktif.kode, periodeAktif.label])

  const unitNama = data?.unit?.nama || akun?.unit_nama || "Unit Kerja"
  const alur = data?.alur_bulan_ini ?? {
    status: "belum_mulai",
    done_step: 0, // Default 0 jika belum ada presensi
    dikembalikan: false,
    catatan_pengembalian: null,
  }
  const stat = data?.statistik ?? {
    pegawai_aktif: 0,
    presensi_lengkap: 0,
    perubahan_jabatan: 0,
    hukuman_disiplin: 0,
  }

  const statItems = [
    [String(stat.pegawai_aktif), "Pegawai aktif"],
    [String(stat.presensi_lengkap), "Presensi lengkap"],
    [String(stat.perubahan_jabatan), "Perubahan jabatan"],
    [String(stat.hukuman_disiplin), "Hukuman disiplin"],
  ]

  return (
    <>
      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-primary" />
          <span className="ml-3 text-sm text-muted-foreground">Memuat dashboard...</span>
        </div>
      )}

      {!loading && (
        <>
      <PageHeading
        title="Beranda Bendahara"
        desc={`Kelola proses perhitungan P1 ${unitNama}.`}
      />

      <div className="space-y-6">
        <BannerTunggakanPeriode tunggakan={data?.tunggakan_periode} peran="bendahara" />
        <Panel className="p-0">
          <div className="flex items-start justify-between p-6 pb-4">
            <div>
              <h2 className="font-semibold">Alur Bulan Ini</h2>
              <p className="text-xs text-muted-foreground">Periode {periodeAktif.label}</p>
            </div>
            {alur.dikembalikan ? (
              <Badge variant="outline" className="border-orange-200 dark:border-orange-800/60 bg-orange-100 dark:bg-orange-900/40 text-orange-800 dark:text-orange-200">
                Dikembalikan Verifikator
              </Badge>
            ) : alur.status === "belum_mulai" || alur.done_step === 0 ? (
              <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200 uppercase">
                Belum Mulai
              </Badge>
            ) : (
              <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 uppercase">
                {alur.status || "Draft"}
              </Badge>
            )}
          </div>
          <div className="border-t px-6 py-6">
            <Stepper
              steps={["Data Presensi Siap", "Perhitungan Bruto", "Pengajuan", "Verifikasi UPT", "Amprah Bruto Terbit"]}
              done={alur.done_step ?? 0}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-b-xl bg-primary/5 px-6 py-3">
            <p className="text-xs text-muted-foreground">
              {alur.catatan_pengembalian ??
                (alur.status === "amprah_tersedia" || alur.status === "disahkan" || alur.status === "selesai"
                  ? "Amprah Bruto sudah tersedia dan dapat diunduh. Proses perhitungan P1 Bruto selesai."
                  : alur.status === "diverifikasi" || alur.status === "terverifikasi"
                  ? "Pengajuan P1 telah diverifikasi UPT (Bruto). Amprah Bruto sedang diproses."
                  : alur.done_step >= 3
                  ? "Pengajuan P1 sedang diproses oleh Tim Verifikator UPT Remunerasi."
                  : alur.status === "draft"
                  ? "Perhitungan Bruto P1 sudah diproses (Draft). Tinjau hasil sebelum diajukan ke Verifikator."
                  : alur.done_step === 0
                  ? "Menunggu Bidang Kepegawaian mengunggah dan menyetujui rekap presensi."
                  : "Periksa kelengkapan data dan jalankan perhitungan Bruto P1.")}
            </p>
            <Button asChild disabled={alur.done_step === 0 && alur.status === "belum_mulai"}>
              <Link
                to={
                  alur.dikembalikan || alur.status === "draft"
                    ? `/bendahara/perhitungan/hasil?periode=${periodeAktif.kode}`
                    : "/bendahara/perhitungan"
                }
              >
                {alur.dikembalikan
                  ? "Perbaiki Pengajuan"
                  : alur.status && alur.status !== "belum_mulai"
                  ? "Lihat Hasil Perhitungan"
                  : alur.done_step === 0
                  ? "Menunggu Presensi"
                  : "Mulai Perhitungan"}
              </Link>
            </Button>
          </div>
        </Panel>

        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <Panel>
            <PanelTitle icon={CheckCircle2} title="Kesiapan Data Periode" desc="Data sumber dari Bidang Kepegawaian." />
            <div className="mt-5 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs">
              <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                {data?.kesiapan?.presensi_siap ? "Rekap presensi sudah tersedia" : "Menunggu unggahan presensi"}
              </p>
              <p className="text-emerald-700 dark:text-emerald-300">
                {data?.kesiapan?.waktu_unggah
                  ? `Diunggah Bidang Kepegawaian pada ${data.kesiapan.waktu_unggah}.`
                  : "Presensi diproses oleh Bidang Kepegawaian."}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {statItems.map(([n, l]) => (
                <div key={l} className="rounded-lg bg-primary/5 p-3">
                  <p className="text-xl font-bold">{loading ? "..." : n}</p>
                  <p className="text-[11px] text-muted-foreground">{l}</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelTitle icon={CalendarDays} title="Jadwal Tahapan" desc={periodeAktif.label} />
            {jadwal.length === 0 ? (
              <p className="mt-4 py-6 text-center text-xs text-muted-foreground">
                Belum ada jadwal tahapan tersedia untuk periode ini.
              </p>
            ) : (
              <ul className="mt-4 divide-y">
                {jadwal.map((j) => (
                  <li key={j.judul} className="flex items-center gap-3 py-3">
                    <div className="w-12 rounded-md bg-primary/5 py-1 text-center">
                      <p className="text-xs font-bold">{j.tgl}</p>
                      <p className="text-[10px] text-muted-foreground">{bulanSingkat}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold">{j.judul}</p>
                      <Badge variant="outline" className={cn("mt-1 text-[10px]", j.warna)}>
                        {j.status}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
        </>
      )}
    </>
  )
}
