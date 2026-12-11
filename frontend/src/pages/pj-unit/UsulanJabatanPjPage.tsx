import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { CheckCircle2, Clock, Eye, FileText, Loader2, Search, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { pjUnitService } from "@/services/pjUnitService"
import { cn } from "@/lib/utils"
import { olehPelaku, waktuPelaku } from "@/lib/pelaku"

interface UsulanJabatan {
  id: string
  raw_id: number
  nomor: string
  nama: string
  nip: string
  unit: string
  unit_baru?: string
  effective_unit?: string
  cutoff_mutasi?: "awal" | "akhir"
  jenis: string
  jabatanLama: string
  jabatanBaru: string
  gradeLama: number
  gradeBaru: number
  mulai: string
  diajukan: string
  status: string
  bisa_memutuskan: boolean
  diputuskan_oleh?: string | null
  diputuskan_at?: string | null
  sumber?: "kepegawaian" | "pegawai"
}

type Pelaku = { nama?: string | null; waktu?: string | null } | null

type StatsUsulan = {
  menunggu: number
  disetujui: number
  ditolak: number
  terakhir_disetujui?: Pelaku
  terakhir_ditolak?: Pelaku
  terakhir_diajukan?: string | null
}

export default function UsulanJabatanPjPage() {
  const [loading, setLoading] = useState(true)
  const [usulan, setUsulan] = useState<UsulanJabatan[]>([])
  const [statusFilter, setStatusFilter] = useState<string>("menunggu")
  const [jenisFilter, setJenisFilter] = useState<string>("semua")
  const [searchQuery, setSearchQuery] = useState("")
  const [stats, setStats] = useState<StatsUsulan>({
    menunggu: 0,
    disetujui: 0,
    ditolak: 0,
  })

  useEffect(() => {
    loadUsulan()
  }, [statusFilter, jenisFilter, searchQuery])

  const loadUsulan = async () => {
    try {
      setLoading(true)
      const params: Record<string, string> = {}
      if (statusFilter !== "semua") params.status = statusFilter
      if (jenisFilter !== "semua") params.jenis = jenisFilter
      if (searchQuery) params.q = searchQuery

      const res = await pjUnitService.getUsulanJabatanList(params)
      setUsulan(res.data || [])
      if (res.stats) setStats(res.stats)
    } catch (error: any) {
      console.error("Failed to load usulan:", error)
      toast.error(error.response?.data?.message || "Gagal memuat data usulan jabatan")
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase()
    if (s.includes("menunggu")) {
      return (
        <Badge variant="outline" className="border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px]">
          Menunggu Persetujuan PJ Unit
        </Badge>
      )
    }
    if (s.includes("disetujui") || s.includes("ditetapkan")) {
      return (
        <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px]">
          {s.includes("ditetapkan") ? "Disetujui PJ Unit & Ditetapkan" : "Disetujui PJ Unit"}
        </Badge>
      )
    }
    if (s.includes("ditolak")) {
      return (
        <Badge variant="outline" className="border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[10px]">
          Ditolak PJ Unit
        </Badge>
      )
    }
    return (
      <Badge variant="outline" className="text-[10px]">
        {status}
      </Badge>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="Persetujuan Usulan Jabatan/Grade"
        desc="Tinjau dan putuskan usulan perubahan jabatan pegawai yang diajukan oleh Bidang Kepegawaian."
      />

      {/* Ringkasan Status */}
      <div className="grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setStatusFilter("menunggu")}
          className={cn(
            "rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/30",
            statusFilter === "menunggu" && "border-primary ring-1 ring-primary"
          )}
        >
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-muted-foreground">Menunggu Persetujuan PJ Unit</p>
            <span className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-1.5 text-amber-700 dark:text-amber-300">
              <Clock className="size-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight">{stats.menunggu}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.terakhir_diajukan
              ? `Diajukan Kepegawaian · terakhir ${waktuPelaku(stats.terakhir_diajukan)}`
              : "Diajukan Kepegawaian, perlu ditinjau"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("disetujui")}
          className={cn(
            "rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/30",
            statusFilter === "disetujui" && "border-primary ring-1 ring-primary"
          )}
        >
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-muted-foreground">Disetujui PJ Unit</p>
            <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-1.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight">{stats.disetujui}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.terakhir_disetujui
              ? `Terakhir ${olehPelaku(stats.terakhir_disetujui.nama, stats.terakhir_disetujui.waktu)}`
              : "Usulan ditetapkan"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("ditolak")}
          className={cn(
            "rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/30",
            statusFilter === "ditolak" && "border-primary ring-1 ring-primary"
          )}
        >
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-muted-foreground">Ditolak PJ Unit</p>
            <span className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-1.5 text-rose-700 dark:text-rose-300">
              <XCircle className="size-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight">{stats.ditolak}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {stats.terakhir_ditolak
              ? `Terakhir ${olehPelaku(stats.terakhir_ditolak.nama, stats.terakhir_ditolak.waktu)}`
              : "Dikembalikan ke Kepegawaian"}
          </p>
        </button>
      </div>

      {/* Filter & Tabel Usulan */}
      <Panel className="space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-60 max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari nama atau NIP pegawai..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="semua">Semua Status</SelectItem>
              <SelectItem value="menunggu">Menunggu</SelectItem>
              <SelectItem value="disetujui">Disetujui</SelectItem>
              <SelectItem value="ditolak">Ditolak</SelectItem>
            </SelectContent>
          </Select>

          <Select value={jenisFilter} onValueChange={setJenisFilter}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Jenis Perubahan" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="semua">Semua Jenis</SelectItem>
              <SelectItem value="mutasi">Mutasi</SelectItem>
              <SelectItem value="promosi">Promosi</SelectItem>
              <SelectItem value="kenaikan_fungsional">Kenaikan Fungsional</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[54rem] text-xs">
            <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">No. Usulan</th>
                <th className="px-4 py-3 font-medium">Pegawai</th>
                <th className="px-4 py-3 font-medium">Perubahan Jabatan / Unit</th>
                <th className="px-4 py-3 font-medium">Jenis</th>
                <th className="px-4 py-3 font-medium">Berlaku Mulai</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin text-primary" />
                      Memuat daftar usulan jabatan...
                    </span>
                  </td>
                </tr>
              ) : usulan.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground">
                    <FileText className="mx-auto mb-2 size-7 text-muted-foreground/40" />
                    Tidak ada usulan jabatan pada filter ini.
                  </td>
                </tr>
              ) : (
                usulan.map((item) => (
                  <tr key={item.id} className="border-t hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 font-mono text-[11px] font-medium text-foreground">
                      {item.nomor}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{item.nama}</p>
                      <p className="text-[10px] font-mono text-muted-foreground">{item.nip}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1 text-[11px]">
                        <span className="text-muted-foreground">
                          {item.jabatanLama} (G{item.gradeLama})
                        </span>
                        <span className="text-muted-foreground">→</span>
                        <span className="font-semibold text-foreground">
                          {item.jabatanBaru} (G{item.gradeBaru})
                        </span>
                      </div>
                      {item.unit_baru && (
                        <p className="mt-0.5 text-[10px] text-sky-700 dark:text-sky-300">
                          Mutasi: {item.unit} → {item.unit_baru}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.jenis}
                      {item.sumber === "pegawai" && (
                        <Badge variant="outline" className="ml-1.5 border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[10px]">
                          Diajukan Pegawai
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.mulai}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {getStatusBadge(item.status)}
                      {item.diputuskan_oleh && (
                        <p className="mt-1 text-[10px] text-muted-foreground">{olehPelaku(item.diputuskan_oleh, item.diputuskan_at)}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button asChild size="sm" variant={item.bisa_memutuskan ? "default" : "outline"} className="h-7 px-2.5 text-[11px]">
                        <Link to={`/pj-unit/usulan-jabatan/${item.raw_id}`}>
                          <Eye className="mr-1 size-3.5" />
                          {item.bisa_memutuskan ? "Tinjau" : "Detail"}
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-muted-foreground">Menampilkan {usulan.length} usulan jabatan</p>
      </Panel>
    </div>
  )
}
