import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { HasilPengaduanBadge, PageHeading, Panel, StatusBadge } from "@/components/pegawai/shared"
import { pegawaiService } from "@/services/pegawaiService"
import { aksiLunak } from "@/lib/aksi"

const STATUS = ["Diajukan", "Selesai"]

export default function PengaduanListPage() {
  const [status, setStatus] = useState("semua")
  const [allPengaduan, setAllPengaduan] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchPengaduan = async () => {
      try {
        setLoading(true)
        const result = await pegawaiService.getPengaduanList()
        setAllPengaduan(result)
      } catch (error) {
        console.error('Failed to load pengaduan:', error)
      } finally {
        setLoading(false)
      }
    }
    fetchPengaduan()
  }, [])

  const data = allPengaduan.filter(
    (p) => status === "semua" || p.StatusPengaduan === status
  )

  return (
    <div className="w-full space-y-6 pb-8">
      <PageHeading
        title="Pengaduan Absensi Saya"
        desc="Pantau pengaduan data absensi Anda sebelum disahkan oleh Penanggung Jawab Unit."
        action={
          <Button asChild>
            <Link to="/pegawai/pengaduan/baru">
              <Plus className="mr-1.5 size-4" /> Ajukan Pengaduan Absensi
            </Link>
          </Button>
        }
      />

      <Panel className="overflow-hidden p-0">
        <div className="flex flex-wrap gap-4 border-b bg-muted/20 p-4 sm:px-6">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="semua">Semua status</SelectItem>
                {STATUS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-muted-foreground">Memuat data...</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="pl-4">Nomor</TableHead>
                <TableHead>Tanggal</TableHead>
                <TableHead>Judul</TableHead>
                <TableHead>Periode</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-4 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                    Tidak ada pengaduan yang cocok dengan filter ini.
                  </TableCell>
                </TableRow>
              )}
              {data.map((p) => (
                <TableRow key={p.IDPengaduan}>
                  <TableCell className="pl-4 font-semibold">{p.NomorPengaduan}</TableCell>
                  <TableCell>{new Date(p.TanggalPengaduan).toLocaleDateString('id-ID')}</TableCell>
                  <TableCell className="max-w-56 whitespace-normal">{p.Judul || p.Isi}</TableCell>
                  <TableCell>{p.Periode}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={p.StatusPengaduan} />
                      <HasilPengaduanBadge status={p.StatusPengaduan ?? p.status} koreksiDiterapkan={p.koreksi_diterapkan} adaTanggal={!!p.tanggal_absensi} />
                    </div>
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <Link to={`/pegawai/pengaduan/${p.IDPengaduan}`} className={aksiLunak("primary")}>
                      Lihat Detail
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </div>
  )
}
