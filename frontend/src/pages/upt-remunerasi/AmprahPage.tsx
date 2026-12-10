import { useState, useMemo, useEffect } from "react"
import { Link } from "react-router-dom"
import { Search, Loader2 } from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  Button,
  Input,
  usePeriode,
  Status,
  Table,
  Row,
  Cell,
} from "./components"
import { rupiah } from "@/lib/format"
import type { UPTPengajuan } from "@/types/upt"
import { Badge } from "@/components/ui/badge"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"

type AmprahRecord = {
  pengajuan: UPTPengajuan
  nomorAmprah: string
  jenisAmprah: string
}

export default function AmprahPage() {
  const { periode: activePeriode } = usePeriode()
  const [loading, setLoading] = useState(true)
  const [records, setRecords] = useState<AmprahRecord[]>([])

  const [unitFilter, setUnitFilter] = useState("semua")
  const [periodeFilter, setPeriodeFilter] = useState(activePeriode || "semua")
  const [search, setSearch] = useState("")

  useEffect(() => {
    loadAmprahList()
  }, [activePeriode])

  const loadAmprahList = async () => {
    try {
      setLoading(true)
      const res = await uptRemunerasiService.getAmprahList(activePeriode)
      
      // Map API response
      const mapped: AmprahRecord[] = (res.data || []).map((item: any, idx: number) => {
        return {
          pengajuan: {
            id: String(item.id || item.pengajuan_id),
            unit: item.unit || item.unit_nama || "Universitas",
            periode: item.periode || activePeriode,
            pegawai: Number(item.jumlah ?? item.pegawai ?? item.jumlah_pegawai ?? 0),
            total: Number(item.total_bruto ?? item.total ?? item.p1_gross ?? 0),
            status: "amprah_tersedia",
            diajukanPada: item.terbit || item.diajukan_pada || "-",
          } as UPTPengajuan,
          nomorAmprah:
            item.nomor ||
            item.nomor_amprah ||
            `AMP-${String(item.id || idx + 1)}`,
          jenisAmprah: item.kelompok || item.jenis_amprah || "Reguler",
        }
      })
      
      setRecords(mapped)
    } catch (error: any) {
      console.error("Error loading amprah list:", error)
      toast.error("Gagal memuat daftar amprah")
      setRecords([])
    } finally {
      setLoading(false)
    }
  }

  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      const matchUnit = unitFilter === "semua" || rec.pengajuan.unit === unitFilter
      const matchPeriode = periodeFilter === "semua" || rec.pengajuan.periode === periodeFilter
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        rec.nomorAmprah.toLowerCase().includes(q) ||
        rec.pengajuan.unit.toLowerCase().includes(q)
      return matchUnit && matchPeriode && matchSearch
    })
  }, [records, unitFilter, periodeFilter, search])

  const unitOptions = useMemo(() => Array.from(new Set(records.map((r) => r.pengajuan.unit))), [records])
  const periodeOptions = useMemo(() => Array.from(new Set(records.map((r) => r.pengajuan.periode))), [records])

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
        title="Amprah & Lembar Verifikasi"
        subtitle="Amprah, Slip P1 Bruto, dan Lembar Verifikasi otomatis terbit saat pengajuan disahkan UPT Remunerasi."
      />

      <div className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Cari nomor amprah atau unit..."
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
            {unitOptions.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={periodeFilter}
            onChange={(e) => setPeriodeFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Periode</option>
            {periodeOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Table
        headers={[
          "Nomor Amprah",
          "Unit",
          "Periode",
          "Jumlah Pegawai",
          "Total Bruto",
          "Status",
          "Aksi",
        ]}
      >
        {filteredRecords.map((rec) => (
          <Row key={rec.pengajuan.id}>
            <Cell className="font-semibold">
              {rec.nomorAmprah}
              {rec.jenisAmprah !== "Reguler" && (
                <Badge variant="outline" className="ml-2 text-[10px]">
                  {rec.jenisAmprah}
                </Badge>
              )}
            </Cell>
            <Cell>{rec.pengajuan.unit}</Cell>
            <Cell>{rec.pengajuan.periode}</Cell>
            <Cell>{rec.pengajuan.pegawai}</Cell>
            <Cell className="font-semibold">{rupiah(rec.pengajuan.total)}</Cell>
            <Cell>
              <Status>Terbit</Status>
            </Cell>
            <Cell>
              <Button asChild variant="link" size="sm" className="px-0 font-medium text-primary">
                <Link to={`/upt-remunerasi/amprah/${encodeURIComponent(rec.pengajuan.id)}`}>
                  Buka
                </Link>
              </Button>
            </Cell>
          </Row>
        ))}
      </Table>

    </div>
  )
}
