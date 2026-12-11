import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { 
  ArrowLeft, 
  CheckCircle2, 
  XCircle, 
  Building2, 
  FileText, 
  Download, 
  Loader2,
  AlertCircle,
  TrendingUp,
  Calendar,
  Eye,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { pjUnitService } from "@/services/pjUnitService"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"

interface UsulanDetail {
  id: string
  raw_id: number
  nomor: string
  nama: string
  nip: string
  unit: string
  unit_id: number
  unit_baru?: string
  unit_baru_id?: number
  effective_unit?: string
  cutoff_mutasi?: "awal" | "akhir"
  statusKepegawaian: string
  jenis: string
  jabatanLama: string
  jabatanBaru: string
  gradeLama: number
  gradeBaru: number
  nilaiLama: number
  nilaiBaru: number
  dampak: number
  mulai: string
  tanggal_berlaku: string
  diajukan: string
  diajukanOleh: string
  status: string
  status_raw: string
  catatan_pj?: string
  alasan?: string
  sumber?: "kepegawaian" | "pegawai"
  nomor_sk?: string | null
  catatan_kepegawaian?: string | null
  nomor_pak?: string | null
  dicocokkan_sumber?: string | null
  approved_by_pj?: string
  approved_by_pj_at?: string
  rejected_by_pj?: string
  rejected_by_pj_at?: string
  ditetapkan_at?: string
  bisa_memutuskan: boolean
  dokumen?: any
  dokumen_sk?: any
  dokumen_spmt?: any
}

export default function UsulanJabatanDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  
  const [loading, setLoading] = useState(true)
  const [usulan, setUsulan] = useState<UsulanDetail | null>(null)
  const [approveModalOpen, setApproveModalOpen] = useState(false)
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  
  const [catatan, setCatatan] = useState("")
  const [alasan, setAlasan] = useState("")
  
  // PDF viewer state
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false)
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [currentPdfDoc, setCurrentPdfDoc] = useState<{ title: string; url?: string } | null>(null)

  useEffect(() => {
    if (id) {
      loadDetail()
    }
  }, [id])

  const loadDetail = async () => {
    try {
      setLoading(true)
      const res = await pjUnitService.getUsulanJabatanDetail(id!)
      setUsulan(res.data)
    } catch (error: any) {
      console.error("Failed to load usulan detail:", error)
      toast.error(error.response?.data?.message || "Gagal memuat detail usulan")
      navigate("/pj-unit/usulan-jabatan")
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = async () => {
    if (!usulan) return
    
    try {
      setSubmitting(true)
      await pjUnitService.approveUsulanJabatan(usulan.raw_id, { catatan })
      toast.success("Usulan berhasil disetujui dan ditetapkan otomatis")
      setApproveModalOpen(false)
      setCatatan("")
      await loadDetail()
    } catch (error: any) {
      console.error("Failed to approve:", error)
      toast.error(error.response?.data?.message || "Gagal menyetujui usulan")
    } finally {
      setSubmitting(false)
    }
  }

  const handleReject = async () => {
    if (!usulan) return
    
    if (!alasan || alasan.trim().length < 10) {
      toast.error("Alasan penolakan wajib diisi minimal 10 karakter")
      return
    }
    
    try {
      setSubmitting(true)
      await pjUnitService.rejectUsulanJabatan(usulan.raw_id, { alasan })
      toast.success("Usulan berhasil ditolak dan dikembalikan ke Kepegawaian")
      setRejectModalOpen(false)
      setAlasan("")
      await loadDetail()
    } catch (error: any) {
      console.error("Failed to reject:", error)
      toast.error(error.response?.data?.message || "Gagal menolak usulan")
    } finally {
      setSubmitting(false)
    }
  }

  const openPdfPreview = async (docUrl: string, docTitle: string) => {
    if (!docUrl) {
      toast.error("Berkas PDF tidak ditemukan di server")
      return
    }
    
    setCurrentPdfDoc({ title: docTitle, url: docUrl })
    setPdfPreviewOpen(true)
    setLoadingPdf(true)
    setPdfBlobUrl(null)
    
    try {
      const res = await api.get(docUrl, { responseType: "blob" })
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      setPdfBlobUrl(url)
    } catch (error) {
      console.error("Failed to load PDF:", error)
      toast.error("Gagal memuat pratinjau PDF")
    } finally {
      setLoadingPdf(false)
    }
  }

  const downloadPdf = async (docUrl: string, fileName: string) => {
    if (!docUrl) {
      toast.error("Berkas PDF tidak ditemukan")
      return
    }
    
    try {
      const res = await api.get(docUrl, { responseType: "blob" })
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `${fileName}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      toast.success("Dokumen berhasil diunduh")
    } catch (error) {
      console.error("Failed to download PDF:", error)
      toast.error("Gagal mengunduh dokumen")
    }
  }

  const getStatusBadge = (status: string) => {
    const statusLower = status.toLowerCase()
    if (statusLower.includes("menunggu")) {
      return <Badge className="bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60">Menunggu Persetujuan</Badge>
    }
    if (statusLower.includes("disetujui")) {
      return <Badge className="bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60">Disetujui PJ Unit</Badge>
    }
    if (statusLower.includes("ditetapkan")) {
      return <Badge className="bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800/60">Ditetapkan</Badge>
    }
    if (statusLower.includes("ditolak")) {
      return <Badge className="bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60">Ditolak</Badge>
    }
    return <Badge>{status}</Badge>
  }

  const formatRupiah = (nilai: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(nilai)
  }

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!usulan) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <AlertCircle className="mx-auto size-12 text-muted-foreground/50" />
          <p className="mt-4 text-muted-foreground">Usulan tidak ditemukan</p>
          <Button asChild className="mt-4" variant="outline">
            <Link to="/pj-unit/usulan-jabatan">Kembali ke Daftar</Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header with Back Button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/pj-unit/usulan-jabatan">
              <ArrowLeft className="mr-2 size-4" />
              Kembali
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight break-words sm:text-2xl">Detail Usulan Perubahan Jabatan</h1>
            <p className="text-muted-foreground mt-1 break-all">Nomor: {usulan.nomor}</p>
            {usulan.sumber === "pegawai" && (
              <p className="mt-1 text-xs text-sky-700 dark:text-sky-300">
                Diajukan langsung oleh pegawai · diteruskan Kepegawaian Unit
              </p>
            )}
          </div>
        </div>
        {getStatusBadge(usulan.status)}
      </div>

      {/* Alert - Bisa Memutuskan */}
      {usulan.bisa_memutuskan && (
        <Card className="border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/40">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="size-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-semibold text-amber-900 dark:text-amber-200">Usulan Menunggu Persetujuan Anda</h3>
                <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                  Silakan tinjau detail usulan dan dokumen pendukung di bawah, kemudian putuskan untuk menyetujui atau menolak usulan ini.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Identity Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Identitas Pegawai</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <div>
                <div className="text-sm text-muted-foreground">Nama Lengkap</div>
                <div className="font-semibold text-lg">{usulan.nama}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">NIP</div>
                <div className="font-mono">{usulan.nip}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Unit Kerja</div>
                <div className="font-medium">{usulan.unit}</div>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <div className="text-sm text-muted-foreground">Status Kepegawaian</div>
                <div>{usulan.statusKepegawaian}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Jenis Perubahan</div>
                <Badge variant="outline" className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                  {usulan.jenis}
                </Badge>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Diajukan Pada</div>
                <div>{usulan.diajukan}</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Comparison Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Perbandingan Jabatan & Grade</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-2">
            {/* Current Position */}
            <div className="rounded-lg border bg-muted/30 p-6">
              <div className="text-sm font-medium text-muted-foreground mb-4">Jabatan Saat Ini</div>
              <div className="space-y-4">
                <div>
                  <div className="text-xs text-muted-foreground">Jabatan</div>
                  <div className="font-semibold text-lg">{usulan.jabatanLama}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Grade</div>
                  <div className="font-mono text-lg font-bold">Grade {usulan.gradeLama}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Nilai Jabatan</div>
                  <div className="font-semibold text-lg">{formatRupiah(usulan.nilaiLama)}</div>
                  <div className="text-xs text-muted-foreground mt-1">per bulan</div>
                </div>
              </div>
            </div>

            {/* New Position */}
            <div className="rounded-lg border-2 border-green-200 dark:border-green-800/60 bg-green-50/50 dark:bg-green-950/40 p-6">
              <div className="text-sm font-medium text-green-700 dark:text-green-300 mb-4 flex items-center gap-2">
                <TrendingUp className="size-4" />
                Jabatan Usulan (Baru)
              </div>
              <div className="space-y-4">
                <div>
                  <div className="text-xs text-green-600 dark:text-green-400">Jabatan</div>
                  <div className="font-semibold text-lg text-green-900 dark:text-green-200">{usulan.jabatanBaru}</div>
                </div>
                <div>
                  <div className="text-xs text-green-600 dark:text-green-400">Grade</div>
                  <div className="font-mono text-lg font-bold text-green-900 dark:text-green-200">Grade {usulan.gradeBaru}</div>
                </div>
                <div>
                  <div className="text-xs text-green-600 dark:text-green-400">Nilai Jabatan</div>
                  <div className="font-semibold text-lg text-green-900 dark:text-green-200">{formatRupiah(usulan.nilaiBaru)}</div>
                  {usulan.dampak !== 0 && (
                    <div className={cn(
                      "text-sm font-semibold mt-2 flex items-center gap-1",
                      usulan.dampak > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                    )}>
                      {usulan.dampak > 0 ? "↑" : "↓"} {usulan.dampak > 0 ? "Kenaikan" : "Penurunan"}: {formatRupiah(Math.abs(usulan.dampak))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Mutasi Section */}
      {usulan.unit_baru && (
        <Card className="border-blue-200 dark:border-blue-800/60 bg-blue-50/30 dark:bg-blue-950/40">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Building2 className="size-5 text-blue-600 dark:text-blue-400" />
              Informasi Mutasi Unit
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <div className="text-sm text-blue-700 dark:text-blue-300 font-medium">Unit Asal</div>
                <div className="font-semibold">{usulan.unit}</div>
              </div>
              <div className="flex items-center justify-center">
                <ArrowLeft className="size-6 text-blue-400 rotate-180" />
              </div>
              <div>
                <div className="text-sm text-blue-700 dark:text-blue-300 font-medium">Unit Tujuan</div>
                <div className="font-semibold">{usulan.unit_baru}</div>
              </div>
            </div>
            
            <div className="rounded-lg border border-blue-300 dark:border-blue-700/70 bg-white dark:bg-card p-4">
              <div className="flex items-start gap-2">
                <Calendar className="size-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium text-blue-900 dark:text-blue-200">Logika Cut-off Mutasi</div>
                  <div className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                    Tanggal berlaku: <span className="font-semibold">{usulan.mulai}</span>
                  </div>
                  {usulan.cutoff_mutasi && (
                    <div className="mt-2 text-sm">
                      {usulan.cutoff_mutasi === 'awal' ? (
                        <div className="text-blue-600 dark:text-blue-400">
                          ✓ Tanggal 1-15 (15 hari kalender awal bulan, Pasal 16 ayat 4) → P1 bulan berjalan mengikuti perhitungan <strong>unit baru</strong> ({usulan.unit_baru})
                        </div>
                      ) : (
                        <div className="text-blue-600 dark:text-blue-400">
                          ✓ Tanggal 16-31 (setelah batas 15 hari) → P1 bulan berjalan masih mengikuti perhitungan <strong>unit lama</strong> ({usulan.unit}); unit baru mulai bulan berikutnya
                        </div>
                      )}
                    </div>
                  )}
                  {usulan.effective_unit && (
                    <div className="mt-2 text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 rounded px-2 py-1 inline-block">
                      Perhitungan P1 dibebankan ke: <strong>{usulan.effective_unit}</strong>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Documents Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Dokumen Pendukung</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* SK Dokumen */}
          {usulan.dokumen_sk && (
            <div className="rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-2">
                    <FileText className="size-5 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium">SK Jabatan / Penetapan</div>
                    <div className="text-sm text-muted-foreground">
                      {usulan.dokumen_sk.nama_file || "Dokumen SK"}
                      {usulan.dokumen_sk.ukuran_kb && ` • ${usulan.dokumen_sk.ukuran_kb} KB`}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openPdfPreview(
                      usulan.dokumen_sk.url,
                      "SK Jabatan"
                    )}
                  >
                    <Eye className="mr-1 size-4" />
                    Lihat
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => downloadPdf(
                      usulan.dokumen_sk.url,
                      `SK_Jabatan_${usulan.nip}`
                    )}
                  >
                    <Download className="mr-1 size-4" />
                    Unduh
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* SPMT Dokumen */}
          {usulan.dokumen_spmt && (
            <div className="rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-purple-100 dark:bg-purple-900/40 p-2">
                    <FileText className="size-5 text-purple-600 dark:text-purple-400" />
                  </div>
                  <div>
                    <div className="font-medium">SPMT (Surat Perintah Melaksanakan Tugas)</div>
                    <div className="text-sm text-muted-foreground">
                      {usulan.dokumen_spmt.nama_file || "Dokumen SPMT"}
                      {usulan.dokumen_spmt.ukuran_kb && ` • ${usulan.dokumen_spmt.ukuran_kb} KB`}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openPdfPreview(
                      usulan.dokumen_spmt.url,
                      "SPMT"
                    )}
                  >
                    <Eye className="mr-1 size-4" />
                    Lihat
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => downloadPdf(
                      usulan.dokumen_spmt.url,
                      `SPMT_${usulan.nip}`
                    )}
                  >
                    <Download className="mr-1 size-4" />
                    Unduh
                  </Button>
                </div>
              </div>
            </div>
          )}

          {!usulan.dokumen_sk && !usulan.dokumen_spmt && (
            <div className="text-center py-8 text-muted-foreground">
              <FileText className="mx-auto size-12 text-muted-foreground/30 mb-2" />
              <p>Tidak ada dokumen pendukung</p>
            </div>
          )}
        </CardContent>
      </Card>

      {usulan.sumber === "pegawai" && (usulan.nomor_sk || usulan.catatan_kepegawaian) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Pengajuan Pegawai</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {usulan.nomor_sk && (
              <p><span className="text-muted-foreground">Nomor SK:</span> <span className="font-medium">{usulan.nomor_sk}</span></p>
            )}
            {usulan.nomor_pak && (
              <p><span className="text-muted-foreground">Nomor PAK:</span> <span className="font-medium">{usulan.nomor_pak}</span></p>
            )}
            {usulan.dicocokkan_sumber && (
              <p className="text-emerald-700 dark:text-emerald-300">✓ Sudah dicocokkan Kepegawaian Unit dengan {usulan.dicocokkan_sumber}</p>
            )}
            {usulan.catatan_kepegawaian && (
              <p><span className="text-muted-foreground">Catatan Kepegawaian:</span> {usulan.catatan_kepegawaian}</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Alasan */}
      {usulan.alasan && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Alasan Pengajuan</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">{usulan.alasan}</p>
          </CardContent>
        </Card>
      )}

      {/* Status History */}
      {(usulan.approved_by_pj || usulan.rejected_by_pj || usulan.ditetapkan_at) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Riwayat Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {usulan.approved_by_pj && (
              <div className="flex items-start gap-3 pb-3 border-b">
                <div className="rounded-full bg-green-100 dark:bg-green-900/40 p-2">
                  <CheckCircle2 className="size-4 text-green-600 dark:text-green-400" />
                </div>
                <div className="flex-1">
                  <div className="font-medium">Disetujui oleh PJ Unit</div>
                  <div className="text-sm text-muted-foreground">
                    {usulan.approved_by_pj} • {usulan.approved_by_pj_at}
                  </div>
                  {usulan.catatan_pj && (
                    <div className="mt-2 text-sm text-muted-foreground bg-muted/50 rounded p-2">
                      {usulan.catatan_pj}
                    </div>
                  )}
                </div>
              </div>
            )}

            {usulan.ditetapkan_at && (
              <div className="flex items-start gap-3 pb-3 border-b">
                <div className="rounded-full bg-primary/10 p-2">
                  <CheckCircle2 className="size-4 text-primary" />
                </div>
                <div className="flex-1">
                  <div className="font-medium">Ditetapkan Otomatis</div>
                  <div className="text-sm text-muted-foreground">
                    Sistem • {usulan.ditetapkan_at}
                  </div>
                  <div className="mt-2 text-sm text-muted-foreground">
                    Master data pegawai telah diperbarui
                  </div>
                </div>
              </div>
            )}

            {usulan.rejected_by_pj && (
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-red-100 dark:bg-red-900/40 p-2">
                  <XCircle className="size-4 text-red-600 dark:text-red-400" />
                </div>
                <div className="flex-1">
                  <div className="font-medium">Ditolak oleh PJ Unit</div>
                  <div className="text-sm text-muted-foreground">
                    {usulan.rejected_by_pj} • {usulan.rejected_by_pj_at}
                  </div>
                  {usulan.catatan_pj && (
                    <div className="mt-2 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 rounded p-2 border border-red-200 dark:border-red-800/60">
                      <strong>Alasan:</strong> {usulan.catatan_pj}
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Action Buttons */}
      {usulan.bisa_memutuskan && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-5 py-4">
          <div className="text-sm text-muted-foreground">
            Usulan menunggu keputusan Anda
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setRejectModalOpen(true)}
              className="border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <XCircle className="mr-2 size-4" />
              Tolak Usulan
            </Button>
            <Button onClick={() => setApproveModalOpen(true)}>
              <CheckCircle2 className="mr-2 size-4" />
              Setujui &amp; Tetapkan
            </Button>
          </div>
        </div>
      )}

      {/* PDF Viewer Modal */}
      <Dialog open={pdfPreviewOpen} onOpenChange={setPdfPreviewOpen}>
        <DialogContent className="flex h-[85vh] flex-col sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{currentPdfDoc?.title || "Dokumen PDF"}</DialogTitle>
            <DialogDescription>
              Pratinjau dokumen pendukung
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 min-h-0 overflow-hidden">
            {loadingPdf ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="size-8 animate-spin text-primary" />
              </div>
            ) : pdfBlobUrl ? (
              <iframe
                src={pdfBlobUrl}
                title={currentPdfDoc?.title || "PDF"}
                className="w-full h-full border-0 rounded"
              />
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                <div className="text-center">
                  <FileText className="mx-auto size-12 text-muted-foreground/30 mb-2" />
                  <p>Gagal memuat dokumen PDF</p>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Approve Modal */}
      <Dialog open={approveModalOpen} onOpenChange={setApproveModalOpen}>
        <DialogContent className="sm:max-w-lg p-6">
          <DialogHeader className="space-y-1.5">
            <DialogTitle>Setujui Usulan Perubahan Jabatan</DialogTitle>
            <DialogDescription className="text-xs">
              Usulan akan ditetapkan otomatis dan data kepegawaian akan diperbarui sesuai ketentuan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="rounded-lg border bg-muted/40 p-3.5 text-xs">
              <div className="font-semibold text-foreground">{usulan.nama}</div>
              <div className="text-muted-foreground mt-0.5 font-mono">NIP: {usulan.nip}</div>
              <div className="mt-2 border-t pt-2 text-muted-foreground">
                {usulan.jabatanLama} (Grade {usulan.gradeLama}) →{" "}
                <span className="font-semibold text-foreground">
                  {usulan.jabatanBaru} (Grade {usulan.gradeBaru})
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">Konfirmasi Persetujuan</div>
                  <p className="text-amber-800/90 dark:text-amber-200">Setelah disetujui, sistem akan:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-amber-800/90 dark:text-amber-200">
                    <li>Menetapkan usulan secara otomatis</li>
                    <li>Memperbarui data jabatan/grade pegawai pada master kepegawaian</li>
                    {usulan.unit_baru && <li>Memproses mutasi ke unit tujuan: {usulan.unit_baru}</li>}
                    <li>Mengirimkan notifikasi ke Bidang Kepegawaian</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="catatan" className="text-xs font-medium">
                Catatan Persetujuan (opsional)
              </Label>
              <Textarea
                id="catatan"
                placeholder="Tambahkan catatan persetujuan..."
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                rows={3}
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setApproveModalOpen(false)
                setCatatan("")
              }}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button onClick={handleApprove} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
              Setujui &amp; Tetapkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Modal */}
      <Dialog open={rejectModalOpen} onOpenChange={setRejectModalOpen}>
        <DialogContent className="sm:max-w-lg p-6">
          <DialogHeader className="space-y-1.5">
            <DialogTitle>Tolak Usulan Perubahan Jabatan</DialogTitle>
            <DialogDescription className="text-xs">
              Usulan akan dikembalikan ke Bidang Kepegawaian beserta catatan perbaikan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="rounded-lg border bg-muted/40 p-3.5 text-xs">
              <div className="font-semibold text-foreground">{usulan.nama}</div>
              <div className="text-muted-foreground mt-0.5 font-mono">NIP: {usulan.nip}</div>
              <div className="mt-2 border-t pt-2 text-muted-foreground">
                {usulan.jabatanLama} (Grade {usulan.gradeLama}) →{" "}
                <span className="font-semibold text-foreground">
                  {usulan.jabatanBaru} (Grade {usulan.gradeBaru})
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="alasan" className="text-xs font-medium text-red-700 dark:text-red-300">
                Alasan Penolakan <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="alasan"
                placeholder="Jelaskan alasan penolakan atau perbaikan yang diperlukan (minimal 10 karakter)..."
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                rows={4}
                className="text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                Catatan ini akan tampil di Bidang Kepegawaian untuk dasar pengajuan ulang.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setRejectModalOpen(false)
                setAlasan("")
              }}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={submitting || !alasan || alasan.trim().length < 10}
            >
              {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
              Tolak &amp; Kembalikan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
