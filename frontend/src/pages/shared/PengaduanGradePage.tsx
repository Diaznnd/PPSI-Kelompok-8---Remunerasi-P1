import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  Loader2,
  Lock,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { downloadSlipPerbaikanPdf } from "@/components/pegawai/pegawaiPdf"
import { rupiah } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  pengaduanGradeService,
  type CurrentGradeInfo,
  type GradeOpsi,
  type JabatanOpsi,
  type PengaduanGradeItem,
  type ProfilJabatanInfo,
  type RolePengaduanGrade,
  type SimulasiGradeResult,
  type SlipOpsi,
} from "@/services/pengaduanGradeService"

const STATUS_BADGE: Record<string, string> = {
  diajukan: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200",
  ditolak_kepegawaian: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200",
  menunggu_bendahara: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200",
  menunggu_verifikator: "border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-800/60 dark:bg-purple-950/40 dark:text-purple-200",
  dikembalikan_verifikator: "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800/60 dark:bg-orange-950/40 dark:text-orange-200",
  terverifikasi: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200",
}

const JENIS_PERUBAHAN_LABEL: Record<string, string> = {
  koreksi_grade: "Koreksi Kesalahan Grade / Jabatan",
  kenaikan_jabatan_fungsional: "Kenaikan Jabatan Fungsional",
  pengangkatan_pengelola: "Pengangkatan Jabatan Pengelola / Struktural",
}

const DESC_BY_ROLE: Record<RolePengaduanGrade, string> = {
  pegawai: "Ajukan pengaduan resmi apabila jabatan atau grade pada Slip P1 yang telah diterbitkan tidak sesuai dengan SK.",
  kepegawaian: "Verifikasi keabsahan klaim kesalahan jabatan dan grade berdasarkan SK pegawai sebelum diteruskan ke Bendahara Unit.",
  bendahara: "Lakukan perhitungan ulang P1 dengan grade baru pada halaman ini dan teruskan hasilnya ke Tim Verifikator.",
  verifikator: "Periksa hasil perhitungan perbaikan grade dari Bendahara dan terbitkan Slip Perbaikan P1 resmi.",
  "pj-unit": "Pemantauan pengaduan kesalahan grade dan penerbitan Slip Perbaikan di unit kerja Anda (hanya-baca).",
  "upt-remunerasi": "Pemantauan pengaduan kesalahan grade dan penerbitan Slip Perbaikan lintas unit kerja (hanya-baca).",
}

export default function PengaduanGradePage({ role }: { role: RolePengaduanGrade }) {
  const isReadOnly = role === "pj-unit" || role === "upt-remunerasi"
  const [searchParams, setSearchParams] = useSearchParams()
  const [items, setItems] = useState<PengaduanGradeItem[]>([])
  const [slips, setSlips] = useState<SlipOpsi[]>([])
  const [grades, setGrades] = useState<GradeOpsi[]>([])
  const [jabatans, setJabatans] = useState<JabatanOpsi[]>([])
  const [profilJabatan, setProfilJabatan] = useState<ProfilJabatanInfo | null>(null)
  const [currentGrade, setCurrentGrade] = useState<CurrentGradeInfo | null>(null)
  const [statusFilter, setStatusFilter] = useState("semua")
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<PengaduanGradeItem | null>(null)

  const [buatOpen, setBuatOpen] = useState(false)
  const [slipId, setSlipId] = useState("")
  const [isSlipLocked, setIsSlipLocked] = useState(false)
  const [jenisPerubahan, setJenisPerubahan] = useState("koreksi_grade")
  const [targetGrade, setTargetGrade] = useState<"fungsional" | "pengelola">("fungsional")
  const [jabatanUsulanId, setJabatanUsulanId] = useState("")
  const [gradeUsulanId, setGradeUsulanId] = useState("")
  const [nomorSk, setNomorSk] = useState("")
  const [tanggalBerlaku, setTanggalBerlaku] = useState("")
  const [nomorPak, setNomorPak] = useState("")
  const [uraian, setUraian] = useState("")
  const [berkas, setBerkas] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [warningMessage, setWarningMessage] = useState<string | null>(null)

  const [jabatanBaruId, setJabatanBaruId] = useState("")
  const [gradeBaruId, setGradeBaruId] = useState("")
  const [jabatanBaruNama, setJabatanBaruNama] = useState("")
  const [catatanAksi, setCatatanAksi] = useState("")
  const [simulasi, setSimulasi] = useState<SimulasiGradeResult | null>(null)
  const [simulasiPopupOpen, setSimulasiPopupOpen] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const muat = async () => {
    try {
      setLoading(true)
      const res = await pengaduanGradeService.list(role, statusFilter)
      setItems(Array.isArray(res.data) ? res.data : [])
      if (res.slips) setSlips(res.slips)
      if (res.grades) setGrades(res.grades)
      if (res.jabatans) setJabatans(res.jabatans)
      if (res.profil_jabatan !== undefined) setProfilJabatan(res.profil_jabatan ?? null)
      if (res.current_grade !== undefined) setCurrentGrade(res.current_grade ?? null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal memuat data pengaduan kesalahan grade.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    muat()
  }, [role, statusFilter])

  useEffect(() => {
    if (role !== "pegawai" || loading) return
    const paramSlipId = searchParams.get("slip_id")
    const lockParam = searchParams.get("lock") === "1"
    if (paramSlipId) {
      const matchedSlip = slips.find(
        (s) => String(s.id) === paramSlipId || s.periode === paramSlipId || s.nomor_slip === paramSlipId
      )
      if (matchedSlip) {
        setSlipId(String(matchedSlip.id))
        setIsSlipLocked(lockParam)
        setBuatOpen(true)
      }
    }
  }, [role, loading, slips, searchParams])

  const tutupFormBuat = (open: boolean) => {
    setBuatOpen(open)
    if (!open) {
      setIsSlipLocked(false)
      if (searchParams.has("slip_id") || searchParams.has("lock")) {
        setSearchParams({}, { replace: true })
      }
    }
  }

  const bukaFormFleksibel = () => {
    setIsSlipLocked(false)
    setSlipId("")
    setJenisPerubahan("koreksi_grade")
    setTargetGrade("fungsional")
    setJabatanUsulanId("")
    setGradeUsulanId("")
    setNomorSk("")
    setTanggalBerlaku("")
    setNomorPak("")
    setUraian("")
    setBerkas(null)
    setBuatOpen(true)
  }

  const bukaDetail = (item: PengaduanGradeItem) => {
    setSelected(item)
    setJabatanBaruId(String(item.jabatan_baru_id || item.jabatan_usulan_id || ""))
    setGradeBaruId(String(item.grade_baru_id || item.grade_usulan_id || ""))
    setJabatanBaruNama(item.jabatan_baru_nama || item.jabatan_usulan_nama || item.jabatan_lama_nama || "")
    setCatatanAksi("")
    setSimulasi(null)
    setSimulasiPopupOpen(false)
  }

  const slipDipilih = useMemo(
    () => slips.find((s) => String(s.id) === slipId),
    [slips, slipId]
  )

  const effectiveTargetGrade: "fungsional" | "pengelola" =
    jenisPerubahan === "pengangkatan_pengelola"
      ? "pengelola"
      : jenisPerubahan === "kenaikan_jabatan_fungsional"
      ? "fungsional"
      : targetGrade

  const jabatansPegawaiTersaring = useMemo(() => {
    return jabatans.filter((j) => {
      if (j.kelompok && j.kelompok !== effectiveTargetGrade) return false
      if (profilJabatan?.jenis_pegawai && j.untuk_jenis && j.untuk_jenis !== "Semua" && j.untuk_jenis !== profilJabatan.jenis_pegawai) {
        return false
      }
      return true
    })
  }, [jabatans, effectiveTargetGrade, profilJabatan?.jenis_pegawai])

  const jabatansKepegawaianTersaring = useMemo(() => {
    if (!selected) return jabatans
    const target = selected.target_grade || (selected.jenis_perubahan === "pengangkatan_pengelola" ? "pengelola" : "fungsional")
    return jabatans.filter((j) => {
      if (j.kelompok && j.kelompok !== target) return false
      if (selected.jenis_pegawai && j.untuk_jenis && j.untuk_jenis !== "Semua" && j.untuk_jenis !== selected.jenis_pegawai) {
        return false
      }
      return true
    })
  }, [jabatans, selected])

  const jabatanUsulanDipilih = useMemo(
    () => jabatansPegawaiTersaring.find((j) => String(j.id) === jabatanUsulanId),
    [jabatansPegawaiTersaring, jabatanUsulanId]
  )

  const highlightedGradeKode =
    effectiveTargetGrade === "pengelola" && profilJabatan?.jabatan_pengelola
      ? profilJabatan.jabatan_pengelola.kode_grade
      : effectiveTargetGrade === "fungsional" && profilJabatan?.jabatan_fungsional
      ? profilJabatan.jabatan_fungsional.kode_grade
      : slipDipilih?.grade_kode || currentGrade?.kode_grade || null
  const effectiveGradeUsulanId = jabatanUsulanDipilih ? String(jabatanUsulanDipilih.grade_id) : gradeUsulanId
  const isSameAsCurrentGrade = Boolean(
    effectiveGradeUsulanId &&
      ((effectiveTargetGrade === "pengelola" &&
        profilJabatan?.jabatan_pengelola &&
        String(profilJabatan.jabatan_pengelola.grade_id) === effectiveGradeUsulanId) ||
        (effectiveTargetGrade === "fungsional" &&
          profilJabatan?.jabatan_fungsional &&
          String(profilJabatan.jabatan_fungsional.grade_id) === effectiveGradeUsulanId) ||
        (!profilJabatan?.punya_dua_grade &&
          slipDipilih?.grade_id &&
          String(slipDipilih.grade_id) === effectiveGradeUsulanId))
  )

  const isDuplicateGradeComplaint = Boolean(
    slipId &&
      effectiveGradeUsulanId &&
      items.some(
        (it) =>
          String(it.hasil_perhitungan_id) === slipId &&
          it.status !== "ditolak_kepegawaian" &&
          (String(it.grade_usulan_id) === effectiveGradeUsulanId ||
            String(it.grade_baru_id) === effectiveGradeUsulanId)
      )
  )

  const handleAjukan = async () => {
    if (isSameAsCurrentGrade) {
      setWarningMessage("Grade yang Anda ajukan sudah sama dengan grade yang tercatat di sistem saat ini. Pengaduan tidak dapat diproses.")
      return
    }
    if (isDuplicateGradeComplaint) {
      setWarningMessage("Pengaduan untuk Slip P1 dan grade usulan yang sama sudah pernah diajukan atau sedang diproses.")
      return
    }
    if (!slipId || (!jabatanUsulanId && !gradeUsulanId) || !nomorSk.trim() || !tanggalBerlaku || uraian.trim().length < 10 || !berkas) {
      toast.error("Lengkapi Slip P1, Jabatan/Grade usulan, Nomor SK, Tanggal Berlaku/SPMT, Uraian (min. 10 karakter), dan berkas SK.")
      return
    }
    try {
      setSubmitting(true)
      await pengaduanGradeService.ajukanPegawai({
        hasil_perhitungan_id: Number(slipId),
        jenis_perubahan: jenisPerubahan,
        target_grade: effectiveTargetGrade,
        jabatan_usulan_id: jabatanUsulanId ? Number(jabatanUsulanId) : undefined,
        grade_usulan_id: effectiveGradeUsulanId ? Number(effectiveGradeUsulanId) : undefined,
        nomor_sk: nomorSk.trim(),
        tanggal_berlaku: tanggalBerlaku,
        nomor_pak: nomorPak.trim() || undefined,
        uraian: uraian.trim(),
        berkas,
      })
      toast.success("Pengaduan kesalahan grade resmi dikirim ke Bidang Kepegawaian.")
      tutupFormBuat(false)
      await muat()
    } catch (err: any) {
      const msg =
        err?.response?.data?.errors?.grade_usulan_id?.[0] ||
        err?.response?.data?.message ||
        "Gagal mengajukan pengaduan grade."
      if (err?.response?.status === 422 && err?.response?.data?.errors?.grade_usulan_id) {
        setWarningMessage(msg)
      } else {
        toast.error(msg)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleVerifikasiKepegawaian = async () => {
    if (!selected || (!jabatanBaruId && !gradeBaruId)) {
      toast.error("Pilih jabatan atau grade baru hasil verifikasi SK.")
      return
    }
    try {
      setProcessing(true)
      await pengaduanGradeService.verifikasiKepegawaian(selected.id, {
        jabatan_baru_id: jabatanBaruId ? Number(jabatanBaruId) : undefined,
        grade_baru_id: gradeBaruId ? Number(gradeBaruId) : undefined,
        jabatan_baru_nama: jabatanBaruNama.trim() || undefined,
        catatan: catatanAksi.trim() || undefined,
      })
      toast.success("Pengaduan grade diverifikasi dan diteruskan ke Bendahara Unit.")
      setSelected(null)
      await muat()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal memverifikasi pengaduan grade.")
    } finally {
      setProcessing(false)
    }
  }

  const handleTolakKepegawaian = async () => {
    if (!selected || catatanAksi.trim().length < 5) {
      toast.error("Isi alasan penolakan minimal 5 karakter.")
      return
    }
    try {
      setProcessing(true)
      await pengaduanGradeService.tolakKepegawaian(selected.id, catatanAksi.trim())
      toast.success("Pengaduan grade ditolak oleh Kepegawaian.")
      setSelected(null)
      await muat()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal menolak pengaduan.")
    } finally {
      setProcessing(false)
    }
  }

  const handleHitungSimulasi = async () => {
    if (!selected) return
    try {
      setSimulating(true)
      const res = await pengaduanGradeService.simulasiBendahara(selected.id)
      setSimulasi(res)
      setSimulasiPopupOpen(true)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal menghitung simulasi grade baru.")
    } finally {
      setSimulating(false)
    }
  }

  const handleSimpanBendahara = async () => {
    if (!selected || !simulasi) {
      toast.error("Lakukan perhitungan ulang terlebih dahulu sebelum meneruskan ke Verifikator.")
      return
    }
    try {
      setProcessing(true)
      await pengaduanGradeService.hitungDanTeruskanBendahara(selected.id, catatanAksi.trim() || undefined)
      toast.success("Hasil perhitungan ulang disimpan dan diteruskan ke Tim Verifikator.")
      setSimulasiPopupOpen(false)
      setSelected(null)
      await muat()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal menyimpan perhitungan ulang.")
    } finally {
      setProcessing(false)
    }
  }

  const handleVerifikasiVerifikator = async () => {
    if (!selected) return
    try {
      setProcessing(true)
      await pengaduanGradeService.verifikasiVerifikator(selected.id, catatanAksi.trim() || undefined)
      toast.success("Slip Perbaikan terverifikasi, data pegawai diperbarui, dan Slip Perbaikan diterbitkan.")
      setSelected(null)
      await muat()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal memverifikasi Slip Perbaikan.")
    } finally {
      setProcessing(false)
    }
  }

  const handleKembalikanVerifikator = async () => {
    if (!selected || catatanAksi.trim().length < 5) {
      toast.error("Isi catatan pengembalian minimal 5 karakter.")
      return
    }
    try {
      setProcessing(true)
      await pengaduanGradeService.kembalikanVerifikator(selected.id, catatanAksi.trim())
      toast.success("Pengaduan grade dikembalikan ke Bendahara.")
      setSelected(null)
      await muat()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Gagal mengembalikan pengaduan.")
    } finally {
      setProcessing(false)
    }
  }

  const handleUnduhSlipPerbaikanPdf = async (item: PengaduanGradeItem) => {
    try {
      setDownloadingPdf(true)
      await downloadSlipPerbaikanPdf(item)
      toast.success("Slip Perbaikan P1 resmi (PDF) berhasil diunduh.")
    } catch {
      toast.error("Gagal mengunduh Slip Perbaikan PDF.")
    } finally {
      setDownloadingPdf(false)
    }
  }

  const angkaPreview = selected
    ? {
        nilaiBaru: simulasi?.nilai_jabatan_baru ?? selected.nilai_jabatan_baru,
        grossBaru: simulasi?.p1_gross_baru ?? selected.p1_gross_baru,
        potonganBaru: simulasi?.potongan_baru ?? selected.potongan_baru,
        brutoBaru: simulasi?.p1_bruto_baru ?? selected.p1_bruto_baru,
        selisih: simulasi?.selisih_p1 ?? selected.selisih_p1,
      }
    : null

  return (
    <div className="w-full space-y-5 pb-8">
      <PageHeading
        title="Pengaduan Kesalahan Grade & Slip Perbaikan"
        desc={DESC_BY_ROLE[role]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {isReadOnly && (
              <Badge variant="outline" className="gap-1.5 border-slate-300 bg-muted/50 text-xs">
                <Eye className="size-3.5" /> Hanya Baca (Pengawas)
              </Badge>
            )}
            {role === "pegawai" && (
              <Button onClick={bukaFormFleksibel}>
                <Plus className="mr-1.5 size-4" /> Ajukan Pengaduan Grade
              </Button>
            )}
          </div>
        }
      />

      <Panel className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <Label className="text-xs text-muted-foreground">Status Pengaduan:</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 w-56 bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="semua">Semua Status</SelectItem>
                <SelectItem value="diajukan">Menunggu Kepegawaian</SelectItem>
                <SelectItem value="menunggu_bendahara">Menunggu Bendahara</SelectItem>
                <SelectItem value="menunggu_verifikator">Menunggu Verifikator</SelectItem>
                <SelectItem value="dikembalikan_verifikator">Dikembalikan ke Bendahara</SelectItem>
                <SelectItem value="terverifikasi">Terverifikasi (Slip Perbaikan)</SelectItem>
                <SelectItem value="ditolak_kepegawaian">Ditolak Kepegawaian</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <span className="text-xs text-muted-foreground">{items.length} pengaduan</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" /> Memuat pengaduan grade...
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <ShieldAlert className="size-8 text-muted-foreground/50" />
            <p className="text-sm font-medium">Belum ada pengaduan kesalahan grade</p>
            <p className="max-w-md text-xs text-muted-foreground">
              {role === "pegawai"
                ? "Jika jabatan atau grade pada Slip P1 yang sudah terbit tidak sesuai SK, ajukan pengaduan resmi beserta bukti SK."
                : "Pengaduan kesalahan grade akan tampil di sini sesuai tahapan verifikasi."}
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y md:hidden">
              {items.map((item) => (
                <div key={item.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-primary">{item.nomor_pengaduan}</p>
                      <p className="font-semibold text-foreground">{item.nama_pegawai}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.periode_label} • {item.unit_nama}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" className="h-8 shrink-0 text-xs" onClick={() => bukaDetail(item)}>
                      Detail
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Badge variant="outline">{item.grade_lama_kode || "-"}</Badge>
                    <ArrowRight className="size-3.5 text-muted-foreground" />
                    <Badge variant="outline" className="border-primary/40 text-primary">
                      {item.grade_baru_kode || item.grade_usulan_kode || "-"}
                    </Badge>
                    {item.selisih_p1 !== null && (
                      <span
                        className={cn(
                          "ml-auto font-semibold tabular-nums",
                          item.selisih_p1 > 0
                            ? "text-emerald-700 dark:text-emerald-300"
                            : item.selisih_p1 < 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-muted-foreground"
                        )}
                      >
                        {item.selisih_p1 > 0 ? "+" : ""}
                        {rupiah(item.selisih_p1)}
                      </span>
                    )}
                  </div>
                  <Badge variant="outline" className={cn("text-[11px]", STATUS_BADGE[item.status])}>
                    {item.status_label}
                  </Badge>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="pl-6">Nomor</TableHead>
                    <TableHead>Pegawai</TableHead>
                    <TableHead>Periode Slip</TableHead>
                    <TableHead>Grade (Lama → Baru)</TableHead>
                    <TableHead className="text-right">Selisih P1</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-6 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id} className="hover:bg-muted/20">
                      <TableCell className="pl-6 font-mono text-xs font-semibold">{item.nomor_pengaduan}</TableCell>
                      <TableCell>
                        <p className="text-sm font-medium">{item.nama_pegawai}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.NIP} • {item.unit_nama}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium">{item.periode_label}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{item.nomor_slip_awal || "-"}</p>
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-medium">{item.grade_lama_kode || "-"}</span>
                        <span className="mx-1.5 text-muted-foreground">→</span>
                        <span className="font-semibold text-primary">
                          {item.grade_baru_kode || item.grade_usulan_kode || "-"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        {item.selisih_p1 === null ? (
                          <span className="text-muted-foreground">-</span>
                        ) : (
                          <span
                            className={
                              item.selisih_p1 > 0
                                ? "text-emerald-700 dark:text-emerald-300"
                                : item.selisih_p1 < 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-muted-foreground"
                            }
                          >
                            {item.selisih_p1 > 0 ? "+" : ""}
                            {rupiah(item.selisih_p1)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={cn("text-[11px]", STATUS_BADGE[item.status])}>
                          {item.status_label}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => bukaDetail(item)}>
                          {isReadOnly ? "Lihat" : "Detail / Proses"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </Panel>

      <Dialog open={buatOpen} onOpenChange={tutupFormBuat}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader className="border-b pb-3.5 text-left">
            <DialogTitle className="text-base font-bold sm:text-lg">
              Formulir Pengaduan Kesalahan Grade &amp; Jabatan
            </DialogTitle>
            <DialogDescription className="text-xs">
              Lengkapi data berikut sesuai Surat Keputusan (SK) resmi untuk diverifikasi oleh Bidang Kepegawaian Unit.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-1">
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      {slipDipilih ? "Jabatan & Grade Tercatat pada Slip" : "Jabatan & Grade Saat Ini"}
                    </p>
                    {profilJabatan?.jenis_pegawai && (
                      <Badge variant="secondary" className="text-[10px]">
                        {profilJabatan.jenis_pegawai}
                      </Badge>
                    )}
                    {profilJabatan?.punya_dua_grade && (
                      <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        Memiliki 2 Grade
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-base font-bold text-primary">
                    {highlightedGradeKode || "Belum tercatat"}
                  </p>
                  {profilJabatan?.punya_dua_grade ? (
                    <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
                      <p>
                        Fungsional: <strong>{profilJabatan.jabatan_fungsional?.nama_jabatan}</strong> ({profilJabatan.jabatan_fungsional?.kode_grade})
                      </p>
                      <p>
                        Pengelola: <strong>{profilJabatan.jabatan_pengelola?.nama_jabatan}</strong> ({profilJabatan.jabatan_pengelola?.kode_grade})
                      </p>
                    </div>
                  ) : (
                    currentGrade?.jabatan && (
                      <p className="mt-0.5 text-xs text-muted-foreground">{currentGrade.jabatan}</p>
                    )
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <Badge variant="outline" className="border-primary/40 bg-background text-[11px] text-primary">
                    {effectiveTargetGrade === "pengelola" ? "Grade Pengelola" : "Grade Fungsional"}
                  </Badge>
                  {(slipDipilih?.nilai_jabatan || currentGrade?.nilai) && (
                    <p className="mt-1.5 text-xs font-semibold tabular-nums text-foreground">
                      Nilai: {rupiah(slipDipilih ? slipDipilih.nilai_jabatan : (currentGrade?.nilai ?? 0))}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border bg-muted/15 p-3.5 sm:p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                1. Identitas Slip &amp; Jenis Perubahan
              </p>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Label className="text-xs font-semibold">Slip P1 Bermasalah *</Label>
                    {isSlipLocked && (
                      <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-[10px] text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        <Lock className="size-2.5" /> Terkunci
                      </Badge>
                    )}
                  </div>
                  <Select value={slipId} onValueChange={setSlipId} disabled={isSlipLocked}>
                    <SelectTrigger className={cn("w-full min-w-0", isSlipLocked && "bg-muted/60 opacity-90")}>
                      <SelectValue placeholder={slips.length === 0 ? "Belum ada slip P1 terbit" : "Pilih slip P1"} />
                    </SelectTrigger>
                    <SelectContent>
                      {slips.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.periode_label} — {s.nomor_slip} (Grade {s.grade_kode || "-"})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs font-semibold">Jenis Pengajuan Perubahan *</Label>
                  <Select
                    value={jenisPerubahan}
                    onValueChange={(v) => {
                      setJenisPerubahan(v)
                      setJabatanUsulanId("")
                      setGradeUsulanId("")
                    }}
                  >
                    <SelectTrigger className="w-full min-w-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(JENIS_PERUBAHAN_LABEL).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {jenisPerubahan === "koreksi_grade" && profilJabatan?.punya_dua_grade && (
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs font-semibold">Grade Mana yang Akan Diubah? *</Label>
                  <Select
                    value={targetGrade}
                    onValueChange={(v) => {
                      setTargetGrade(v as "fungsional" | "pengelola")
                      setJabatanUsulanId("")
                      setGradeUsulanId("")
                    }}
                  >
                    <SelectTrigger className="w-full min-w-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fungsional">
                        Jabatan Fungsional ({profilJabatan.jabatan_fungsional?.nama_jabatan} · {profilJabatan.jabatan_fungsional?.kode_grade})
                      </SelectItem>
                      <SelectItem value="pengelola">
                        Jabatan Pengelola ({profilJabatan.jabatan_pengelola?.nama_jabatan} · {profilJabatan.jabatan_pengelola?.kode_grade})
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-3 rounded-xl border bg-muted/15 p-3.5 sm:p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                2. Usulan Jabatan, Grade &amp; Dasar SK
              </p>
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs font-semibold">Jabatan &amp; Grade yang Seharusnya (Sesuai SK) *</Label>
                {jabatansPegawaiTersaring.length > 0 ? (
                  <Select
                    value={jabatanUsulanId}
                    onValueChange={(v) => {
                      setJabatanUsulanId(v)
                      const j = jabatansPegawaiTersaring.find((x) => String(x.id) === v)
                      if (j) setGradeUsulanId(String(j.grade_id))
                    }}
                  >
                    <SelectTrigger className="w-full min-w-0">
                      <SelectValue placeholder="Pilih jabatan & grade sesuai SK" />
                    </SelectTrigger>
                    <SelectContent>
                      {jabatansPegawaiTersaring.map((j) => {
                        const isCurrent = highlightedGradeKode === j.kode_grade
                        return (
                          <SelectItem
                            key={j.id}
                            value={String(j.id)}
                            className={cn(isCurrent && "bg-amber-50/90 font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200")}
                          >
                            <span className="inline-flex items-center gap-2">
                              <span>{j.nama_jabatan} · {j.kode_grade} ({rupiah(j.nilai)})</span>
                              {isCurrent && (
                                <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                                  Grade Saat Ini
                                </span>
                              )}
                            </span>
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select value={gradeUsulanId} onValueChange={setGradeUsulanId}>
                    <SelectTrigger className="w-full min-w-0">
                      <SelectValue placeholder="Pilih grade usulan" />
                    </SelectTrigger>
                    <SelectContent>
                      {grades.map((g) => (
                        <SelectItem key={g.id} value={String(g.id)}>
                          {g.kode_grade} ({rupiah(g.nilai)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {isSameAsCurrentGrade && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    Grade yang dipilih sama dengan grade tercatat saat ini. Pilih jabatan/grade yang berbeda sesuai SK.
                  </p>
                )}
                {isDuplicateGradeComplaint && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    Pengaduan untuk Slip P1 dan grade ini sudah pernah diajukan atau sedang diproses.
                  </p>
                )}
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Nomor SK *</Label>
                  <Input
                    value={nomorSk}
                    onChange={(e) => setNomorSk(e.target.value)}
                    placeholder="mis. 1234/UN16/KP/2026"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Tanggal SPMT / TMT *</Label>
                  <Input
                    type="date"
                    value={tanggalBerlaku}
                    onChange={(e) => setTanggalBerlaku(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Nomor PAK (Opsional)</Label>
                <Input
                  value={nomorPak}
                  onChange={(e) => setNomorPak(e.target.value)}
                  placeholder="Isi jika kenaikan jabatan fungsional memiliki nomor PAK"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border bg-muted/15 p-3.5 sm:p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                3. Uraian &amp; Lampiran Dokumen Pendukung
              </p>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Uraian Permasalahan *</Label>
                <Textarea
                  rows={3}
                  value={uraian}
                  onChange={(e) => setUraian(e.target.value)}
                  placeholder="Jelaskan ketidaksesuaian jabatan/grade pada Slip P1 dengan dokumen SK resmi Anda..."
                />
                <p className="text-right text-[11px] text-muted-foreground">
                  {uraian.trim().length}/10 karakter minimum
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Lampiran Berkas SK / SPMT (PDF/JPG/PNG, maks 5 MB) *</Label>
                {berkas ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <Paperclip className="size-4 shrink-0 text-primary" />
                      <span className="truncate font-medium">{berkas.name}</span>
                      <span className="shrink-0 text-muted-foreground">
                        ({(berkas.size / 1024).toFixed(0)} KB)
                      </span>
                    </div>
                    <Button type="button" size="icon" variant="ghost" className="size-7 shrink-0" onClick={() => setBerkas(null)}>
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed bg-background px-4 py-5 text-center transition-colors hover:border-primary/50 hover:bg-primary/5">
                    <UploadCloud className="size-5 text-primary" />
                    <span className="text-xs font-medium text-foreground">Unggah berkas SK / SPMT resmi</span>
                    <span className="text-[11px] text-muted-foreground">Format: PDF, JPG, JPEG, atau PNG (maks. 5 MB)</span>
                    <Input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) => setBerkas(e.target.files?.[0] ?? null)}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="border-t pt-3.5">
            <Button variant="outline" onClick={() => tutupFormBuat(false)} disabled={submitting}>
              Batal
            </Button>
            <Button onClick={handleAjukan} disabled={submitting || slips.length === 0}>
              {submitting ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Send className="mr-1.5 size-4" />}
              Kirim Pengaduan Resmi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          {selected && (
            <>
              <DialogHeader className="border-b pb-3">
                <DialogTitle className="flex flex-wrap items-center gap-2 text-base sm:text-lg">
                  <span>{selected.nomor_pengaduan}</span>
                  <Badge variant="outline" className={STATUS_BADGE[selected.status]}>
                    {selected.status_label}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {selected.nama_pegawai} (NIP. {selected.NIP} • {selected.jenis_pegawai || "Pegawai"}) • {selected.unit_nama} • Periode {selected.periode_label}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="grid gap-3 rounded-xl border bg-muted/20 p-3.5 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-muted-foreground">Jabatan &amp; Grade Awal</p>
                    <p className="mt-0.5 font-semibold">{selected.grade_lama_kode || "-"}</p>
                    <p className="text-[11px] text-muted-foreground">{selected.jabatan_lama_nama || "-"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Usulan Pegawai</p>
                    <p className="mt-0.5 font-semibold text-sky-700 dark:text-sky-300">
                      {selected.grade_usulan_kode || "-"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{selected.jabatan_usulan_nama || "-"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Verifikasi Kepegawaian</p>
                    <p className="mt-0.5 font-semibold text-primary">
                      {selected.grade_baru_kode || "Menunggu Verifikasi"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{selected.jabatan_baru_nama || "-"}</p>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border p-3.5 text-xs">
                  <div className="grid gap-2 border-b pb-2 sm:grid-cols-3">
                    <div>
                      <span className="text-muted-foreground">Jenis:</span>{" "}
                      <span className="font-medium">
                        {JENIS_PERUBAHAN_LABEL[selected.jenis_perubahan || "koreksi_grade"] || selected.jenis_perubahan}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Nomor SK:</span>{" "}
                      <span className="font-medium">{selected.nomor_sk || "-"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">TMT / Berlaku:</span>{" "}
                      <span className="font-medium">{selected.tanggal_berlaku || "-"}</span>
                    </div>
                  </div>
                  <p className="font-semibold text-foreground">Uraian Pengaduan</p>
                  <p className="whitespace-pre-line text-muted-foreground">{selected.uraian}</p>
                  {selected.ada_lampiran && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="mt-1 h-7 text-xs"
                      onClick={() => pengaduanGradeService.openLampiran(role, selected.id)}
                    >
                      <Paperclip className="mr-1.5 size-3.5" />
                      Lihat Dokumen SK ({selected.lampiran_nama || "Berkas"})
                    </Button>
                  )}
                </div>

                {(angkaPreview?.brutoBaru !== null && angkaPreview?.brutoBaru !== undefined) ||
                role === "bendahara" ? (
                  <div className="space-y-3 rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                        <Calculator className="size-4 text-primary" />
                        Perbandingan Perhitungan P1 (Terbit vs Grade Baru)
                      </h3>
                      {role === "bendahara" &&
                        (selected.status === "menunggu_bendahara" ||
                          selected.status === "dikembalikan_verifikator") && (
                          <Button size="sm" onClick={handleHitungSimulasi} disabled={simulating}>
                            {simulating ? (
                              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                            ) : (
                              <Calculator className="mr-1.5 size-3.5" />
                            )}
                            Hitung dengan Grade Baru
                          </Button>
                        )}
                    </div>

                    <div className="grid gap-3 text-xs sm:grid-cols-2">
                      <div className="space-y-1.5 rounded-lg border bg-muted/20 p-3">
                        <p className="font-semibold text-muted-foreground">
                          Perhitungan Sudah Terbit ({selected.grade_lama_kode || "Lama"})
                        </p>
                        <div className="flex justify-between">
                          <span>Nilai Jabatan</span>
                          <span className="tabular-nums">{rupiah(selected.nilai_jabatan_lama)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>P1 Awal (Gross)</span>
                          <span className="tabular-nums">{rupiah(selected.p1_gross_lama)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Total Potongan</span>
                          <span className="tabular-nums text-rose-600">- {rupiah(selected.potongan_lama)}</span>
                        </div>
                        <div className="flex justify-between border-t pt-1.5 font-bold">
                          <span>P1 Bruto Terbit</span>
                          <span className="tabular-nums">{rupiah(selected.p1_bruto_lama)}</span>
                        </div>
                      </div>

                      <div className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3">
                        <p className="font-semibold text-primary">
                          Perhitungan Mandiri Baru ({selected.grade_baru_kode || "Baru"})
                        </p>
                        <div className="flex justify-between">
                          <span>Nilai Jabatan</span>
                          <span className="tabular-nums">
                            {angkaPreview?.nilaiBaru !== null && angkaPreview?.nilaiBaru !== undefined
                              ? rupiah(angkaPreview.nilaiBaru)
                              : "-"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>P1 Awal (Gross)</span>
                          <span className="tabular-nums">
                            {angkaPreview?.grossBaru !== null && angkaPreview?.grossBaru !== undefined
                              ? rupiah(angkaPreview.grossBaru)
                              : "-"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Total Potongan</span>
                          <span className="tabular-nums text-rose-600">
                            {angkaPreview?.potonganBaru !== null && angkaPreview?.potonganBaru !== undefined
                              ? `- ${rupiah(angkaPreview.potonganBaru)}`
                              : "-"}
                          </span>
                        </div>
                        <div className="flex justify-between border-t pt-1.5 font-bold">
                          <span>P1 Bruto Baru</span>
                          <span className="tabular-nums">
                            {angkaPreview?.brutoBaru !== null && angkaPreview?.brutoBaru !== undefined
                              ? rupiah(angkaPreview.brutoBaru)
                              : "-"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {angkaPreview?.selisih !== null && angkaPreview?.selisih !== undefined && (
                      <div
                        className={cn(
                          "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-semibold",
                          angkaPreview.selisih > 0
                            ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200"
                            : angkaPreview.selisih < 0
                            ? "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
                            : "border-border bg-muted/40"
                        )}
                      >
                        <span>
                          Selisih (Perhitungan Baru − Perhitungan Terbit):{" "}
                          {angkaPreview.selisih > 0
                            ? "Kurang Bayar (Grade Baru Lebih Besar)"
                            : angkaPreview.selisih < 0
                            ? "Lebih Bayar (Grade Baru Lebih Kecil)"
                            : "Nihil"}
                        </span>
                        <span className="text-sm font-bold tabular-nums">
                          {angkaPreview.selisih > 0 ? "+" : ""}
                          {rupiah(angkaPreview.selisih)}
                        </span>
                      </div>
                    )}
                  </div>
                ) : null}

                {selected.status === "terverifikasi" && (
                  <div className="space-y-4 rounded-xl border border-slate-300 bg-card p-4 shadow-xs dark:border-slate-700">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                      <div className="flex items-center gap-3">
                        <img src="/LOGO UNAND.svg" alt="Logo UNAND" className="size-10 object-contain" />
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Universitas Andalas • {selected.unit_nama}
                          </p>
                          <p className="text-sm font-bold text-foreground">
                            SLIP PERBAIKAN P1 — {selected.nomor_slip_perbaikan}
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        className="bg-emerald-700 text-white hover:bg-emerald-800"
                        disabled={downloadingPdf}
                        onClick={() => handleUnduhSlipPerbaikanPdf(selected)}
                      >
                        {downloadingPdf ? (
                          <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                        ) : (
                          <Download className="mr-1.5 size-3.5" />
                        )}
                        Unduh Slip Perbaikan (PDF)
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div className="space-y-1">
                        <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                          <FileCheck2 className="size-4" /> Data Jabatan &amp; Grade Pegawai Telah Diperbarui Otomatis
                        </p>
                        <p className="text-muted-foreground">
                          Slip Perbaikan resmi dengan kop surat dan stamp persetujuan Verifikator tersedia dalam format PDF.
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-lg border-2 border-emerald-700/70 bg-emerald-50/80 px-3 py-2 text-emerald-900 dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                        <img src="/LOGO UNAND.svg" alt="UNAND" className="size-7 shrink-0 object-contain" />
                        <div className="leading-tight">
                          <p className="text-[9px] font-bold tracking-wider uppercase">DISETUJUI VERIFIKATOR</p>
                          <p className="text-[11px] font-semibold">
                            {selected.diverifikasi_verifikator_oleh_nama || "Tim Verifikator"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {(selected.catatan_kepegawaian || selected.catatan_bendahara || selected.catatan_verifikator) && (
                  <div className="space-y-1.5 rounded-xl border bg-muted/20 p-3.5 text-xs">
                    {selected.catatan_kepegawaian && (
                      <p>
                        <strong>Catatan Kepegawaian:</strong> {selected.catatan_kepegawaian}
                      </p>
                    )}
                    {selected.catatan_bendahara && (
                      <p>
                        <strong>Catatan Bendahara:</strong> {selected.catatan_bendahara}
                      </p>
                    )}
                    {selected.catatan_verifikator && (
                      <p>
                        <strong>Catatan Verifikator:</strong> {selected.catatan_verifikator}
                      </p>
                    )}
                  </div>
                )}

                {!isReadOnly && role === "kepegawaian" && selected.status === "diajukan" && (
                  <div className="space-y-3 rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">Formulir Verifikasi Bidang Kepegawaian</p>
                      <Badge variant="outline" className="text-[11px]">
                        {selected.jenis_pegawai || "Pegawai"} • {selected.target_grade === "pengelola" ? "Target: Jabatan Pengelola" : "Target: Jabatan Fungsional"}
                      </Badge>
                    </div>
                    {jabatansKepegawaianTersaring.length > 0 ? (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Jabatan &amp; Grade Baru Terverifikasi *</Label>
                        <Select
                          value={jabatanBaruId}
                          onValueChange={(v) => {
                            setJabatanBaruId(v)
                            const j = jabatansKepegawaianTersaring.find((x) => String(x.id) === v)
                            if (j) {
                              setGradeBaruId(String(j.grade_id))
                              setJabatanBaruNama(j.nama_jabatan)
                            }
                          }}
                        >
                          <SelectTrigger className="w-full min-w-0">
                            <SelectValue placeholder="Pilih jabatan & grade hasil verifikasi SK" />
                          </SelectTrigger>
                          <SelectContent>
                            {jabatansKepegawaianTersaring.map((j) => (
                              <SelectItem key={j.id} value={String(j.id)}>
                                {j.nama_jabatan} · {j.kode_grade} ({rupiah(j.nilai)})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Grade Baru Terverifikasi *</Label>
                          <Select value={gradeBaruId} onValueChange={setGradeBaruId}>
                            <SelectTrigger>
                              <SelectValue placeholder="Pilih grade baru" />
                            </SelectTrigger>
                            <SelectContent>
                              {grades.map((g) => (
                                <SelectItem key={g.id} value={String(g.id)}>
                                  {g.kode_grade} ({rupiah(g.nilai)})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">Nama Jabatan Baru</Label>
                          <Input value={jabatanBaruNama} onChange={(e) => setJabatanBaruNama(e.target.value)} />
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Data master jabatan &amp; grade pegawai akan diperbarui otomatis setelah verifikasi akhir oleh Tim Verifikator.
                    </p>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Catatan Verifikasi Kepegawaian (wajib jika menolak)</Label>
                      <Textarea rows={2} value={catatanAksi} onChange={(e) => setCatatanAksi(e.target.value)} />
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="destructive" onClick={handleTolakKepegawaian} disabled={processing}>
                        <XCircle className="mr-1.5 size-4" /> Tolak Pengaduan
                      </Button>
                      <Button onClick={handleVerifikasiKepegawaian} disabled={processing}>
                        <CheckCircle2 className="mr-1.5 size-4" /> Verifikasi &amp; Teruskan ke Bendahara
                      </Button>
                    </div>
                  </div>
                )}

                {!isReadOnly &&
                  role === "bendahara" &&
                  (selected.status === "menunggu_bendahara" ||
                    selected.status === "dikembalikan_verifikator") && (
                    <div className="space-y-3 rounded-xl border p-4">
                      <p className="text-sm font-semibold">Tindak Lanjut Bendahara Unit</p>
                      {!simulasi ? (
                        <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
                          Klik tombol <strong>Hitung dengan Grade Baru</strong> di atas terlebih dahulu untuk menampilkan hasil perhitungan sebelum meneruskan ke Verifikator.
                        </p>
                      ) : (
                        <>
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Catatan Bendahara (Opsional)</Label>
                            <Textarea rows={2} value={catatanAksi} onChange={(e) => setCatatanAksi(e.target.value)} />
                          </div>
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button onClick={handleSimpanBendahara} disabled={processing}>
                              {processing ? (
                                <Loader2 className="mr-1.5 size-4 animate-spin" />
                              ) : (
                                <Send className="mr-1.5 size-4" />
                              )}
                              Simpan Hitungan &amp; Teruskan ke Verifikator
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                {!isReadOnly && role === "verifikator" && selected.status === "menunggu_verifikator" && (
                  <div className="space-y-3 rounded-xl border p-4">
                    <p className="text-sm font-semibold">Formulir Verifikasi Akhir Tim Verifikator</p>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Catatan Verifikator (wajib jika mengembalikan)</Label>
                      <Textarea rows={2} value={catatanAksi} onChange={(e) => setCatatanAksi(e.target.value)} />
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="outline" onClick={handleKembalikanVerifikator} disabled={processing}>
                        <RotateCcw className="mr-1.5 size-4" /> Kembalikan ke Bendahara
                      </Button>
                      <Button onClick={handleVerifikasiVerifikator} disabled={processing}>
                        <CheckCircle2 className="mr-1.5 size-4" /> Verifikasi &amp; Terbitkan Slip Perbaikan
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={simulasiPopupOpen} onOpenChange={setSimulasiPopupOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calculator className="size-5 text-primary" /> Hasil Perhitungan Ulang Grade
            </DialogTitle>
            <DialogDescription className="text-xs">
              Berikut hasil perhitungan mandiri menggunakan grade baru ({simulasi?.grade_baru_kode}) dibandingkan Slip P1 yang sudah terbit.
            </DialogDescription>
          </DialogHeader>
          {simulasi && (
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5 rounded-xl border bg-muted/20 p-3.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">P1 Bruto Sudah Terbit</span>
                  <span className="font-semibold tabular-nums">{rupiah(simulasi.p1_bruto_lama)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">P1 Awal (Gross) Grade Baru</span>
                  <span className="tabular-nums">{rupiah(simulasi.p1_gross_baru)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Potongan</span>
                  <span className="tabular-nums text-rose-600">- {rupiah(simulasi.potongan_baru)}</span>
                </div>
                <div className="flex justify-between border-t pt-1.5 font-bold text-primary">
                  <span>P1 Bruto Baru</span>
                  <span className="tabular-nums">{rupiah(simulasi.p1_bruto_baru)}</span>
                </div>
              </div>

              <div
                className={cn(
                  "flex items-center justify-between rounded-lg border px-3.5 py-2.5 font-semibold",
                  simulasi.selisih_p1 > 0
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : simulasi.selisih_p1 < 0
                    ? "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
                    : "border-border bg-muted/40"
                )}
              >
                <span>
                  {simulasi.selisih_p1 > 0
                    ? "Kurang Bayar"
                    : simulasi.selisih_p1 < 0
                    ? "Lebih Bayar"
                    : "Nihil"}
                </span>
                <span className="text-sm font-bold tabular-nums">
                  {simulasi.selisih_p1 > 0 ? "+" : ""}
                  {rupiah(simulasi.selisih_p1)}
                </span>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Catatan Bendahara (Opsional)</Label>
                <Textarea rows={2} value={catatanAksi} onChange={(e) => setCatatanAksi(e.target.value)} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSimulasiPopupOpen(false)} disabled={processing}>
              Tutup
            </Button>
            <Button onClick={handleSimpanBendahara} disabled={processing || !simulasi}>
              {processing ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Send className="mr-1.5 size-4" />}
              Konfirmasi &amp; Teruskan ke Verifikator
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!warningMessage} onOpenChange={(o) => !o && setWarningMessage(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="size-5 shrink-0" /> Pengajuan Tidak Dapat Diproses
            </DialogTitle>
            <DialogDescription className="pt-1 text-xs leading-relaxed text-foreground">
              {warningMessage}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setWarningMessage(null)}>Mengerti</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
