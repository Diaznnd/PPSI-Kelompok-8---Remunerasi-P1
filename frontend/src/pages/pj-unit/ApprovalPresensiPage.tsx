import { useState, useEffect, useMemo } from "react"
import { useNavigate } from "react-router-dom"
import { CheckCircle2, XCircle, Eye, Clock, AlertTriangle, FileCheck, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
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
import { generatePeriodeList } from "@/lib/format"
import { olehPelaku, terakhirOleh } from "@/lib/pelaku"

interface PresensiReport {
  id: number
  periode: string
  masa_file: string
  unit: {
    id: number
    kode: string
    nama: string
  }
  uploader: {
    nip: string
    nama: string
  }
  status: string
  status_approval: "draft" | "menunggu_approval" | "disetujui" | "ditolak"
  jumlah_valid: number
  jumlah_gagal: number
  dimpor_at: string
  diajukan_at?: string
  approved_by?: {
    nip: string
    nama: string
  }
  approved_at?: string
  catatan_approval?: string
  alasan_penolakan?: string
  can_be_approved: boolean
  detail_presensi?: Array<{
    nip: string
    nama: string
    hadir: number
    sakit: number
    izin: number
    cuti: number
    alfa: number
    dinas_luar: number
    terlambat: number
    pulang_cepat: number
    lembur: number
  }>
}

export default function ApprovalPresensiPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [reports, setReports] = useState<PresensiReport[]>([])
  const [selectedReport, setSelectedReport] = useState<PresensiReport | null>(null)
  const [approveModalOpen, setApproveModalOpen] = useState(false)
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  
  const [periodeFilter, setPeriodeFilter] = useState("semua")
  const [statusFilter, setStatusFilter] = useState<string>("semua")
  const [apiStats, setApiStats] = useState<{ menunggu: number; disetujui: number; ditolak: number; total: number } | null>(null)
  
  const [catatan, setCatatan] = useState("")
  const [alasan, setAlasan] = useState("")
  
  const periodeList = useMemo(() => generatePeriodeList(12), [])

  useEffect(() => {
    loadReports()
  }, [periodeFilter, statusFilter])

  const loadReports = async () => {
    try {
      setLoading(true)
      const params: any = {}
      if (periodeFilter !== "semua") params.periode = periodeFilter
      if (statusFilter !== "semua") params.status_approval = statusFilter
      
      const res = await pjUnitService.getApprovalPresensiList(params)
      setReports(res.data || [])
      if (res.stats) setApiStats(res.stats)
    } catch (error: any) {
      console.error("Failed to load reports:", error)
      toast.error(error.response?.data?.message || "Gagal memuat data rekap absensi")
    } finally {
      setLoading(false)
    }
  }

  const handleViewDetail = (report: PresensiReport) => {
    navigate(`/pj-unit/approval-presensi/${report.id}`)
  }

  const handleOpenApprove = (report: PresensiReport) => {
    setSelectedReport(report)
    setCatatan("")
    setApproveModalOpen(true)
  }

  const handleOpenReject = (report: PresensiReport) => {
    setSelectedReport(report)
    setAlasan("")
    setRejectModalOpen(true)
  }

  const handleApprove = async () => {
    if (!selectedReport) return
    
    try {
      setSubmitting(true)
      await pjUnitService.approvePresensi(selectedReport.id, { catatan })
      toast.success("Rekap absensi berhasil disetujui")
      setApproveModalOpen(false)
      loadReports()
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal menyetujui rekap absensi")
    } finally {
      setSubmitting(false)
    }
  }

  const handleReject = async () => {
    if (!selectedReport) return
    
    if (!alasan.trim()) {
      toast.error("Alasan penolakan wajib diisi")
      return
    }
    
    try {
      setSubmitting(true)
      await pjUnitService.rejectPresensi(selectedReport.id, { alasan })
      toast.success("Rekap absensi ditolak")
      setRejectModalOpen(false)
      loadReports()
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal menolak rekap absensi")
    } finally {
      setSubmitting(false)
    }
  }

  const keteranganMenunggu = terakhirOleh(
    reports.filter((r) => r.status_approval === "menunggu_approval"),
    (r) => ({ nama: r.uploader?.nama, waktu: r.diajukan_at || r.dimpor_at }),
  ).replace("Terakhir oleh", "Terakhir diajukan Kepegawaian:")
  const keteranganDisetujui = terakhirOleh(
    reports.filter((r) => r.status_approval === "disetujui"),
    (r) => ({ nama: r.approved_by?.nama, waktu: r.approved_at }),
  )
  const keteranganDitolak = terakhirOleh(
    reports.filter((r) => r.status_approval === "ditolak"),
    (r) => ({ nama: r.approved_by?.nama, waktu: r.approved_at }),
  )

  const getStatusBadge = (status: string) => {
    const variants: Record<string, { variant: "default" | "secondary" | "destructive" | "outline", label: string, icon: any }> = {
      menunggu_approval: { variant: "secondary", label: "Menunggu Persetujuan PJ Unit", icon: Clock },
      disetujui: { variant: "default", label: "Disetujui PJ Unit", icon: CheckCircle2 },
      ditolak: { variant: "destructive", label: "Ditolak PJ Unit", icon: XCircle },
      draft: { variant: "outline", label: "Draft", icon: AlertTriangle },
    }
    
    const config = variants[status] || variants.draft
    const Icon = config.icon
    
    return (
      <Badge variant={config.variant} className="gap-1">
        <Icon className="size-3" />
        {config.label}
      </Badge>
    )
  }

  const filteredReports = useMemo(() => {
    return reports
  }, [reports])

  const stats = useMemo(() => {
    if (apiStats) return apiStats
    const menunggu = reports.filter(r => r.status_approval === "menunggu_approval").length
    const disetujui = reports.filter(r => r.status_approval === "disetujui").length
    const ditolak = reports.filter(r => r.status_approval === "ditolak").length

    return { menunggu, disetujui, ditolak, total: reports.length }
  }, [reports, apiStats])

  return (
    <div className="space-y-6 lg:p-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Approval Rekap Absensi</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Tinjau dan setujui rekap absensi yang diajukan oleh Bidang Kepegawaian
        </p>
      </div>

      {/* Stats Cards: setiap status menyebut pelakunya */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Menunggu Persetujuan PJ Unit</p>
                <p className="text-2xl font-bold">{stats.menunggu}</p>
                {keteranganMenunggu && <p className="mt-0.5 text-[11px] text-muted-foreground">{keteranganMenunggu}</p>}
              </div>
              <Clock className="size-8 text-yellow-500" />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Disetujui PJ Unit</p>
                <p className="text-2xl font-bold">{stats.disetujui}</p>
                {keteranganDisetujui && <p className="mt-0.5 text-[11px] text-muted-foreground">{keteranganDisetujui}</p>}
              </div>
              <CheckCircle2 className="size-8 text-green-500" />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Ditolak PJ Unit</p>
                <p className="text-2xl font-bold">{stats.ditolak}</p>
                {keteranganDitolak && <p className="mt-0.5 text-[11px] text-muted-foreground">{keteranganDitolak}</p>}
              </div>
              <XCircle className="size-8 text-red-500" />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total</p>
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
              <FileCheck className="size-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex gap-4">
        <div className="flex-1">
          <Label className="text-xs">Periode</Label>
          <select
            value={periodeFilter}
            onChange={(e) => setPeriodeFilter(e.target.value)}
            className="w-full mt-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="semua">Semua Periode</option>
            {periodeList.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        
        <div className="flex-1">
          <Label className="text-xs">Status</Label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full mt-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="semua">Semua Status</option>
            <option value="menunggu_approval">Menunggu Approval</option>
            <option value="disetujui">Disetujui</option>
            <option value="ditolak">Ditolak</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center items-center py-12">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      ) : filteredReports.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <FileCheck className="size-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">Tidak ada rekap absensi untuk ditampilkan</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[52rem]">
                <thead className="border-b bg-muted/50">
                  <tr>
                    <th className="text-left p-4 font-semibold text-sm">Periode</th>
                    <th className="text-left p-4 font-semibold text-sm">Unit</th>
                    <th className="text-left p-4 font-semibold text-sm">Diajukan Oleh</th>
                    <th className="text-center p-4 font-semibold text-sm">Valid</th>
                    <th className="text-center p-4 font-semibold text-sm">Gagal</th>
                    <th className="text-left p-4 font-semibold text-sm">Status</th>
                    <th className="text-left p-4 font-semibold text-sm">Waktu Ajukan</th>
                    <th className="text-right p-4 font-semibold text-sm">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReports.map((report) => (
                    <tr key={report.id} className="border-b hover:bg-muted/50 transition">
                      <td className="p-4">
                        <div className="font-semibold">{report.masa_file}</div>
                        <div className="text-xs text-muted-foreground">{report.periode}</div>
                      </td>
                      <td className="p-4">
                        <div className="font-medium">{report.unit.kode}</div>
                        <div className="text-xs text-muted-foreground">{report.unit.nama}</div>
                      </td>
                      <td className="p-4">
                        <div className="text-sm">{report.uploader.nama}</div>
                        <div className="text-xs text-muted-foreground">{report.uploader.nip}</div>
                      </td>
                      <td className="p-4 text-center">
                        <span className="font-semibold text-green-600 dark:text-green-400">{report.jumlah_valid}</span>
                      </td>
                      <td className="p-4 text-center">
                        <span className="font-semibold text-red-600 dark:text-red-400">{report.jumlah_gagal}</span>
                      </td>
                      <td className="p-4">
                        {getStatusBadge(report.status_approval)}
                        {(report.status_approval === "disetujui" || report.status_approval === "ditolak") && report.approved_by && (
                          <p className="mt-1 text-[11px] text-muted-foreground">{olehPelaku(report.approved_by.nama, report.approved_at)}</p>
                        )}
                      </td>
                      <td className="p-4 text-sm text-muted-foreground">
                        {new Date(report.diajukan_at || report.dimpor_at).toLocaleString("id-ID")}
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewDetail(report)}
                            className="gap-1"
                          >
                            <Eye className="size-3.5" />
                            Detail
                          </Button>
                          
                          {report.can_be_approved && (
                            <>
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => handleOpenApprove(report)}
                                className="gap-1"
                              >
                                <CheckCircle2 className="size-3.5" />
                                Setuju
                              </Button>
                              
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => handleOpenReject(report)}
                                className="gap-1"
                              >
                                <XCircle className="size-3.5" />
                                Tolak
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Approve Modal */}
      <Dialog open={approveModalOpen} onOpenChange={setApproveModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <div className="mb-1 flex size-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-6" />
            </div>
            <DialogTitle>Setujui Rekap Absensi</DialogTitle>
            <DialogDescription>
              Persetujuan ini mengizinkan Bendahara untuk memproses kalkulasi P1 pada periode terkait.
            </DialogDescription>
          </DialogHeader>

          {selectedReport && (
            <div className="rounded-lg border bg-muted/40 p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Periode</span>
                <span className="font-semibold">{selectedReport.masa_file || selectedReport.periode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Unit Kerja</span>
                <span className="font-semibold">{selectedReport.unit?.nama}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Data Pegawai Valid</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">{selectedReport.jumlah_valid} Pegawai</span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="catatan-approve-list">Catatan Persetujuan (Opsional)</Label>
            <Textarea
              id="catatan-approve-list"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tambahkan catatan jika diperlukan..."
              rows={3}
            />
          </div>

          <DialogFooter className="gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setApproveModalOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button onClick={handleApprove} disabled={submitting} className="bg-emerald-700 hover:bg-emerald-800 text-white">
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" />
                  Menyetujui...
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4 mr-2" />
                  Ya, Setujui Rekap
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Modal */}
      <Dialog open={rejectModalOpen} onOpenChange={setRejectModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <div className="mb-1 flex size-12 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300">
              <XCircle className="size-6" />
            </div>
            <DialogTitle>Tolak Rekap Absensi</DialogTitle>
            <DialogDescription>
              Rekap absensi akan dikembalikan ke Bidang Kepegawaian untuk diperbaiki.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="alasan-reject-list">Alasan Penolakan *</Label>
            <Textarea
              id="alasan-reject-list"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Jelaskan alasan penolakan..."
              rows={4}
            />
          </div>

          <DialogFooter className="gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setRejectModalOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleReject} disabled={submitting || !alasan.trim()}>
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" />
                  Menolak...
                </>
              ) : (
                <>
                  <XCircle className="size-4 mr-2" />
                  Tolak Berkas
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
