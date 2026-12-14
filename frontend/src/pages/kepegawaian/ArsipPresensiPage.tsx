import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Archive, CheckCircle2, Clock, Eye, FileSpreadsheet, Loader2, Search, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { kepegawaianService } from "@/services/kepegawaianService"

type ArsipItem = {
  id: number
  periode: string
  periode_label: string
  terkunci: boolean
  status: string
  status_approval: string
  file_name?: string | null
  jumlah_pegawai: number
  total_hadir: number
  total_tidak_hadir: number
  total_cuti: number
  submitted_by?: string | null
  submitted_at?: string | null
  approved_by?: string | null
  approved_at?: string | null
  catatan_approval?: string | null
}

function badgeApproval(status: string) {
  switch (status) {
    case "disetujui":
      return (
        <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px]">
          Disetujui PJ Unit
        </Badge>
      )
    case "menunggu_approval":
    case "diajukan":
      return (
        <Badge variant="outline" className="border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px]">
          Menunggu Approval
        </Badge>
      )
    case "ditolak":
      return (
        <Badge variant="outline" className="border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px]">
          Ditolak PJ Unit
        </Badge>
      )
    default:
      return (
        <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300 text-[11px]">
          Draft
        </Badge>
      )
  }
}

export default function ArsipPresensiPage() {
  const [loading, setLoading] = useState(true)
  const [unitNama, setUnitNama] = useState("Unit Kerja")
  const [items, setItems] = useState<ArsipItem[]>([])
  const [q, setQ] = useState("")
  const [statusFilter, setStatusFilter] = useState("semua")

  useEffect(() => {
    setLoading(true)
    kepegawaianService
      .getArsipPresensi()
      .then((res) => {
        setUnitNama(res?.unit_nama || "Unit Kerja")
        setItems(Array.isArray(res?.data) ? res.data : [])
      })
      .catch(() => {
        toast.error("Gagal memuat arsip rekap presensi.")
        setItems([])
      })
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase()
    return items.filter((item) => {
      const matchQuery =
        !query ||
        item.periode.toLowerCase().includes(query) ||
        item.periode_label.toLowerCase().includes(query) ||
        (item.file_name || "").toLowerCase().includes(query)
      const matchStatus = statusFilter === "semua" || item.status_approval === statusFilter
      return matchQuery && matchStatus
    })
  }, [items, q, statusFilter])

  const stats = useMemo(
    () => ({
      total: items.length,
      disetujui: items.filter((i) => i.status_approval === "disetujui").length,
      menunggu: items.filter((i) => ["menunggu_approval", "diajukan"].includes(i.status_approval)).length,
      ditolak: items.filter((i) => i.status_approval === "ditolak").length,
    }),
    [items]
  )

  return (
    <>
      <PageHeading
        title={`Arsip Rekap Presensi — ${unitNama}`}
        desc="Kumpulan arsip pengajuan rekap absensi seluruh periode/bulan yang telah tercatat. Halaman ini bersifat hanya-baca (tanpa aksi edit)."
      />

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [stats.total, "Total Periode Tersimpan", Archive, "text-primary bg-primary/10"],
            [stats.disetujui, "Disetujui PJ Unit", CheckCircle2, "text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/40"],
            [stats.menunggu, "Menunggu Persetujuan", Clock, "text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/40"],
            [stats.ditolak, "Ditolak / Perlu Perbaikan", XCircle, "text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/40"],
          ].map(([val, label, Icon, cls]: any) => (
            <Panel key={label} className="flex items-center gap-3 p-4">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${cls}`}>
                <Icon className="size-4" />
              </span>
              <div>
                <p className="text-xl font-bold leading-none">{val}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">{label}</p>
              </div>
            </Panel>
          ))}
        </div>

        <Panel className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-60 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Cari periode (mis. 2026-11 / November 2026) atau nama berkas..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-48 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="semua">Semua Status Approval</SelectItem>
                <SelectItem value="disetujui">Disetujui PJ Unit</SelectItem>
                <SelectItem value="menunggu_approval">Menunggu Approval</SelectItem>
                <SelectItem value="ditolak">Ditolak PJ Unit</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              <p className="text-xs font-medium">Memuat arsip rekap presensi...</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[54rem] text-xs">
                <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Periode Absensi</th>
                    <th className="px-4 py-3 font-medium">Pegawai</th>
                    <th className="px-4 py-3 font-medium">Ringkasan Hari</th>
                    <th className="px-4 py-3 font-medium">Status Approval</th>
                    <th className="px-4 py-3 font-medium">Diajukan / Disetujui</th>
                    <th className="px-4 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-muted-foreground">
                        <FileSpreadsheet className="mx-auto mb-2 size-6 text-muted-foreground/40" />
                        Belum ada arsip rekap presensi yang cocok.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((item) => (
                      <tr key={item.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{item.periode_label}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">{item.periode}</p>
                        </td>
                        <td className="px-4 py-3 tabular-nums font-medium">{item.jumlah_pegawai} org</td>
                        <td className="px-4 py-3 text-muted-foreground tabular-nums">
                          Hadir {item.total_hadir} · TH {item.total_tidak_hadir} · Cuti {item.total_cuti}
                        </td>
                        <td className="px-4 py-3">{badgeApproval(item.status_approval)}</td>
                        <td className="px-4 py-3 text-[11px] text-muted-foreground">
                          {item.approved_by ? (
                            <p>
                              Disetujui <strong className="text-foreground">{item.approved_by}</strong>
                              {item.approved_at ? ` · ${item.approved_at}` : ""}
                            </p>
                          ) : item.submitted_by ? (
                            <p>
                              Diajukan <strong className="text-foreground">{item.submitted_by}</strong>
                              {item.submitted_at ? ` · ${item.submitted_at}` : ""}
                            </p>
                          ) : (
                            <span>—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                            <Link to={`/kepegawaian/arsip-presensi/${encodeURIComponent(item.periode)}`}>
                              <Eye className="size-3.5" /> Lihat Detail
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}
