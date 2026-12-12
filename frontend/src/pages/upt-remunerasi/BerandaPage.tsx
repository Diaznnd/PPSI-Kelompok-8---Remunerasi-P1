import { useState, useMemo, useEffect } from "react"
import { Link, useNavigate } from "react-router-dom"
import {
  AlertCircle,
  BarChart3,
  Building2,
  CheckCircle2,
  FileText,
  Settings2,
  ShieldAlert,
  Users,
  RefreshCw,
  ArrowRight,
  Receipt,
} from "lucide-react"
import {
  PageHeader,
  StatusBadge,
  Button,
  usePeriode,
  Card,
  CardContent,
} from "./components"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "@/context/AuthContext"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { useToast } from "@/hooks/use-toast"
import { rupiah } from "@/lib/format"
import { BannerTunggakanPeriode } from "@/components/BannerTunggakanPeriode"
import { aksiLunak } from "@/lib/aksi"

function MiniStepper({ status }: { status: string }) {
  const step =
    status === "amprah_tersedia" || status === "selesai" || status === "disetujui"
      ? 4
      : status === "netto_ditetapkan" || status === "disahkan"
      ? 3
      : status === "terverifikasi" || status === "diverifikasi"
      ? 2
      : status === "diajukan" || status === "dikembalikan"
      ? 1
      : 0

  return (
    <div className="flex items-center gap-1" title={`Tahap ${step} dari 4`}>
      {[1, 2, 3, 4].map((s) => (
        <div
          key={s}
          className={`h-1.5 w-6 rounded-full ${
            s <= step ? "bg-primary" : "bg-muted"
          }`}
        />
      ))}
    </div>
  )
}

export default function BerandaUptRemunerasiPage() {
  const navigate = useNavigate()
  const { akun } = useAuth()
  const { periode } = usePeriode()
  const [statusFilter, setStatusFilter] = useState("semua")
  const [loading, setLoading] = useState(true)
  const [dashboard, setDashboard] = useState<any>(null)
  const [alerts, setAlerts] = useState<any>(null)
  const { toast } = useToast()

  useEffect(() => {
    loadDashboard()
  }, [periode])

  const loadDashboard = async () => {
    setLoading(true)
    try {
      const [dashboardData, alertsData] = await Promise.all([
        uptRemunerasiService.getDashboard(periode),
        uptRemunerasiService.getAlerts(periode),
      ])
      setDashboard(dashboardData)
      setAlerts(alertsData)
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Memuat Dashboard",
        description: error.response?.data?.message || "Terjadi kesalahan saat memuat data dashboard",
      })
    } finally {
      setLoading(false)
    }
  }

  const waitingPengesahanCount = useMemo(
    () => dashboard?.statistik?.menunggu_pengesahan || 0,
    [dashboard]
  )
  const readyAmprahCount = useMemo(
    () =>
      (dashboard?.pengajuan_unit || []).filter((p: any) =>
        ["amprah_tersedia", "selesai", "disetujui", "disahkan"].includes(p.status)
      ).length,
    [dashboard]
  )
  const totalBrutoUniv = useMemo(
    () => dashboard?.statistik?.total_bruto ?? 0,
    [dashboard]
  )
  const unitMengajukanCount = useMemo(
    () => dashboard?.statistik?.unit_mengajukan || 0,
    [dashboard]
  )
  const totalUnitCount = useMemo(
    () => dashboard?.statistik?.total_unit || 0,
    [dashboard]
  )

  const statCards = [
    {
      label: "Menunggu Pengesahan UPT",
      value: waitingPengesahanCount,
      sub: "Sudah diverifikasi Verifikator",
      icon: Settings2,
      to: "/upt-remunerasi/hitung",
    },
    {
      label: "Amprah Terbit",
      value: readyAmprahCount,
      sub: "Siap dicairkan unit",
      icon: FileText,
      to: "/upt-remunerasi/amprah",
    },
    {
      label: "Total P1 Bruto",
      value: rupiah(totalBrutoUniv),
      sub: "Otomatis terbit ke slip pegawai",
      icon: Receipt,
      to: "/upt-remunerasi/amprah",
    },
    {
      label: "Unit Mengajukan P1",
      value: `${unitMengajukanCount} / ${totalUnitCount}`,
      sub: "Progres unit periode ini",
      icon: Building2,
      to: "/upt-remunerasi/status",
    },
  ]

  const statusRank = (status: string) => {
    switch (status) {
      case "amprah_tersedia":
      case "selesai":
      case "disetujui":
        return 5
      case "netto_ditetapkan":
      case "disahkan":
        return 4
      case "terverifikasi":
      case "diverifikasi":
        return 3
      case "diajukan":
      case "dikembalikan":
        return 2
      case "draft":
        return 1
      default:
        return 0
    }
  }

  const topBrutoUnits = useMemo(() => {
    const all = [...(dashboard?.pengajuan_unit || [])]
    all.sort((a: any, b: any) => {
      const diffBruto = (b.total || 0) - (a.total || 0)
      if (diffBruto !== 0) return diffBruto
      const diffRank = statusRank(b.status) - statusRank(a.status)
      if (diffRank !== 0) return diffRank
      return String(a.unit || "").localeCompare(String(b.unit || ""))
    })
    return all.slice(0, 7)
  }, [dashboard])

  const filteredUnits = useMemo(() => {
    if (!dashboard?.pengajuan_unit) return []
    return [...dashboard.pengajuan_unit]
      .filter((p: any) => {
        if (statusFilter === "semua") return true
        if (statusFilter === "terverifikasi") {
          return p.status === "terverifikasi" || p.status === "diverifikasi"
        }
        return p.status === statusFilter
      })
      .sort((a: any, b: any) => {
        const diffRank = statusRank(b.status) - statusRank(a.status)
        if (diffRank !== 0) return diffRank
        const diffBruto = (b.total || 0) - (a.total || 0)
        if (diffBruto !== 0) return diffBruto
        return String(a.unit || "").localeCompare(String(b.unit || ""))
      })
  }, [statusFilter, dashboard])

  const perluTindakan = useMemo(() => {
    if (!dashboard?.pengajuan_unit) return []
    const items: { id: string; unit: string; tugas: string; tanggal: string; status: string; to: string }[] = []

    dashboard.pengajuan_unit
      .filter(
        (p: any) =>
          p.status === "terverifikasi" ||
          p.status === "diverifikasi" ||
          p.status === "netto_ditetapkan",
      )
      .forEach((p: any) => {
        const isVerif = p.status === "terverifikasi" || p.status === "diverifikasi"
        items.push({
          id: p.id,
          unit: p.unit,
          tugas: isVerif ? "Sahkan Bruto & Lembar Verifikasi" : "Siapkan Amprah ke SAKU",
          tanggal: p.diajukan_pada || "-",
          status: p.status,
          to: isVerif
            ? `/upt-remunerasi/hitung/${encodeURIComponent(p.id)}`
            : `/upt-remunerasi/amprah/${encodeURIComponent(p.id)}`,
        })
      })

    return items.sort((a, b) => a.tanggal.localeCompare(b.tanggal))
  }, [dashboard])

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <RefreshCw className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!dashboard) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-950/40 p-10 text-center space-y-3">
        <AlertCircle className="mx-auto size-10 text-rose-600 dark:text-rose-400" />
        <h3 className="text-base font-semibold text-rose-900 dark:text-rose-200">Gagal Memuat Ringkasan Beranda</h3>
        <p className="text-xs text-rose-700 dark:text-rose-300">Terjadi gangguan koneksi sementara saat mengambil data periode.</p>
        <Button
          variant="outline"
          size="sm"
          className="gap-2 border-rose-300 dark:border-rose-700/70"
          onClick={loadDashboard}
        >
          <RefreshCw className="size-4" /> Muat Ulang
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Selamat datang, ${akun?.nama || "Admin UPT Remunerasi"}`}
        subtitle={`Ringkasan operasional dan tugas UPT Remunerasi untuk periode ${periode}.`}
      />

      <BannerTunggakanPeriode tunggakan={dashboard?.tunggakan_periode} peran="upt_remunerasi" tampilkanUnit />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => navigate(card.to)}
              className="rounded-xl border bg-card p-5 text-left transition-all hover:border-primary/50 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <div className="flex items-start justify-between">
                <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                <span className="rounded-lg bg-primary/10 p-2 text-primary">
                  <Icon className="size-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-foreground">{card.value}</p>
              <p className="mt-1 text-[11px] text-muted-foreground flex items-center justify-between">
                <span>{card.sub}</span>
                <ArrowRight className="size-3 text-primary" />
              </p>
            </button>
          )
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-semibold text-sm flex items-center gap-2">
                  <BarChart3 className="size-4 text-primary" /> Total P1 Bruto per Unit (Tertinggi)
                </h3>
                <p className="text-xs text-muted-foreground">
                  7 unit teratas berdasarkan total P1 Bruto • Periode {periode}
                </p>
              </div>
              <Link to="/upt-remunerasi/rekapitulasi" className={aksiLunak("primary", "text-xs")}>
                Lihat Rekap
              </Link>
            </div>

            {topBrutoUnits.length === 0 ? (
              <p className="text-xs text-muted-foreground py-12 text-center">
                Belum ada data unit pada periode ini.
              </p>
            ) : (
              <div className="space-y-3.5">
                {(() => {
                  const maxVal = Math.max(1, ...topBrutoUnits.map((u: any) => u.total || 0))
                  return topBrutoUnits.map((unit: any) => {
                    const value = unit.total || 0
                    const widthPct = value > 0 ? Math.max(6, Math.round((value / maxVal) * 100)) : 0
                    return (
                      <div key={unit.unit_id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-medium text-foreground truncate" title={unit.unit}>
                            {unit.unit}
                          </span>
                          <span
                            className={`shrink-0 font-mono text-[11px] font-semibold ${
                              value > 0 ? "text-primary" : "text-muted-foreground"
                            }`}
                          >
                            {value > 0 ? rupiah(value) : "Rp 0"}
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary transition-all duration-300"
                            style={{ width: `${widthPct}%` }}
                            title={`${unit.unit}: ${rupiah(value)}`}
                          />
                        </div>
                      </div>
                    )
                  })
                })()}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex flex-col h-full">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <CheckCircle2 className="size-4 text-primary" /> Aktivitas Terbaru (Audit)
              </h3>
              <Link to="/upt-remunerasi/audit" className={aksiLunak("primary", "text-xs")}>
                Lihat Semua
              </Link>
            </div>
            <ul className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {(dashboard?.audit_terbaru || []).slice(0, 10).map((item: any) => (
                <li key={item.id} className="flex gap-2.5 text-xs border-b pb-2 last:border-0">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate">
                      <span className="font-semibold">{item.aktor}</span> — {item.aksi}{" "}
                      <span className="font-mono text-primary">{item.objek}</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">{item.waktu}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-sm">Progres Unit Bulan Ini</h3>
                <p className="text-xs text-muted-foreground">
                  Menampilkan {filteredUnits.length} unit kerja (diurutkan dari progres tertinggi)
                </p>
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="semua">Semua Status</option>
                <option value="belum_mengajukan">Belum Mengajukan</option>
                <option value="draft">Draft</option>
                <option value="diajukan">Menunggu Verifikasi</option>
                <option value="dikembalikan">Dikembalikan</option>
                <option value="terverifikasi">Terverifikasi</option>
                <option value="disahkan">Disahkan UPT</option>
                <option value="netto_ditetapkan">Disahkan (Bruto)</option>
                <option value="amprah_tersedia">Amprah Tersedia</option>
              </select>
            </div>

            <div className="max-h-[340px] overflow-y-auto overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[32rem] text-xs">
                <thead className="sticky top-0 z-10 bg-muted/95 text-muted-foreground backdrop-blur-xs">
                  <tr>
                    <th className="p-2.5 text-left font-medium">Unit Kerja</th>
                    <th className="p-2.5 text-left font-medium">Status</th>
                    <th className="p-2.5 text-left font-medium">Progres</th>
                    <th className="p-2.5 text-left font-medium">Diperbarui</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredUnits.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-muted-foreground">
                        Tidak ada unit pada status ini.
                      </td>
                    </tr>
                  ) : (
                    filteredUnits.map((u) => (
                      <tr key={u.id} className="hover:bg-muted/20">
                        <td className="p-2.5 font-medium">
                          <div className="flex items-center gap-2">
                            <span>{u.unit}</span>
                            {u.status === "draft" && (
                              <Badge variant="outline" className="border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[10px]">
                                Belum Mengajukan
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="p-2.5"><StatusBadge status={u.status} /></td>
                        <td className="p-2.5"><MiniStepper status={u.status} /></td>
                        <td className="p-2.5 text-muted-foreground">{u.diajukan_pada || u.diajukanPada || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-amber-200 dark:border-amber-800/60 bg-amber-50/30 dark:bg-amber-950/40">
            <CardContent className="p-5 space-y-3">
              <h3 className="font-semibold text-sm text-amber-950 dark:text-amber-100 flex items-center gap-2">
                <ShieldAlert className="size-4 text-amber-600 dark:text-amber-400" /> Peringatan & Alert
              </h3>
              {alerts && alerts.total_alerts > 0 ? (
                <ul className="space-y-2 text-xs text-amber-900 dark:text-amber-200">
                  {alerts.alerts.slice(0, 4).map((alert: any, idx: number) => (
                    <li key={idx} className="flex items-center justify-between rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-white/80 dark:bg-card/80 p-2.5">
                      <div className="flex-1 pr-2">
                        <p className="font-semibold">{alert.judul}</p>
                        <p className="text-[11px] text-muted-foreground">{alert.pesan}</p>
                      </div>
                      <Badge variant={alert.prioritas === "kritis" ? "destructive" : "default"} className="text-[10px]">
                        {alert.prioritas}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-amber-900 dark:text-amber-200 italic py-4 text-center">
                  Tidak ada alert saat ini
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm flex items-center gap-2">
                  <Users className="size-4 text-primary" /> Perlu Tindakan (Terlama)
                </h3>
              </div>
              {perluTindakan.length === 0 ? (
                <p className="text-xs text-muted-foreground italic py-4 text-center">
                  Seluruh tugas periode ini telah diselesaikan.
                </p>
              ) : (
                <div className="space-y-2">
                  {perluTindakan.slice(0, 4).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border p-2.5 text-xs hover:bg-muted/30"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-semibold truncate">{t.unit}</p>
                        <p className="text-[11px] text-muted-foreground">{t.tugas} • {t.tanggal}</p>
                      </div>
                      <Button asChild size="sm" variant="outline" className="h-7 text-xs shrink-0">
                        <Link to={t.to}>Proses</Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
