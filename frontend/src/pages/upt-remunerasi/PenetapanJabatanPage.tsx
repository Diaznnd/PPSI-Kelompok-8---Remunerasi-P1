import { useState, useMemo, useEffect } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, Loader2, Search } from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  DataTable,
  StatusBadge,
  Button,
  Input,
  type ColumnDef,
} from "./components"
import type { UsulanJabatanDetailItem } from "@/types/upt"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"

export default function PenetapanJabatanPage() {
  const [loading, setLoading] = useState(true)
  const [usulanList, setUsulanList] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState<"menunggu" | "semua">("menunggu")
  const [search, setSearch] = useState("")
  const [unitFilter, setUnitFilter] = useState("semua")
  const [statusFilter, setStatusFilter] = useState("semua")

  useEffect(() => {
    fetchUsulan()
  }, [])

  const fetchUsulan = async () => {
    try {
      setLoading(true)
      const res = await uptRemunerasiService.getPenetapanJabatanList()
      
      // Map API response to frontend format
      const list = Array.isArray(res?.data) ? res.data : []
      const mappedData = list.map((u: any) => {
        const jabatanLamaNama = typeof u.jabatan_lama === "object" ? u.jabatan_lama?.nama : u.jabatan_lama
        const gradeLama = typeof u.jabatan_lama === "object" ? u.jabatan_lama?.grade : "-"
        const jabatanBaruNama = typeof u.jabatan_baru === "object" ? u.jabatan_baru?.nama : u.jabatan_baru
        const gradeBaru = typeof u.jabatan_baru === "object" ? u.jabatan_baru?.grade : (u.grade_baru ?? "-")
        return {
          id: u.nomor_usulan || String(u.id),
          nip: u.nip || u.NIP || "-",
          pegawai: u.nama || u.pegawai?.nama || u.nip || u.NIP || "-",
          unit: u.unit || u.unit_nama || "-",
          lama: jabatanLamaNama && jabatanLamaNama !== "-" ? `${jabatanLamaNama} (${gradeLama})` : "-",
          baru: jabatanBaruNama ? `${jabatanBaruNama} (${gradeBaru})` : "-",
          mulai: u.tanggal_berlaku || "-",
          diajukan: u.diajukan_pada || u.diajukan_at || "-",
          status: u.status,
          rawId: u.id,
        }
      })
      
      setUsulanList(mappedData)
    } catch (error) {
      console.error("Error fetching usulan:", error)
      toast.error("Gagal memuat usulan.")
      setUsulanList([])
    } finally {
      setLoading(false)
    }
  }

  const menungguCount = useMemo(
    () => usulanList.filter((u) => u.status === "menunggu_pj" || u.status === "disetujui_pj").length,
    [usulanList]
  )

  const filteredData = useMemo(() => {
    return usulanList.filter((item) => {
      if (activeTab === "menunggu" && item.status !== "menunggu_pj" && item.status !== "disetujui_pj") return false

      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.pegawai.toLowerCase().includes(q) ||
        item.nip.includes(q) ||
        item.lama.toLowerCase().includes(q) ||
        item.baru.toLowerCase().includes(q)

      const matchUnit = unitFilter === "semua" || item.unit === unitFilter
      const matchStatus = statusFilter === "semua" || item.status === statusFilter

      return matchSearch && matchUnit && matchStatus
    })
  }, [usulanList, activeTab, search, unitFilter, statusFilter])

  const columns: ColumnDef<UsulanJabatanDetailItem>[] = [
    {
      header: "Nomor Usulan",
      cell: (item) => <span className="font-mono font-semibold text-xs text-primary">{item.id}</span>,
      className: "w-28",
    },
    {
      header: "Nama & NIP",
      cell: (item) => (
        <div>
          <p className="font-semibold text-sm text-foreground">{item.pegawai}</p>
          <p className="text-xs font-mono text-muted-foreground">{item.nip}</p>
        </div>
      ),
    },
    {
      header: "Unit",
      accessorKey: "unit",
      className: "text-xs text-muted-foreground",
    },
    {
      header: "Jabatan/Grade Lama → Baru",
      cell: (item) => (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">{item.lama}</span>
          <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="font-semibold text-foreground">{item.baru}</span>
        </div>
      ),
    },
    {
      header: "Berlaku Mulai",
      accessorKey: "mulai",
      className: "text-xs whitespace-nowrap",
    },
    {
      header: "Status",
      cell: (item) => <StatusBadge status={item.status} />,
      className: "w-32",
    },
    {
      header: "Aksi",
      cell: (item) => {
        // Read-only mode: semua usulan hanya bisa dilihat
        return (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 text-xs"
          >
            <Link to={`/upt-remunerasi/penetapan/${item.rawId || item.id}`}>
              Lihat Detail
            </Link>
          </Button>
        )
      },
      className: "w-28",
    },
  ]

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <PageHeader
          title="Log Usulan Perubahan Jabatan / Grade"
          subtitle="Melihat histori usulan perubahan jabatan dan grade pegawai. Penetapan dilakukan otomatis setelah PJ Unit menyetujui usulan."
        />
        <span className="shrink-0 rounded-full border border-blue-600 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600">
          READ-ONLY
        </span>
      </div>

      <div className="flex border-b">
        <button
          onClick={() => setActiveTab("menunggu")}
          className={`flex items-center gap-2 border-b-2 px-6 py-3 text-sm font-semibold transition-colors ${
            activeTab === "menunggu"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Menunggu PJ / Disetujui PJ
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
            {menungguCount}
          </span>
        </button>
        <button
          onClick={() => setActiveTab("semua")}
          className={`flex items-center gap-2 border-b-2 px-6 py-3 text-sm font-semibold transition-colors ${
            activeTab === "semua"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Semua Usulan ({usulanList.length})
        </button>
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Cari nomor usulan, nama, NIP, jabatan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Unit Kerja</option>
            {Array.from(new Set(usulanList.map((u) => u.unit).filter(Boolean))).map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            disabled={activeTab === "menunggu"}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs disabled:opacity-50"
          >
            <option value="semua">Semua Status</option>
            <option value="menunggu_pj">Menunggu PJ Unit</option>
            <option value="disetujui_pj">Disetujui PJ Unit</option>
            <option value="ditetapkan">Ditetapkan</option>
            <option value="ditolak_pj">Ditolak PJ Unit</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredData}
        emptyText="Tidak ada usulan perubahan jabatan yang sesuai."
      />
    </div>
  )
}
