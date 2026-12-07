import { useState, useMemo, useEffect } from "react"
import { Link } from "react-router-dom"
import { Search, Calculator, CheckCircle2, Clock, Loader2 } from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  StatCard,
  DataTable,
  StatusBadge,
  Button,
  Input,
  RupiahText,
  usePeriode,
  type ColumnDef,
} from "./components"
import {
  type UPTPengajuan,
} from "@/types/upt"
import { rupiah } from "@/lib/format"
import { buatDaftarPeriode, kodeKeLabelPeriode } from "@/lib/periode"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"

export default function HitungPajakPage() {
  const { periode: activePeriode } = usePeriode()
  const [periodeFilter, setPeriodeFilter] = useState(activePeriode || "semua")
  const [unitFilter, setUnitFilter] = useState("semua")
  const [statusFilter, setStatusFilter] = useState("semua")
  const [search, setSearch] = useState("")
  const [data, setData] = useState<UPTPengajuan[]>([])
  const [loading, setLoading] = useState(true)
  
  // Generate period list dynamically
  const periodeUPT = useMemo(() => buatDaftarPeriode(12), [])

  // Fetch data from API
  useEffect(() => {
    const fetchHitungPajakList = async () => {
      try {
        setLoading(true)
        const periode = periodeFilter || activePeriode
        const response = await uptRemunerasiService.getHitungPajakList(periode)
        const rawList = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response)
          ? response
          : []

        const mappedData: UPTPengajuan[] = rawList.map((item: any) => ({
          id: String(item.id),
          unit:
            typeof item.unit === "string"
              ? item.unit
              : item.unit?.nama || item.unit_nama || "-",
          periode: kodeKeLabelPeriode(String(item.periode ?? "")),
          pegawai: Number(item.jumlah_pegawai ?? item.total_pegawai ?? 0),
          total: Number(item.total_bruto ?? item.total_p1_setelah_potongan ?? item.total ?? 0),
          netto: Number(item.total_netto ?? 0),
          status: item.status ?? "diajukan",
          bendahara: item.bendahara || item.bendahara_nama || "-",
          tanggalVerifikasi: item.tanggal_verifikasi || item.verified_at,
        }))
        setData(mappedData)
      } catch (error) {
        console.error("Error fetching hitung pajak list:", error)
        toast.error("Gagal memuat daftar pengajuan.")
        setData([])
      } finally {
        setLoading(false)
      }
    }

    fetchHitungPajakList()
  }, [periodeFilter, activePeriode])

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      const matchPeriode = periodeFilter === "semua" || item.periode === periodeFilter
      const matchUnit = unitFilter === "semua" || item.unit === unitFilter
      const matchStatus =
        statusFilter === "semua" ||
        item.status === statusFilter ||
        (statusFilter === "terverifikasi" && item.status === "diverifikasi")
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.unit.toLowerCase().includes(q) ||
        item.bendahara.toLowerCase().includes(q)

      return matchPeriode && matchUnit && matchStatus && matchSearch
    })
  }, [data, periodeFilter, unitFilter, statusFilter, search])

  const stats = useMemo(() => {
    const menunggu = data.filter(
      (p) => p.status === "terverifikasi" || p.status === "diverifikasi",
    ).length
    const sudahNetto = data.filter(
      (p) =>
        p.status === "disahkan" ||
        p.status === "netto_ditetapkan" ||
        p.status === "amprah_tersedia" ||
        p.status === "disetujui" ||
        p.status === "selesai",
    )
    const totalNetto = sudahNetto.reduce((acc, cur) => acc + cur.netto, 0)

    return {
      menunggu,
      nettoCount: sudahNetto.length,
      totalNetto,
    }
  }, [data])

  const columns: ColumnDef<UPTPengajuan>[] = [
    {
      header: "Unit Kerja",
      cell: (item) => (
        <div>
          <p className="font-semibold text-sm text-foreground">{item.unit}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{item.id}</p>
        </div>
      ),
    },
    {
      header: "Periode",
      accessorKey: "periode",
      className: "text-xs whitespace-nowrap",
    },
    {
      header: "Jumlah Pegawai",
      cell: (item) => <span className="text-xs font-medium">{item.pegawai} orang</span>,
      className: "w-32",
    },
    {
      header: "Total P1 Setelah Potongan",
      cell: (item) => <RupiahText value={item.total} className="text-xs" />,
    },
    {
      header: "Status",
      cell: (item) => <StatusBadge status={item.status} />,
      className: "w-36",
    },
    {
      header: "Aksi",
      cell: (item) => {
        const isTerverifikasi =
          item.status === "terverifikasi" || item.status === "diverifikasi"
        const isBelumSiap =
          item.status === "draft" ||
          item.status === "diajukan" ||
          item.status === "dikembalikan"

        return (
          <Button
            asChild
            variant={isTerverifikasi ? "default" : "outline"}
            size="sm"
            className="h-8 text-xs"
            title={isBelumSiap ? "Belum dapat diproses" : undefined}
          >
            <Link to={`/upt-remunerasi/hitung/${encodeURIComponent(item.id)}`}>
              {isTerverifikasi ? "Proses" : "Lihat"}
            </Link>
          </Button>
        )
      },
      className: "w-24",
    },
  ]

  return (
    <div className="space-y-6">
      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      )}
      
      {!loading && (
        <>
      <PageHeader
        title="Pengesahan Pengajuan P1 & Lembar Verifikasi (Bruto)"
        subtitle="Verifikasi dan pengesahan dokumen pengajuan P1 unit hingga nilai Bruto (Jumlah Kotor) sebelum pencairan di SAKU oleh Bendahara (BPP) unit."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Menunggu Penetapan (Terverifikasi)"
          value={`${stats.menunggu} Unit`}
          subtitle="Siap dihitung pajak & ditetapkan netto"
          icon={Clock}
        />
        <StatCard
          title="Netto Ditetapkan"
          value={`${stats.nettoCount} Unit`}
          subtitle="Sudah selesai penetapan netto / amprah"
          icon={CheckCircle2}
        />
        <StatCard
          title="Total P1 Netto Ditetapkan"
          value={rupiah(stats.totalNetto)}
          subtitle="Akumulasi unit yang sudah ditetapkan"
          icon={Calculator}
        />
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Cari kode, unit, bendahara..."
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
            {Array.from(new Set(data.map((item) => item.unit).filter(Boolean))).map((u) => (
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
            <option value="semua">Semua Status</option>
            <option value="terverifikasi">Terverifikasi (Siap Proses)</option>
            <option value="netto_ditetapkan">Netto Ditetapkan</option>
            <option value="amprah_tersedia">Amprah Tersedia</option>
            <option value="diajukan">Menunggu Verifikasi</option>
            <option value="dikembalikan">Dikembalikan</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredData}
        emptyText="Tidak ada pengajuan yang sesuai dengan filter."
      />
        </>
      )}
    </div>
  )
}
