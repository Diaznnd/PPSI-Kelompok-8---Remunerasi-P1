import { useState, useMemo, useEffect } from "react"
import { Link } from "react-router-dom"
import { Search, Receipt, AlertTriangle, Loader2 } from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  StatusBadge,
  Button,
  Input,
  usePeriode,
} from "./components"
import { Badge } from "@/components/ui/badge"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { buatDaftarPeriode, kodeKeLabelPeriode } from "@/lib/periode"

type SlipBatchStatus = "terbit" | "gagal_sebagian" | "belum_terbit"

function deriveSlipRow(item: any): {
  brutoDisahkan: boolean
  terbit: number
  gagal: number
  total: number
  slipStatus: SlipBatchStatus
} {
  const total = Number(item.pegawai ?? item.total_pegawai ?? 0)
  const terbit = Number(item.slip_terbit_count ?? item.slip_terbit ?? 0)
  const brutoDisahkan =
    Boolean(item.siap_terbit) ||
    ["netto_ditetapkan", "amprah_tersedia", "disahkan", "disetujui", "selesai"].includes(item.status)
  if (!brutoDisahkan) {
    return {
      brutoDisahkan: false,
      terbit: 0,
      gagal: 0,
      total,
      slipStatus: "belum_terbit",
    }
  }
  const gagal = Math.max(0, total - terbit)

  return {
    brutoDisahkan: true,
    terbit,
    gagal,
    total,
    slipStatus: total > 0 && terbit >= total ? "terbit" : terbit > 0 ? "gagal_sebagian" : "belum_terbit",
  }
}

export default function SlipP1Page() {
  const { periode: activePeriode } = usePeriode()
  const [loading, setLoading] = useState(true)
  const [pengajuanList, setPengajuanList] = useState<any[]>([])
  const [periodeFilter, setPeriodeFilter] = useState(activePeriode || "semua")
  const [unitFilter, setUnitFilter] = useState("semua")
  const [statusFilter, setStatusFilter] = useState("semua")
  const [search, setSearch] = useState("")

  // Generate period list dynamically
  const periodeUPT = useMemo(() => buatDaftarPeriode(12), [])

  useEffect(() => {
    fetchPenerbitan()
  }, [periodeFilter])

  const fetchPenerbitan = async () => {
    try {
      setLoading(true)
      const res = await uptRemunerasiService.getPenerbitanSlipList(periodeFilter || activePeriode)
      const list = Array.isArray(res?.data) ? res.data : []
      setPengajuanList(
        list.map((item: any) => ({
          ...item,
          periode: kodeKeLabelPeriode(String(item.periode ?? "")),
          pegawai: Number(item.pegawai ?? item.total_pegawai ?? 0),
        })),
      )
    } catch (error) {
      console.error("Error fetching penerbitan slip:", error)
      toast.error("Gagal memuat data slip.")
      setPengajuanList([])
    } finally {
      setLoading(false)
    }
  }

  const rows = useMemo(() => {
    return pengajuanList
      .map((item) => ({
        item,
        ...deriveSlipRow(item),
      }))
      .filter((row) => {
        const matchPeriode = periodeFilter === "semua" || row.item.periode === periodeFilter
        const matchUnit = unitFilter === "semua" || row.item.unit === unitFilter
        const matchStatus = statusFilter === "semua" || row.slipStatus === statusFilter
        const q = search.toLowerCase().trim()
        const matchSearch =
          !q ||
          row.item.unit.toLowerCase().includes(q) ||
          row.item.id.toLowerCase().includes(q)
        return matchPeriode && matchUnit && matchStatus && matchSearch
      })
  }, [pengajuanList, periodeFilter, unitFilter, statusFilter, search])

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Slip P1 Pegawai"
        subtitle="Pantau daftar dan status slip P1 pegawai per unit yang otomatis terbit setelah P1 Bruto disahkan."
      />

      <div className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Cari unit atau kode pengajuan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <select
            value={periodeFilter}
            onChange={(e) => setPeriodeFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Periode</option>
            {periodeUPT.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Unit Kerja</option>
            {Array.from(new Set(pengajuanList.map((p) => p.unit).filter(Boolean))).map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Status Slip</option>
            <option value="terbit">Terbit Penuh</option>
            <option value="gagal_sebagian">Gagal Sebagian</option>
            <option value="belum_terbit">Belum Terbit</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[44rem] text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Unit Kerja</th>
              <th className="px-4 py-3 font-medium">Periode</th>
              <th className="px-4 py-3 font-medium">Status Pengesahan</th>
              <th className="px-4 py-3 font-medium">Slip Terbit / Total</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-xs text-muted-foreground">
                  <Receipt className="mx-auto mb-2 size-8 opacity-40" />
                  Tidak ada data slip yang sesuai dengan filter.
                </td>
              </tr>
            ) : (
              rows.map(({ item, brutoDisahkan, terbit, gagal, total, slipStatus }) => {
                const pct = total > 0 ? Math.round((terbit / total) * 100) : 0
                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      !brutoDisahkan
                        ? "bg-muted/30 text-muted-foreground opacity-70"
                        : "hover:bg-muted/20"
                    }`}
                  >
                    <td className="px-4 py-3">
                      <p className={`text-sm font-semibold ${!brutoDisahkan ? "text-muted-foreground" : "text-foreground"}`}>
                        {item.unit}
                      </p>
                      <p className="text-[11px] font-mono text-muted-foreground">{item.id}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">{item.periode}</td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        <StatusBadge status={item.status} />
                        {!brutoDisahkan && (
                          <p className="text-[10px] text-muted-foreground italic">
                            P1 Bruto belum disahkan
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 w-48">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium">
                            {terbit} / {total}
                          </span>
                          <span className="text-[11px] text-muted-foreground">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full transition-all ${
                              gagal > 0 ? "bg-amber-500" : "bg-emerald-600"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {gagal > 0 && (
                          <p className="flex items-center gap-1 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                            <AlertTriangle className="size-3" /> {gagal} slip gagal terbit
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {slipStatus === "terbit" ? (
                        <Badge className="bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60 text-[11px]">
                          Terbit
                        </Badge>
                      ) : slipStatus === "gagal_sebagian" ? (
                        <Badge className="bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800/60 text-[11px]">
                          Gagal Sebagian
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300 border-slate-200 dark:border-border text-[11px]">
                          Belum Terbit
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button asChild variant={brutoDisahkan ? "outline" : "ghost"} size="sm" className="h-8 text-xs">
                        <Link to={`/upt-remunerasi/slip/${encodeURIComponent(item.id)}`}>Buka</Link>
                      </Button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
