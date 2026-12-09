import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Loader2, Plus, Search, XCircle, FileText } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, TabBar } from "@/components/kepegawaian/ui"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { warnaUsulan } from "@/components/kepegawaian/warna"
import type { StatusUsulan } from "@/types/kepegawaian"
import { cn } from "@/lib/utils"
import { kepegawaianService } from "@/services/kepegawaianService"

// Mapping status backend ke frontend - Updated untuk alur baru
const statusMap: Record<string, string> = {
  "diajukan": "Diajukan",
  "menunggu_pj": "Menunggu PJ Unit",
  "disetujui_pj": "Disetujui PJ Unit",
  "ditolak_pj": "Ditolak PJ Unit",
  "dikembalikan": "Dikembalikan",
  "disetujui_verifikator": "Disetujui Verifikator",
  "ditetapkan": "Ditetapkan",
}

export default function UsulanJabatanListPage() {
  const [loading, setLoading] = useState(true)
  const [usulan, setUsulan] = useState<any[]>([])
  const [tab, setTab] = useState<"semua" | StatusUsulan>("semua")
  const [q, setQ] = useState("")

  useEffect(() => {
    const fetchUsulan = async () => {
      try {
        setLoading(true)
        const res = await kepegawaianService.getUsulanList()
        
        // Backend sudah mengirim data dalam format yang sesuai
        // Mapping ulang hanya untuk memastikan kompatibilitas
        const mappedData = res.data.map((u: any) => ({
          id: u.kode_usulan || u.nomor_urutan || `USL-${u.id}`,
          nama: u.nama_pegawai || u.nama,
          lama: {
            jabatan: u.jabatan_lama?.nama || u.lama?.jabatan || "",
            grade: u.jabatan_lama?.grade_num || u.lama?.grade || u.jabatan_lama?.grade || "",
          },
          baru: {
            jabatan: u.jabatan_baru?.nama || u.baru?.jabatan || "",
            grade: u.jabatan_baru?.grade_num || u.baru?.grade || u.jabatan_baru?.grade || "",
          },
          jenis: u.jenis || "Promosi",
          mulai: u.mulai || (u.tanggal_berlaku ? new Date(u.tanggal_berlaku).toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'}) : ""),
          status: u.status_label || (statusMap[u.status] || u.status),
          catatanKembali: u.catatan_verifikator || u.catatanKembali || "",
          diajukan_at: u.diajukan_at,
          rawId: u.id,
        }))
        
        setUsulan(mappedData)
      } catch (error) {
        console.error("Error fetching usulan:", error)
        toast.error("Gagal memuat usulan dari database.")
        setUsulan([])
      } finally {
        setLoading(false)
      }
    }

    fetchUsulan()
  }, [])

  const hitung = (s: StatusUsulan) => usulan.filter((u) => u.status === s).length
  const kembali = usulan.filter((u) => u.status === "Dikembalikan")
  const rows = useMemo(() => {
    let filtered = usulan
    
    if (tab !== "semua") {
      if (tab === "Ditolak PJ Unit") {
        filtered = filtered.filter((u) => u.status === "Ditolak PJ Unit" || u.status === "Dikembalikan")
      } else {
        filtered = filtered.filter((u) => u.status === tab)
      }
    }
    
    if (q) {
      filtered = filtered.filter((u) => (u.nama + u.id).toLowerCase().includes(q.toLowerCase()))
    }
    
    return filtered
  }, [usulan, tab, q])

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <>
      <PageHeading
        title="Usulan Jabatan/Grade"
        desc="Ajukan perubahan jabatan dan grade untuk periode penetapan mendatang. Usulan ditetapkan akan dipakai untuk perhitungan P1 bulan yang sesuai."
        action={<Button asChild><Link to="/kepegawaian/usulan/baru"><Plus /> Buat Usulan</Link></Button>}
      />
      <div className="space-y-5">
        {/* Ringkasan Status Usulan - Per Tahap (Updated Flow) */}
        <Panel>
          <h2 className="mb-3 font-semibold">Ringkasan Status Usulan</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            {/* Card 1: Menunggu PJ Unit */}
            <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <p className="text-xs text-sky-700 mb-1">Menunggu PJ Unit</p>
                  <p className="text-3xl font-bold text-sky-900">
                    {usulan.filter(u => u.status === "Menunggu PJ Unit" || u.status === "menunggu_pj").length}
                  </p>
                </div>
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sky-200/70 text-sky-800 font-bold text-sm">
                  1
                </div>
              </div>
              <p className="mt-2 text-xs text-sky-600">Approval PJ Unit</p>
            </div>

            {/* Card 2: Disetujui PJ Unit */}
            <div className="rounded-lg border border-purple-200 bg-purple-50/50 p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <p className="text-xs text-purple-700 mb-1">Disetujui PJ Unit</p>
                  <p className="text-3xl font-bold text-purple-900">
                    {usulan.filter(u => u.status === "Disetujui PJ Unit" || u.status === "disetujui_pj").length}
                  </p>
                </div>
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-purple-200/70 text-purple-800 font-bold text-sm">
                  2
                </div>
              </div>
              <p className="mt-2 text-xs text-purple-600">Sedang diproses</p>
            </div>

            {/* Card 3: Ditetapkan */}
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <p className="text-xs text-emerald-700 mb-1">Ditetapkan</p>
                  <p className="text-3xl font-bold text-emerald-900">
                    {usulan.filter(u => u.status === "Ditetapkan" || u.status === "ditetapkan").length}
                  </p>
                </div>
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-200/70 text-emerald-800 font-bold">
                  ✓
                </div>
              </div>
              <p className="mt-2 text-xs text-emerald-600">Dipakai perhitungan P1</p>
            </div>

            {/* Card 4: Ditolak */}
            <div className="rounded-lg border border-red-200 bg-red-50/50 p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <p className="text-xs text-red-700 mb-1">Ditolak</p>
                  <p className="text-3xl font-bold text-red-900">
                    {usulan.filter(u => u.status === "Ditolak PJ Unit" || u.status === "Dikembalikan").length}
                  </p>
                </div>
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-200/70 text-red-800 font-bold text-lg">
                  ×
                </div>
              </div>
              <p className="mt-2 text-xs text-red-600">Perlu revisi</p>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="inline-block size-1.5 rounded-full bg-muted-foreground/40"></span>
            Alur baru: Kepegawaian → PJ Unit → Auto Penetapan. Lihat detail untuk progress spesifik.
          </p>
        </Panel>

        {usulan.filter(u => u.status === "Ditolak PJ Unit" || u.status === "Dikembalikan").length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <div className="flex gap-2 text-xs text-red-800">
              <XCircle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  {usulan.filter(u => u.status === "Ditolak PJ Unit" || u.status === "Dikembalikan").length} usulan ditolak PJ Unit
                </p>
                {kembali.length > 0 && (
                  <p className="mt-1">
                    {kembali[0].nama}: {kembali[0].catatanKembali || "Perlu diperbaiki"}
                  </p>
                )}
              </div>
            </div>
            {kembali.length > 0 && (
              <Button asChild variant="outline" size="sm" className="border-red-300 text-red-700 hover:bg-red-100">
                <Link to={`/kepegawaian/usulan/${kembali[0].rawId}`}>Perbaiki Sekarang</Link>
              </Button>
            )}
          </div>
        )}

        <TabBar<"semua" | StatusUsulan>
          aktif={tab} onChange={setTab}
          tabs={[
            ["semua", `Semua (${usulan.length})`], 
            ["Menunggu PJ Unit", `Menunggu PJ (${usulan.filter(u => u.status === "Menunggu PJ Unit" || u.status === "menunggu_pj").length})`], 
            ["Disetujui PJ Unit", `Disetujui PJ (${usulan.filter(u => u.status === "Disetujui PJ Unit" || u.status === "disetujui_pj").length})`], 
            ["Ditetapkan", `Ditetapkan (${usulan.filter(u => u.status === "Ditetapkan" || u.status === "ditetapkan").length})`],
            ["Ditolak PJ Unit", `Ditolak (${usulan.filter(u => u.status === "Ditolak PJ Unit" || u.status === "Dikembalikan" || u.status === "ditolak_pj").length})`]
          ]}
        />

        <Panel className="space-y-4 p-4">
          <div className="relative max-w-xs"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Cari pegawai atau nomor usulan" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[56rem] text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Pegawai</th>
                  <th className="px-4 py-3 font-medium">Perubahan</th>
                  <th className="px-4 py-3 font-medium">Jenis</th>
                  <th className="px-4 py-3 font-medium">Mulai berlaku</th>
                  <th className="px-4 py-3 font-medium">Dokumen</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-muted-foreground">
                      Tidak ada usulan pada tampilan ini.
                    </td>
                  </tr>
                )}
                {rows.map((u) => (
                  <tr key={u.rawId || u.id} className="border-t hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar nama={u.nama} />
                        <div>
                          <p className="font-semibold leading-tight">{u.nama}</p>
                          <p className="text-[10px] text-muted-foreground">#{u.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="text-muted-foreground">
                          {u.lama.jabatan} {u.lama.grade}
                        </span>
                        <span className="text-muted-foreground">→</span>
                        <span className="font-semibold text-foreground">
                          {u.baru.jabatan} {u.baru.grade}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-[11px]">{u.jenis}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-[11px]">{u.mulai}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        {u.dokumen_sk?.nama_file && (
                          <span className="inline-flex items-center">
                            <FileText className="size-3 mr-0.5" />
                            SK
                          </span>
                        )}
                        {u.dokumen_sk && u.dokumen_spmt && <span>•</span>}
                        {u.dokumen_spmt?.nama_file && (
                          <span className="inline-flex items-center">
                            <FileText className="size-3 mr-0.5" />
                            SPMT
                          </span>
                        )}
                        {!u.dokumen_sk && !u.dokumen_spmt && <span className="text-amber-600">Belum ada</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={cn("text-[10px] px-2 py-0.5", warnaUsulan[u.status])}>
                        {u.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Link 
                        to={`/kepegawaian/usulan/${u.rawId || u.id}`} 
                        className="text-[11px] font-semibold text-primary hover:underline"
                      >
                        {(u.status === "Ditolak PJ Unit" || u.status === "Dikembalikan") ? "Perbaiki" : "Lihat"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  )
}
