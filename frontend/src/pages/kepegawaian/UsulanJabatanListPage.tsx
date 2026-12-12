import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowRightLeft, CheckCircle2, Clock, FileText, Loader2, Plus, Search, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, TabBar } from "@/components/kepegawaian/ui"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { warnaUsulan } from "@/components/kepegawaian/warna"
import type { StatusUsulan } from "@/types/kepegawaian"
import { cn } from "@/lib/utils"
import { olehPelaku, terakhirOleh } from "@/lib/pelaku"
import { kepegawaianService } from "@/services/kepegawaianService"
import { aksiLunak } from "@/lib/aksi"

// Mapping status backend ke frontend - Updated untuk alur baru
const statusMap: Record<string, string> = {
  "diajukan": "Diajukan",
  "menunggu_pj": "Menunggu PJ Unit",
  "menunggu_kepegawaian_tujuan": "Menunggu Kepegawaian Tujuan",
  "disetujui_pj": "Disetujui PJ Unit",
  "ditolak_pj": "Ditolak PJ Unit",
  "ditolak_tujuan": "Ditolak Unit Tujuan",
  "dikembalikan": "Dikembalikan",
  "disetujui_verifikator": "Disetujui Verifikator",
  "ditetapkan": "Ditetapkan",
}

export default function UsulanJabatanListPage() {
  const [loading, setLoading] = useState(true)
  const [usulan, setUsulan] = useState<any[]>([])
  const [tab, setTab] = useState<"semua" | StatusUsulan>("semua")
  const [q, setQ] = useState("")
  const [processingId, setProcessingId] = useState<number | string | null>(null)

  const fetchUsulan = async () => {
    try {
      setLoading(true)
      const res = await kepegawaianService.getUsulanList()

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
        dokumen_sk: u.dokumen ?? null,
        dokumen_spmt: u.dokumen_spmt ?? null,
        isMutasiMasuk: Boolean(u.is_mutasi_masuk),
        bisaTerimaMutasi: Boolean(u.bisa_terima_mutasi),
        unitBaruNama: u.unit_baru_nama || "",
        diputuskanOleh: u.diputuskan_oleh || "",
        diputuskanAt: u.diputuskan_at || "",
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

  useEffect(() => {
    fetchUsulan()
  }, [])

  const handleTerimaMutasi = async (rawId: number | string) => {
    try {
      setProcessingId(rawId)
      const res = await kepegawaianService.terimaMutasiUsulan(rawId)
      toast.success(res?.message || "Mutasi pegawai disetujui dan ditetapkan.")
      await fetchUsulan()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal menyetujui mutasi pegawai.")
    } finally {
      setProcessingId(null)
    }
  }

  const handleTolakMutasi = async (rawId: number | string) => {
    const alasan = window.prompt("Masukkan alasan penolakan mutasi (minimal 5 karakter):")
    if (!alasan || alasan.trim().length < 5) {
      if (alasan !== null) toast.error("Alasan penolakan minimal 5 karakter.")
      return
    }
    try {
      setProcessingId(rawId)
      const res = await kepegawaianService.tolakMutasiUsulan(rawId, alasan.trim())
      toast.success(res?.message || "Usulan mutasi ditolak.")
      await fetchUsulan()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal menolak mutasi pegawai.")
    } finally {
      setProcessingId(null)
    }
  }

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
        {/* Ringkasan Status Usulan - Selaras Tema Beranda */}
        <Panel>
          <h2 className="mb-3 font-semibold">Ringkasan Status Usulan</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-start justify-between">
                <p className="text-xs font-medium text-muted-foreground">Menunggu PJ Unit</p>
                <span className="rounded-lg bg-primary/10 p-2 text-primary">
                  <Clock className="size-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-foreground">
                {usulan.filter(u => u.status === "Menunggu PJ Unit" || u.status === "menunggu_pj").length}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Menunggu persetujuan PJ Unit</p>
            </div>

            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-start justify-between">
                <p className="text-xs font-medium text-muted-foreground">Menunggu Unit Tujuan</p>
                <span className="rounded-lg bg-primary/10 p-2 text-primary">
                  <ArrowRightLeft className="size-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-foreground">
                {usulan.filter(u => u.status === "Menunggu Kepegawaian Tujuan" || u.status === "menunggu_kepegawaian_tujuan").length}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">Mutasi menunggu persetujuan tujuan</p>
            </div>

            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-start justify-between">
                <p className="text-xs font-medium text-muted-foreground">Ditetapkan (Disetujui PJ Unit)</p>
                <span className="rounded-lg bg-primary/10 p-2 text-primary">
                  <CheckCircle2 className="size-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-foreground">
                {usulan.filter(u => u.status === "Ditetapkan" || u.status === "ditetapkan").length}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {terakhirOleh(
                  usulan.filter((u) => u.status === "Ditetapkan" || u.status === "ditetapkan"),
                  (u) => ({ nama: u.diputuskanOleh, waktu: u.diputuskanAt }),
                ).replace("Terakhir oleh", "Terakhir disetujui PJ Unit:") || "Disetujui PJ Unit, dipakai perhitungan P1"}
              </p>
            </div>

            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-start justify-between">
                <p className="text-xs font-medium text-muted-foreground">Ditolak PJ Unit / Unit Tujuan</p>
                <span className="rounded-lg bg-primary/10 p-2 text-primary">
                  <XCircle className="size-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-foreground">
                {usulan.filter(u => u.status === "Ditolak PJ Unit" || u.status === "Ditolak Unit Tujuan" || u.status === "Dikembalikan").length}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {terakhirOleh(
                  usulan.filter((u) => u.status === "Ditolak PJ Unit" || u.status === "Ditolak Unit Tujuan" || u.status === "Dikembalikan"),
                  (u) => ({ nama: u.diputuskanOleh, waktu: u.diputuskanAt }),
                ).replace("Terakhir oleh", "Terakhir ditolak:") || "Perlu perbaikan berkas/data"}
              </p>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="inline-block size-1.5 rounded-full bg-primary/60"></span>
            Alur: Kepegawaian → PJ Unit → (Mutasi: Kepegawaian Tujuan) → Pembaruan Data Master Otomatis.
          </p>
        </Panel>

        {usulan.filter(u => u.status === "Ditolak PJ Unit" || u.status === "Dikembalikan").length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 p-4">
            <div className="flex gap-2 text-xs text-red-800 dark:text-red-200">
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
              <Button asChild variant="outline" size="sm" className="border-red-300 dark:border-red-700/70 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/40">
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
                        {!u.dokumen_sk && !u.dokumen_spmt && <span className="text-amber-600 dark:text-amber-400">Belum ada</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className={cn("text-[10px] px-2 py-0.5", warnaUsulan[u.status] || "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200")}>
                          {u.status}
                        </Badge>
                        {u.diputuskanOleh && (
                          <span className="w-full text-[10px] text-muted-foreground">{olehPelaku(u.diputuskanOleh, u.diputuskanAt)}</span>
                        )}
                        {u.isMutasiMasuk && (
                          <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[10px] px-1.5 py-0.5">
                            Mutasi Masuk
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {u.bisaTerimaMutasi && (
                          <>
                            <Button
                              size="sm"
                              disabled={processingId === (u.rawId || u.id)}
                              onClick={() => handleTerimaMutasi(u.rawId || u.id)}
                              className="h-7 px-2.5 text-[11px] gap-1"
                            >
                              <CheckCircle2 className="size-3.5" /> Terima
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={processingId === (u.rawId || u.id)}
                              onClick={() => handleTolakMutasi(u.rawId || u.id)}
                              className="h-7 px-2 text-[11px] text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              Tolak
                            </Button>
                          </>
                        )}
                        <Link
                          to={`/kepegawaian/usulan/${u.rawId || u.id}`}
                          className={aksiLunak("primary", "text-[11px]")}
                        >
                          {(u.status === "Ditolak PJ Unit" || u.status === "Ditolak Unit Tujuan" || u.status === "Dikembalikan") ? "Perbaiki" : "Lihat"}
                        </Link>
                      </div>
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
