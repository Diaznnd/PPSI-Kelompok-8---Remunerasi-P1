import { useState, useEffect, useMemo } from "react"
import { useNavigate } from "react-router-dom"
import { CheckCircle2, XCircle, Eye, Clock, FileText, Loader2, AlertCircle, TrendingUp, Building2 } from "lucide-react"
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
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { pjUnitService } from "@/services/pjUnitService"
import { cn } from "@/lib/utils"

interface UsulanJabatan {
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
  status: string
  status_raw: string
  catatan_pj?: string
  alasan?: string
  bisa_memutuskan: boolean
}

export default function UsulanJabatanPjPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [usulan, setUsulan] = useState<UsulanJabatan[]>([])
  const [selectedUsulan, setSelectedUsulan] = useState<UsulanJabatan | null>(null)
  
  const [approveModalOpen, setApproveModalOpen] = useState(false)
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  
  const [statusFilter, setStatusFilter] = useState<string>("menunggu")
  const [jenisFilter, setJenisFilter] = useState<string>("semua")
  const [searchQuery, setSearchQuery] = useState("")
  
  const [catatan, setCatatan] = useState("")
  const [alasan, setAlasan] = useState("")
  
  const [stats, setStats] = useState<{ menunggu: number; disetujui: number; ditolak: number } | null>(null)

  useEffect(() => {
    loadUsulan()
  }, [statusFilter, jenisFilter, searchQuery])

  const loadUsulan = async () => {
    try {
      setLoading(true)
      const params: any = {}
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

  const handleApprove = async () => {
    if (!selectedUsulan) return
    
    try {
      setSubmitting(true)
      await pjUnitService.approveUsulanJabatan(selectedUsulan.raw_id, { catatan })
      toast.success("Usulan berhasil disetujui dan ditetapkan otomatis")
      setApproveModalOpen(false)
      setCatatan("")
      setSelectedUsulan(null)
      await loadUsulan()
    } catch (error: any) {
      console.error("Failed to approve:", error)
      toast.error(error.response?.data?.message || "Gagal menyetujui usulan")
    } finally {
      setSubmitting(false)
    }
  }

  const handleReject = async () => {
    if (!selectedUsulan) return
    
    if (!alasan || alasan.trim().length < 10) {
      toast.error("Alasan penolakan wajib diisi minimal 10 karakter")
      return
    }
    
    try {
      setSubmitting(true)
      await pjUnitService.rejectUsulanJabatan(selectedUsulan.raw_id, { alasan })
      toast.success("Usulan berhasil ditolak dan dikembalikan ke Kepegawaian")
      setRejectModalOpen(false)
      setAlasan("")
      setSelectedUsulan(null)
      await loadUsulan()
    } catch (error: any) {
      console.error("Failed to reject:", error)
      toast.error(error.response?.data?.message || "Gagal menolak usulan")
    } finally {
      setSubmitting(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const statusLower = status.toLowerCase()
    if (statusLower.includes("menunggu")) {
      return <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200"><Clock className="mr-1 size-3" />Menunggu Persetujuan</Badge>
    }
    if (statusLower.includes("disetujui") || statusLower.includes("ditetapkan")) {
      return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200"><CheckCircle2 className="mr-1 size-3" />Disetujui</Badge>
    }
    if (statusLower.includes("ditolak")) {
      return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200"><XCircle className="mr-1 size-3" />Ditolak</Badge>
    }
    return <Badge variant="outline">{status}</Badge>
  }

  const getJenisBadge = (jenis: string) => {
    if (jenis.toLowerCase().includes("mutasi")) {
      return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200"><Building2 className="mr-1 size-3" />Mutasi</Badge>
    }
    if (jenis.toLowerCase().includes("promosi")) {
      return <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200"><TrendingUp className="mr-1 size-3" />Promosi</Badge>
    }
    if (jenis.toLowerCase().includes("fungsional")) {
      return <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200"><FileText className="mr-1 size-3" />Kenaikan Fungsional</Badge>
    }
    return <Badge variant="outline">{jenis}</Badge>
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Persetujuan Usulan Jabatan/Grade</h1>
        <p className="text-muted-foreground mt-1">
          Tinjau dan setujui usulan perubahan jabatan dari Bidang Kepegawaian unit Anda
        </p>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Menunggu Persetujuan</CardTitle>
              <Clock className="size-4 text-amber-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.menunggu}</div>
              <p className="text-xs text-muted-foreground">Perlu ditinjau segera</p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Disetujui</CardTitle>
              <CheckCircle2 className="size-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.disetujui}</div>
              <p className="text-xs text-muted-foreground">Usulan ditetapkan</p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ditolak</CardTitle>
              <XCircle className="size-4 text-red-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.ditolak}</div>
              <p className="text-xs text-muted-foreground">Dikembalikan ke Kepegawaian</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <Label htmlFor="search">Cari NIP / Nama</Label>
              <Input
                id="search"
                placeholder="Cari pegawai..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            
            <div>
              <Label htmlFor="status">Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="semua">Semua Status</SelectItem>
                  <SelectItem value="menunggu">Menunggu</SelectItem>
                  <SelectItem value="disetujui">Disetujui</SelectItem>
                  <SelectItem value="ditolak">Ditolak</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <Label htmlFor="jenis">Jenis Perubahan</Label>
              <Select value={jenisFilter} onValueChange={setJenisFilter}>
                <SelectTrigger id="jenis">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="semua">Semua Jenis</SelectItem>
                  <SelectItem value="mutasi">Mutasi</SelectItem>
                  <SelectItem value="promosi">Promosi</SelectItem>
                  <SelectItem value="kenaikan_fungsional">Kenaikan Fungsional</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex items-end">
              <Button onClick={loadUsulan} variant="outline" className="w-full">
                Muat Ulang
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Usulan List */}
      <div className="space-y-4">
        {usulan.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <FileText className="mx-auto size-12 text-muted-foreground/50" />
              <p className="mt-4 text-muted-foreground">Tidak ada usulan jabatan yang perlu ditinjau</p>
            </CardContent>
          </Card>
        ) : (
          usulan.map((item) => (
            <Card key={item.id} className={cn(
              "hover:shadow-md transition-shadow",
              item.bisa_memutuskan && "border-amber-200 bg-amber-50/30"
            )}>
              <CardContent className="pt-6">
                <div className="flex items-start justify-between">
                  <div className="flex-1 space-y-3">
                    <div className="flex items-center gap-3">
                      <div>
                        <div className="font-semibold text-lg">{item.nama}</div>
                        <div className="text-sm text-muted-foreground">NIP: {item.nip}</div>
                      </div>
                      {getStatusBadge(item.status)}
                      {getJenisBadge(item.jenis)}
                    </div>
                    
                    <div className="grid gap-4 md:grid-cols-2">
                      {/* Jabatan Lama */}
                      <div className="rounded-lg border bg-muted/30 p-3">
                        <div className="text-xs font-medium text-muted-foreground mb-1">Jabatan Saat Ini</div>
                        <div className="font-medium">{item.jabatanLama}</div>
                        <div className="text-sm text-muted-foreground">Grade {item.gradeLama} • {formatRupiah(item.nilaiLama)}</div>
                      </div>
                      
                      {/* Jabatan Baru */}
                      <div className="rounded-lg border bg-green-50/50 border-green-200 p-3">
                        <div className="text-xs font-medium text-green-700 mb-1">Jabatan Usulan</div>
                        <div className="font-medium text-green-900">{item.jabatanBaru}</div>
                        <div className="text-sm text-green-700">
                          Grade {item.gradeBaru} • {formatRupiah(item.nilaiBaru)}
                          {item.dampak > 0 && (
                            <span className="ml-2 text-xs font-semibold">
                              (+{formatRupiah(item.dampak)})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    {/* Info Mutasi */}
                    {item.unit_baru && (
                      <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                        <div className="flex items-center gap-2 text-sm">
                          <Building2 className="size-4 text-blue-600" />
                          <span className="font-medium text-blue-900">Mutasi Unit:</span>
                          <span className="text-blue-700">{item.unit} → {item.unit_baru}</span>
                          {item.cutoff_mutasi && (
                            <Badge variant="outline" className="ml-2 bg-white">
                              Berlaku {item.mulai} ({item.cutoff_mutasi === 'awal' ? 'Tgl 1-15: P1 ikut unit lama' : 'Tgl 16-31: P1 ikut unit baru'})
                            </Badge>
                          )}
                        </div>
                        {item.effective_unit && (
                          <div className="mt-1 text-xs text-blue-600">
                            Perhitungan P1 dibebankan ke: {item.effective_unit}
                          </div>
                        )}
                      </div>
                    )}
                    
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <span>Diajukan: {item.diajukan}</span>
                      {!item.unit_baru && <span>Berlaku: {item.mulai}</span>}
                      <span>No: {item.nomor}</span>
                    </div>
                    
                    {item.catatan_pj && (
                      <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                        <div className="text-xs font-medium text-blue-700 mb-1">Catatan PJ Unit</div>
                        <div className="text-sm text-blue-900">{item.catatan_pj}</div>
                      </div>
                    )}
                  </div>
                  
                  <div className="ml-4">
                    <Button
                      size="sm"
                      variant={item.bisa_memutuskan ? "default" : "outline"}
                      onClick={() => navigate(`/pj-unit/usulan-jabatan/${item.raw_id}`)}
                    >
                      <Eye className="mr-1 size-4" />
                      {item.bisa_memutuskan ? "Tinjau & Putuskan" : "Lihat Detail"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Approve Modal */}
      <Dialog open={approveModalOpen} onOpenChange={setApproveModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="flex size-10 items-center justify-center rounded-full bg-green-100">
                <CheckCircle2 className="size-5 text-green-700" />
              </div>
              <div>
                <DialogTitle className="text-lg">Setujui Usulan Perubahan Jabatan</DialogTitle>
                <DialogDescription className="text-xs">
                  Usulan akan ditetapkan otomatis dan master data pegawai akan diperbarui
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          
          {selectedUsulan && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border-2 border-green-100 bg-green-50/50 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1">
                    <div className="font-semibold text-green-900">{selectedUsulan.nama}</div>
                    <div className="text-xs text-green-700 mt-0.5">NIP: {selectedUsulan.nip}</div>
                    <div className="mt-2 text-xs text-green-800 bg-white/50 rounded px-2 py-1.5 inline-block">
                      {selectedUsulan.jabatanLama} (Grade {selectedUsulan.gradeLama}) → <span className="font-semibold">{selectedUsulan.jabatanBaru} (Grade {selectedUsulan.gradeBaru})</span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="size-5 text-amber-700 flex-shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900">
                    <div className="font-semibold mb-2">Dampak Persetujuan:</div>
                    <ul className="space-y-1.5 text-xs">
                      <li className="flex items-start gap-2">
                        <span className="text-amber-600 mt-0.5">•</span>
                        <span>Usulan ditetapkan otomatis oleh sistem</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-amber-600 mt-0.5">•</span>
                        <span>Master data pegawai diperbarui (jabatan & grade)</span>
                      </li>
                      {selectedUsulan.unit_baru && (
                        <li className="flex items-start gap-2">
                          <span className="text-amber-600 mt-0.5">•</span>
                          <span>Pegawai dipindahkan ke unit: <strong>{selectedUsulan.unit_baru}</strong></span>
                        </li>
                      )}
                      <li className="flex items-start gap-2">
                        <span className="text-amber-600 mt-0.5">•</span>
                        <span>Notifikasi dikirim ke Bidang Kepegawaian</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="catatan" className="text-sm font-medium">Catatan Persetujuan (opsional)</Label>
                <Textarea
                  id="catatan"
                  placeholder="Tambahkan catatan persetujuan Anda..."
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  rows={3}
                  className="text-sm"
                />
                <p className="text-xs text-muted-foreground">Catatan akan tersimpan dalam riwayat usulan</p>
              </div>
            </div>
          )}
          
          <DialogFooter className="gap-2 sm:gap-0">
            <Button 
              variant="outline" 
              onClick={() => {
                setApproveModalOpen(false)
                setCatatan("")
              }} 
              disabled={submitting}
              className="sm:w-auto"
            >
              Batal
            </Button>
            <Button 
              onClick={handleApprove} 
              disabled={submitting}
              className="bg-green-600 hover:bg-green-700 sm:w-auto"
            >
              {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
              <CheckCircle2 className="mr-2 size-4" />
              Setujui dan Tetapkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Modal */}
      <Dialog open={rejectModalOpen} onOpenChange={setRejectModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="flex size-10 items-center justify-center rounded-full bg-red-100">
                <XCircle className="size-5 text-red-700" />
              </div>
              <div>
                <DialogTitle className="text-lg">Tolak Usulan Perubahan Jabatan</DialogTitle>
                <DialogDescription className="text-xs">
                  Usulan akan dikembalikan ke Bidang Kepegawaian dengan alasan penolakan
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          
          {selectedUsulan && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border-2 border-red-100 bg-red-50/50 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1">
                    <div className="font-semibold text-red-900">{selectedUsulan.nama}</div>
                    <div className="text-xs text-red-700 mt-0.5">NIP: {selectedUsulan.nip}</div>
                    <div className="mt-2 text-xs text-red-800 bg-white/50 rounded px-2 py-1.5 inline-block">
                      {selectedUsulan.jabatanLama} (Grade {selectedUsulan.gradeLama}) → {selectedUsulan.jabatanBaru} (Grade {selectedUsulan.gradeBaru})
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="alasan" className="text-sm font-semibold text-red-900">
                  Alasan Penolakan <span className="text-red-600">*</span>
                </Label>
                <Textarea
                  id="alasan"
                  placeholder="Jelaskan secara rinci alasan penolakan usulan ini (minimal 10 karakter)..."
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  rows={4}
                  className="text-sm border-red-200 focus:border-red-400 focus:ring-red-400"
                />
                <div className="flex items-start gap-2 text-xs text-muted-foreground">
                  <AlertCircle className="size-3.5 mt-0.5 flex-shrink-0" />
                  <p>Alasan akan dikirim ke Bidang Kepegawaian untuk perbaikan usulan</p>
                </div>
              </div>
            </div>
          )}
          
          <DialogFooter className="gap-2 sm:gap-0">
            <Button 
              variant="outline" 
              onClick={() => {
                setRejectModalOpen(false)
                setAlasan("")
              }} 
              disabled={submitting}
              className="sm:w-auto"
            >
              Batal
            </Button>
            <Button 
              variant="destructive" 
              onClick={handleReject} 
              disabled={submitting || !alasan || alasan.length < 10}
              className="sm:w-auto"
            >
              {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
              <XCircle className="mr-2 size-4" />
              Tolak Usulan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
