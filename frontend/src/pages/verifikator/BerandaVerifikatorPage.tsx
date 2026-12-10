import { Link } from "react-router-dom"
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileCheck2,
  GitCompareArrows,
  History,
  ListChecks,
  Loader2,
  RotateCcw,
  TrendingUp,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { Tag } from "@/components/verifikator/shared"
import { usePengajuanState, useStatistikState, useUsulanState } from "@/data/store-verifikator"
import { getPeriodeSekarang } from "@/lib/periode"
import { BannerTunggakanPeriode, type TunggakanPeriode } from "@/components/BannerTunggakanPeriode"
import { verifikatorService } from "@/services/verifikatorService"
import { useEffect, useState } from "react"

const PINTASAN: [string, string, LucideIcon][] = [
  ["Verifikasi Pengajuan P1", "/verifikator/pengajuan", FileCheck2],
  ["Perubahan Jabatan/Grade", "/verifikator/jabatan", GitCompareArrows],
  ["Pantau Status", "/verifikator/status", History],
  ["Jejak Audit", "/verifikator/audit", ListChecks],
]

export default function BerandaVerifikatorPage() {
  const { data: pengajuan, loading: loadingP1 } = usePengajuanState()
  const { data: usulan, loading: loadingUsulan } = useUsulanState()
  const { stats: st, loading: loadingStats } = useStatistikState()
  const periodeAktif = getPeriodeSekarang()
  const [tunggakan, setTunggakan] = useState<TunggakanPeriode[]>([])

  useEffect(() => {
    verifikatorService
      .getDashboard()
      .then((res) => setTunggakan(res?.tunggakan_periode ?? []))
      .catch(() => {})
  }, [])

  if (loadingP1 || loadingUsulan || loadingStats) {
    return (
      <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs font-medium">Memuat data beranda verifikator...</p>
      </Panel>
    )
  }

  // Filter pengajuan yang benar-benar menunggu verifikasi
  const p1Menunggu = pengajuan.filter((p) => {
    if ('sudah_diverifikasi' in p) {
      return !p.sudah_diverifikasi && p.status !== "Dikembalikan";
    }
    return p.status === "Diajukan";
  });
  
  const p1Dikembalikan = pengajuan.filter((p) => p.status === "Dikembalikan");
  const p1Disetujui = pengajuan.filter((p) => {
    if ('sudah_diverifikasi' in p) {
      return p.sudah_diverifikasi === true;
    }
    return p.status === "Diverifikasi" || p.status === "Disetujui";
  });
  
  const usulanMenunggu = usulan.filter((u) => u.status === "Diajukan");
  const usulanDikembalikan = usulan.filter((u) => u.status === "Dikembalikan");
  const usulanDisetujui = usulan.filter((u) => 
    u.status === "Diverifikasi" || u.status === "Disetujui"
  );

  const jumlahP1Menunggu = st.pengajuan || p1Menunggu.length;
  const jumlahUsulanMenunggu = st.usulan || usulanMenunggu.length;
  const totalMenunggu = jumlahP1Menunggu + jumlahUsulanMenunggu;

  const ANTREAN = [
    ...p1Menunggu.map((p) => ({
      key: `p1-${p.id}`,
      jenis: "Pengajuan P1",
      unit: p.unit,
      periode: p.periode || periodeAktif.label,
      masuk: p.tanggalDiajukan || "-",
      to: `/verifikator/pengajuan/${p.id}`,
    })),
    ...usulanMenunggu.map((u) => ({
      key: `usl-${u.id}`,
      jenis: "Perubahan Jabatan",
      unit: u.unit,
      periode: u.mulai || periodeAktif.label,
      masuk: u.diajukan || "-",
      to: `/verifikator/jabatan/${u.id}`,
    })),
  ]

  return (
    <>
      <PageHeading
        title="Beranda Verifikator"
        desc={`Ringkasan antrean verifikasi P1 dan usulan jabatan periode ${periodeAktif.label}.`}
      />

      <div className="space-y-6 pb-10">
        <BannerTunggakanPeriode tunggakan={tunggakan} peran="verifikator" tampilkanUnit />

        {/* Banner Indikator Aksi Diperlukan */}
        {totalMenunggu > 0 ? (
          <div className="rounded-lg border border-border border-l-4 border-l-amber-500 bg-card px-4 py-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-sm text-foreground">
                      <strong>{totalMenunggu}</strong> Aksi Verifikasi Diperlukan
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Terdapat <strong>{jumlahP1Menunggu} Pengajuan P1</strong> dan{" "}
                    <strong>{jumlahUsulanMenunggu} Usulan Perubahan Jabatan/Grade</strong> yang menunggu pemeriksaan Anda.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {jumlahP1Menunggu > 0 && (
                  <Button asChild size="sm" className="bg-amber-600 hover:bg-amber-700 text-white">
                    <Link to="/verifikator/pengajuan">
                      Periksa Pengajuan P1 <ChevronRight className="ml-1 size-4" />
                    </Link>
                  </Button>
                )}
                {jumlahUsulanMenunggu > 0 && (
                  <Button asChild size="sm" variant="outline" className="border-amber-400 bg-white/80 dark:bg-card/80 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40">
                    <Link to="/verifikator/jabatan">
                      Periksa Usulan Jabatan <ChevronRight className="ml-1 size-4" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
                Tidak ada pengajuan P1 maupun usulan jabatan yang menunggu verifikasi saat ini.
              </p>
            </div>
          </div>
        )}

        {/* Statistik Pengajuan P1 */}
        <div>
          <div className="mb-3 flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Pengajuan P1</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Panel className="relative overflow-hidden border-l-4 border-l-amber-500 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Menunggu Verifikasi</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">{jumlahP1Menunggu}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Perlu segera diperiksa</p>
                </div>
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                  <Clock className="size-6" />
                </span>
              </div>
            </Panel>

            <Panel className="relative overflow-hidden border-l-4 border-l-rose-500 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Dikembalikan</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">{p1Dikembalikan.length}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Menunggu perbaikan unit</p>
                </div>
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300">
                  <RotateCcw className="size-6" />
                </span>
              </div>
            </Panel>

            <Panel className="relative overflow-hidden border-l-4 border-l-emerald-500 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Disetujui</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">{p1Disetujui.length}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sudah diverifikasi</p>
                </div>
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-6" />
                </span>
              </div>
            </Panel>
          </div>
        </div>

        {/* Statistik Usulan Jabatan/Grade */}
        <div>
          <div className="mb-3 flex items-center gap-2">
            <GitCompareArrows className="h-5 w-5 text-purple-600 dark:text-purple-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Usulan Perubahan Jabatan/Grade</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Panel className="relative overflow-hidden border-l-4 border-l-amber-500 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Menunggu Verifikasi</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">{jumlahUsulanMenunggu}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Perlu segera diperiksa</p>
                </div>
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                  <Clock className="size-6" />
                </span>
              </div>
            </Panel>

            <Panel className="relative overflow-hidden border-l-4 border-l-rose-500 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Dikembalikan</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">{usulanDikembalikan.length}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Menunggu perbaikan unit</p>
                </div>
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300">
                  <RotateCcw className="size-6" />
                </span>
              </div>
            </Panel>

            <Panel className="relative overflow-hidden border-l-4 border-l-emerald-500 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Disetujui</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">{usulanDisetujui.length}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sudah diverifikasi</p>
                </div>
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-6" />
                </span>
              </div>
            </Panel>
          </div>
        </div>

        {/* Antrean Menunggu Verifikasi */}
        <div className="grid gap-6 lg:grid-cols-1">
          <Panel className="p-0">
            <div className="flex items-center justify-between border-b bg-gradient-to-r from-slate-50 dark:from-muted/40 to-transparent p-5">
              <div>
                <h2 className="font-semibold leading-tight text-slate-900 dark:text-slate-100">Antrean Menunggu Verifikasi</h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">Daftar pengajuan P1 dan usulan jabatan yang perlu segera diperiksa.</p>
              </div>
              {totalMenunggu > 0 && (
                <Badge variant="outline" className="border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold">
                  {totalMenunggu} Item
                </Badge>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="border-b bg-slate-50 dark:bg-muted/40 text-left text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <tr>
                    {["Jenis", "Unit Kerja", "Periode / Berlaku", "Tanggal Masuk", "Status", "Aksi"].map((h) => (
                      <th key={h} className="px-4 py-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-border">
                  {ANTREAN.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center">
                        <div className="flex flex-col items-center gap-2">
                          <CheckCircle2 className="h-10 w-10 text-emerald-500" />
                          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Tidak ada antrean</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Semua pengajuan sudah diperiksa</p>
                        </div>
                      </td>
                    </tr>
                  )}
                  {ANTREAN.map((a) => (
                    <tr key={a.key} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-muted/40">
                      <td className="px-4 py-3.5">
                        <Tag warna={a.jenis === "Pengajuan P1" ? "sky" : "purple"}>{a.jenis}</Tag>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-800 dark:text-slate-100">{a.unit}</td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{a.periode}</td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{a.masuk}</td>
                      <td className="px-4 py-3.5">
                        <Badge variant="outline" className="gap-1.5 border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200">
                          <Clock className="size-3.5" /> Menunggu
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <Link 
                          to={a.to} 
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Periksa <ChevronRight className="size-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        {/* Pintasan Menu */}
        <Panel className="p-6">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            <h2 className="font-semibold leading-tight text-slate-900 dark:text-slate-100">Pintasan Menu</h2>
          </div>
          <p className="mb-5 text-xs text-slate-600 dark:text-slate-300">Akses cepat ke halaman utama Verifikator.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PINTASAN.map(([label, to, Icon]) => (
              <Link
                key={to}
                to={to}
                className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-border bg-white dark:bg-card px-4 py-4 text-sm font-semibold text-slate-800 dark:text-slate-100 shadow-sm transition-all hover:border-primary/40 hover:bg-primary/5 hover:shadow-md"
              >
                <span className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                    <Icon className="size-5" />
                  </span>
                  <span className="text-sm">{label}</span>
                </span>
                <ChevronRight className="size-5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </Panel>
      </div>
    </>
  )
}
