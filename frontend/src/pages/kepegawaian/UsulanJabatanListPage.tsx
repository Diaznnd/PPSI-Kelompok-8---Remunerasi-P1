import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Loader2, Plus, Search, XCircle } from "lucide-react"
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

// Mapping status backend ke frontend
const statusMap: Record<string, StatusUsulan> = {
  "diajukan": "Diajukan",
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
  const rows = useMemo(() => usulan.filter((u) => tab === "semua" || u.status === tab).filter((u) => (u.nama + u.id).toLowerCase().includes(q.toLowerCase())), [usulan, tab, q])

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
        {/* Ringkasan Status Usulan - Per Tahap */}
        <Panel>
          <h2 className="mb-3 font-semibold">Ringkasan Status Usulan</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-sky-700">Diajukan</p>
                  <p className="mt-1 text-2xl font-bold text-sky-900">{hitung("Diajukan")}</p>
                </div>
                <div className="flex size-10 items-center justify-center rounded-full bg-sky-200/60 text-sky-800 font-bold text-sm">1</div>
              </div>
              <p className="mt-2 text-xs text-sky-600">Bidang Kepegawaian</p>
            </div>

            <div className="rounded-lg border border-purple-200 bg-purple-50/50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-purple-700">Diperiksa Verifikator</p>
                  <p className="mt-1 text-2xl font-bold text-purple-900">
                    {hitung("Diajukan") + hitung("Dikembalikan")}
                  </p>
                </div>
                <div className="flex size-10 items-center justify-center rounded-full bg-purple-200/60 text-purple-800 font-bold text-sm">2</div>
              </div>
              <p className="mt-2 text-xs text-purple-600">Pemeriksaan dokumen</p>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-amber-700">Penetapan UPT</p>
                  <p className="mt-1 text-2xl font-bold text-amber-900">{hitung("Disetujui Verifikator")}</p>
                </div>
                <div className="flex size-10 items-center justify-center rounded-full bg-amber-200/60 text-amber-800 font-bold text-sm">3</div>
              </div>
              <p className="mt-2 text-xs text-amber-600">UPT Remunerasi</p>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-emerald-700">Ditetapkan</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-900">{hitung("Ditetapkan")}</p>
                </div>
                <div className="flex size-10 items-center justify-center rounded-full bg-emerald-200/60 text-emerald-800 font-bold text-sm">✓</div>
              </div>
              <p className="mt-2 text-xs text-emerald-600">Dipakai perhitungan P1</p>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="inline-block size-1.5 rounded-full bg-muted-foreground/40"></span>
            Setiap usulan memiliki progress independen. Lihat detail untuk progress spesifik.
          </p>
        </Panel>

        {kembali.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <div className="flex gap-2 text-xs text-red-800">
              <XCircle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">{kembali.length} usulan dikembalikan Verifikator</p>
                <p>{kembali[0].nama}: {kembali[0].catatanKembali}</p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="border-red-300 text-red-700"><Link to={`/kepegawaian/usulan/${kembali[0].rawId}`}>Perbaiki Sekarang</Link></Button>
          </div>
        )}

        <TabBar<"semua" | StatusUsulan>
          aktif={tab} onChange={setTab}
          tabs={[["semua", `Semua (${usulan.length})`], ["Diajukan", `Diajukan (${hitung("Diajukan")})`], ["Dikembalikan", `Dikembalikan (${hitung("Dikembalikan")})`], ["Disetujui Verifikator", `Disetujui Verifikator (${hitung("Disetujui Verifikator")})`], ["Ditetapkan", `Ditetapkan (${hitung("Ditetapkan")})`]]}
        />

        <Panel className="space-y-4 p-4">
          <div className="relative max-w-xs"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Cari pegawai atau nomor usulan" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[56rem] text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                <tr>{["Pegawai", "Perubahan", "Jenis", "Mulai berlaku", "Dokumen", "Status", "Aksi"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-muted-foreground">Tidak ada usulan pada tampilan ini.</td></tr>}
                {rows.map((u) => (
                  <tr key={u.rawId || u.id} className="border-t odd:bg-muted/20">
                    <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar nama={u.nama} /><div><p className="font-semibold">{u.nama}</p><p className="text-[10px] text-muted-foreground">#{u.id}</p></div></div></td>
                    <td className="px-4 py-3 text-muted-foreground">{u.lama.jabatan} {u.lama.grade} <span className="mx-1">→</span> <b className="text-foreground">{u.baru.jabatan} {u.baru.grade}</b></td>
                    <td className="px-4 py-3">{u.jenis}</td>
                    <td className="px-4 py-3">{u.mulai}</td>
                    <td className="px-4 py-3 text-muted-foreground">SK • SPMT</td>
                    <td className="px-4 py-3"><Badge variant="outline" className={cn(warnaUsulan[u.status])}>{u.status}</Badge></td>
                    <td className="px-4 py-3 font-semibold text-primary"><Link to={`/kepegawaian/usulan/${u.rawId || u.id}`} className="hover:underline">{u.status === "Dikembalikan" ? "Perbaiki" : "Lihat"}</Link></td>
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
