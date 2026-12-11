import { useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Loader2,
  Search,
  User,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { pjUnitService } from "@/services/pjUnitService"
import { KalenderAbsensi } from "@/components/absensi/KalenderAbsensi"
import { olehPelaku } from "@/lib/pelaku"
import { gayaStatus, GAYA_PENANDA, jenisPenandaBulan, penandaDariServer, type HariKalender, type PenandaServer } from "@/components/absensi/kalender"
import {
  hitungRekapHarian,
  simbolSel,
  KOLOM_REKAP_HARIAN,
  labelBulanAbsensi,
  labelStatusHarian,
  labelTanggalPanjang,
  type KolomRekapHarian,
  type RekapHarian,
} from "@/lib/absensiHarian"

const JUDUL_KOLOM_REKAP: Record<KolomRekapHarian, string> = {
  H: "Hadir",
  DL: "Dinas Luar / Tugas Dinas",
  TL: "Terlambat",
  C: "Cuti",
  I: "Izin",
  S: "Sakit",
  A: "Alpa / Tidak Datang (TD)",
  Libur: "Libur (Sabtu, Minggu, OFF)",
}

const WARNA_KOLOM_REKAP: Partial<Record<KolomRekapHarian, string>> = {
  H: "font-semibold text-emerald-700 dark:text-emerald-300",
  DL: "text-sky-700 dark:text-sky-300",
  TL: "text-amber-700 dark:text-amber-300",
  A: "font-medium text-rose-600 dark:text-rose-400",
  Libur: "text-muted-foreground",
}

interface DetailBaris {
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
  tl_detail?: number[]
  psw_detail?: number[]
  /** Jam lembur (HH:MM): hari kerja setelah 16:00 maks. 4 jam; hari libur maks. 8 jam. */
  lembur_normal?: string
  lembur_libur?: string
  lembur_total?: string
  jenis?: string
  daily_cells?: Record<string, string> | null
  dikoreksi?: boolean
  alasan_koreksi?: string | null
  penanda_harian?: Record<string, PenandaServer>
}

interface PresensiReportDetail {
  id: number
  periode: string
  masa_file: string
  nama_file?: string
  unit: { id: number; kode: string; nama: string }
  uploader: { nip: string; nama: string }
  status: string
  status_approval: "draft" | "menunggu_approval" | "disetujui" | "ditolak"
  jumlah_valid: number
  jumlah_gagal: number
  dimpor_at: string
  diajukan_at?: string | null
  approved_by?: { nip: string; nama: string } | null
  approved_at?: string | null
  catatan_approval?: string | null
  alasan_penolakan?: string | null
  can_be_approved: boolean
  detail_presensi: DetailBaris[]
}

export default function ApprovalPresensiDetailPage() {
  const { id } = useParams()
  const [loading, setLoading] = useState(true)
  const [report, setReport] = useState<PresensiReportDetail | null>(null)
  const [cari, setCari] = useState("")
  const [viewMode, setViewMode] = useState<"ringkasan" | "harian" | "kalender">("ringkasan")
  const [nipKalender, setNipKalender] = useState("")
  const [hariDipilih, setHariDipilih] = useState<HariKalender | null>(null)
  const [approveOpen, setApproveOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [catatan, setCatatan] = useState("")
  const [alasan, setAlasan] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const loadDetail = async () => {
    if (!id) return
    try {
      setLoading(true)
      const res = await pjUnitService.getApprovalPresensiDetail(id)
      setReport(res.data)
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Gagal memuat detail rekap absensi")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDetail()
  }, [id])

  const filteredDetail = useMemo(() => {
    const list = report?.detail_presensi || []
    const q = cari.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (row) =>
        row.nama.toLowerCase().includes(q) ||
        row.nip.toLowerCase().includes(q)
    )
  }, [report, cari])

  const dailyHeaders = useMemo(() => {
    const keys: string[] = []
    for (const row of report?.detail_presensi || []) {
      if (row.daily_cells && typeof row.daily_cells === "object") {
        for (const k of Object.keys(row.daily_cells)) {
          if (!keys.includes(k)) keys.push(k)
        }
      }
    }
    return keys
  }, [report])

  /** Periode P1 (YYYY-MM) = bulan absensi yang direkap. */
  const bulanAbsensi = useMemo(() => (/^\d{4}-\d{2}$/.test(String(report?.periode || "")) ? String(report?.periode) : ""), [report?.periode])

  const barisKalender = filteredDetail.find((r) => r.nip === nipKalender) ?? filteredDetail[0]

  /** Rekap harian (H, DL, TL, C, I, S, A, Libur) untuk Dosen maupun Tendik; berkas tanpa sel harian memakai ringkasan. */
  const rekapBaris = (row: DetailBaris): RekapHarian => {
    const isTendik = String(row.jenis || "Dosen").toLowerCase() !== "dosen"
    if (row.daily_cells && Object.keys(row.daily_cells).length > 0 && bulanAbsensi) {
      return hitungRekapHarian(row.daily_cells, bulanAbsensi, isTendik)
    }
    return {
      H: Math.max(0, row.hadir - row.dinas_luar - row.terlambat),
      DL: row.dinas_luar,
      TL: row.terlambat,
      C: row.cuti,
      I: row.izin,
      S: row.sakit,
      A: row.alfa,
      Libur: Number.NaN,
    }
  }

  const handleApprove = async () => {
    if (!report) return
    try {
      setSubmitting(true)
      await pjUnitService.approvePresensi(report.id, { catatan })
      toast.success("Rekap absensi berhasil disetujui")
      setApproveOpen(false)
      await loadDetail()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Gagal menyetujui rekap absensi")
    } finally {
      setSubmitting(false)
    }
  }

  const handleReject = async () => {
    if (!report) return
    if (!alasan.trim()) {
      toast.error("Alasan penolakan wajib diisi")
      return
    }
    try {
      setSubmitting(true)
      await pjUnitService.rejectPresensi(report.id, { alasan })
      toast.success("Rekap absensi ditolak")
      setRejectOpen(false)
      await loadDetail()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Gagal menolak rekap absensi")
    } finally {
      setSubmitting(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string; className: string; icon: any }> = {
      menunggu_approval: {
        label: "Menunggu Persetujuan PJ Unit",
        className: "border-amber-300 dark:border-amber-700/70 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200",
        icon: Clock,
      },
      disetujui: {
        label: "Disetujui PJ Unit",
        className: "border-emerald-300 dark:border-emerald-700/70 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200",
        icon: CheckCircle2,
      },
      ditolak: {
        label: "Ditolak PJ Unit",
        className: "border-red-300 dark:border-red-700/70 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200",
        icon: XCircle,
      },
      draft: {
        label: "Draft",
        className: "border-slate-300 dark:border-border bg-slate-100 dark:bg-muted text-slate-800 dark:text-slate-100",
        icon: AlertTriangle,
      },
    }
    const cfg = map[status] || map.draft
    const Icon = cfg.icon
    return (
      <Badge variant="outline" className={`gap-1 ${cfg.className}`}>
        <Icon className="size-3.5" />
        {cfg.label}
      </Badge>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-8 animate-spin text-primary" />
        <span className="ml-3 text-sm text-muted-foreground">Memuat detail berkas presensi...</span>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="space-y-4 p-6">
        <Link to="/pj-unit/approval-presensi" className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline">
          <ArrowLeft className="size-3.5" /> Kembali ke Approval Rekap Absensi
        </Link>
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            Data rekap absensi tidak ditemukan atau Anda tidak memiliki akses ke berkas ini.
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-10">
      <Link to="/pj-unit/approval-presensi" className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline">
        <ArrowLeft className="size-3.5" /> Kembali ke Daftar Approval Absensi
      </Link>

      {/* Header Berkas + Tombol Aksi Langsung */}
      <Card className="border-primary/20 shadow-xs">
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight">
                  Detail Rekap Absensi — {report.masa_file || report.periode}
                </h1>
                {getStatusBadge(report.status_approval)}
              </div>
              <p className="text-xs text-muted-foreground">
                {report.unit?.nama} • Kode Periode: <span className="font-mono font-medium">{report.periode}</span>
                {(report.status_approval === "disetujui" || report.status_approval === "ditolak") && report.approved_by && (
                  <> • {report.status_approval === "disetujui" ? "Disetujui" : "Ditolak"} {olehPelaku(report.approved_by.nama, report.approved_at)}</>
                )}
                {report.status_approval === "menunggu_approval" && (
                  <> • Diajukan Kepegawaian {olehPelaku(report.uploader?.nama, report.diajukan_at || report.dimpor_at)}</>
                )}
              </p>
            </div>

            {report.can_be_approved && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="destructive"
                  onClick={() => {
                    setAlasan("")
                    setRejectOpen(true)
                  }}
                >
                  <XCircle className="mr-1.5 size-4" />
                  Tolak Berkas
                </Button>
                <Button
                  onClick={() => {
                    setCatatan("")
                    setApproveOpen(true)
                  }}
                >
                  <CheckCircle2 className="mr-1.5 size-4" />
                  Setujui Rekap Absensi
                </Button>
              </div>
            )}
          </div>

          {/* Metadata Berkas */}
          <div className="grid gap-4 border-t pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-2.5">
              <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="text-xs">
                <p className="text-muted-foreground">Berkas Rekap Absensi</p>
                <p className="font-semibold break-all">{report.nama_file || `presensi_${report.periode}.csv`}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="text-xs">
                <p className="text-muted-foreground">Diajukan Oleh</p>
                <p className="font-semibold">{report.uploader?.nama || "-"}</p>
                <p className="font-mono text-[10px] text-muted-foreground">{report.uploader?.nip}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="text-xs">
                <p className="text-muted-foreground">Waktu Ajukan</p>
                <p className="font-semibold">
                  {(report.diajukan_at || report.dimpor_at)
                    ? new Date(report.diajukan_at || report.dimpor_at).toLocaleString("id-ID")
                    : "-"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="text-xs">
                <p className="text-muted-foreground">Kelengkapan Baris</p>
                <p className="font-semibold">
                  <span className="text-emerald-600 dark:text-emerald-400">{report.jumlah_valid} Valid</span> •{" "}
                  <span className="text-rose-600 dark:text-rose-400">{report.jumlah_gagal} Gagal</span>
                </p>
              </div>
            </div>
          </div>

          {report.catatan_approval && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/40 p-3 text-xs text-emerald-900 dark:text-emerald-200">
              <span className="font-semibold">Catatan Persetujuan: </span>
              {report.catatan_approval}
            </div>
          )}

          {report.alasan_penolakan && (
            <div className="rounded-lg border border-red-200 dark:border-red-800/60 bg-red-50/70 dark:bg-red-950/40 p-3 text-xs text-red-900 dark:text-red-200">
              <span className="font-semibold">Alasan Penolakan: </span>
              {report.alasan_penolakan}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabel Detail Kehadiran Pegawai */}
      <Card>
        <CardContent className="p-0">
          <div className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold">Rincian Kehadiran Pegawai ({filteredDetail.length} orang)</h2>
              <p className="text-xs text-muted-foreground">
                Rekapitulasi kehadiran per pegawai yang akan digunakan Bendahara untuk perhitungan P1.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {dailyHeaders.length > 0 && (
                <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode("ringkasan")}
                    className={`rounded-md px-3 py-1 font-medium transition-colors ${
                      viewMode === "ringkasan" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Rekap Harian
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("harian")}
                    className={`rounded-md px-3 py-1 font-medium transition-colors ${
                      viewMode === "harian" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Rincian Harian (Sebulan)
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("kalender")}
                    className={`rounded-md px-3 py-1 font-medium transition-colors ${
                      viewMode === "kalender" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Kalender per Pegawai
                  </button>
                </div>
              )}
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                <Input
                  value={cari}
                  onChange={(e) => setCari(e.target.value)}
                  placeholder="Cari NIP atau nama pegawai..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            {viewMode === "kalender" && dailyHeaders.length > 0 ? (
              filteredDetail.length === 0 ? (
                <p className="py-10 text-center text-xs text-muted-foreground">Tidak ada baris presensi yang cocok.</p>
              ) : (
                <div className="grid gap-4 p-5 lg:grid-cols-[17rem_1fr]">
                  <div className="max-h-[34rem] space-y-1 overflow-y-auto rounded-lg border p-1.5">
                    {filteredDetail.map((row) => (
                      <button
                        key={row.nip}
                        type="button"
                        onClick={() => {
                          setNipKalender(row.nip)
                          setHariDipilih(null)
                        }}
                        className={`w-full rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                          barisKalender?.nip === row.nip ? "bg-primary/10 text-primary" : "hover:bg-muted"
                        }`}
                      >
                        <p className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold">{row.nama}</span>
                          <span className="flex shrink-0 gap-0.5">
                            {jenisPenandaBulan(row.penanda_harian).map((p) => (
                              <span key={p.jenis} title={p.label} className={`size-2 rounded-full ${GAYA_PENANDA[p.jenis].titik}`} />
                            ))}
                          </span>
                        </p>
                        <p className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                          <span>{row.nip}</span>
                          <span>{row.jenis || "Dosen"}</span>
                        </p>
                      </button>
                    ))}
                  </div>

                  {barisKalender && (
                    <div className="space-y-4 rounded-lg border p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">{barisKalender.nama}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {barisKalender.nip} · Absensi {bulanAbsensi ? labelBulanAbsensi(bulanAbsensi) : report.periode}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {[
                            ["Hadir", barisKalender.hadir],
                            ["Dinas luar", barisKalender.dinas_luar],
                            ["Sakit", barisKalender.sakit],
                            ["Izin", barisKalender.izin],
                            ["Cuti", barisKalender.cuti],
                            ["Alpa", barisKalender.alfa],
                          ].map(([label, nilai]) => (
                            <span key={String(label)} className="rounded-md border bg-muted/30 px-2 py-0.5">
                              {label}: <strong>{nilai ?? 0}</strong>
                            </span>
                          ))}
                        </div>
                      </div>

                      {barisKalender.dikoreksi && barisKalender.alasan_koreksi && (
                        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                          Dikoreksi Kepegawaian: {barisKalender.alasan_koreksi}
                        </p>
                      )}

                      {barisKalender.daily_cells && Object.keys(barisKalender.daily_cells).length > 0 && bulanAbsensi ? (
                        <KalenderAbsensi
                          bulanAbsensi={bulanAbsensi}
                          cells={barisKalender.daily_cells}
                          tampilkanJam={false}
                          tanggalDipilih={hariDipilih?.tanggal}
                          onPilih={setHariDipilih}
                          penanda={(t) => penandaDariServer(barisKalender.penanda_harian?.[t])}
                        />
                      ) : (
                        <p className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
                          Rincian harian pegawai ini belum tersedia.
                        </p>
                      )}

                      {hariDipilih && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-muted/20 px-3 py-2.5 text-xs">
                          <span className="font-semibold">{labelTanggalPanjang(hariDipilih.tanggal)}</span>
                          <span className="flex items-center gap-1.5">
                            <span className={`rounded px-1.5 py-px text-[10px] font-bold ${gayaStatus(hariDipilih.kode).chip}`}>
                              {hariDipilih.kode || "—"}
                            </span>
                            {labelStatusHarian(hariDipilih.kode)}
                          </span>
                          {penandaDariServer(barisKalender.penanda_harian?.[hariDipilih.tanggal]).map((p) => (
                            <span key={p.jenis} className="flex items-center gap-1.5 text-muted-foreground">
                              <span className={`size-2 rounded-full ${GAYA_PENANDA[p.jenis].titik}`} /> {p.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            ) : viewMode === "harian" && dailyHeaders.length > 0 ? (
              <table className="w-full min-w-max text-xs">
                <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                  <tr>
                    <th className="sticky left-0 z-10 bg-muted/95 px-3 py-3 text-center font-semibold">No</th>
                    <th className="sticky left-10 z-10 bg-muted/95 px-4 py-3 font-semibold">NIP / Nama Pegawai</th>
                    <th className="px-3 py-3 font-semibold">Jenis</th>
                    {dailyHeaders.map((tgl) => (
                      <th key={tgl} className="px-2.5 py-3 text-center font-semibold whitespace-nowrap">
                        {tgl.replace(/\b([a-z])/g, (m) => m.toUpperCase())}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredDetail.length === 0 ? (
                    <tr>
                      <td colSpan={dailyHeaders.length + 3} className="py-10 text-center text-muted-foreground">
                        Tidak ada baris presensi yang cocok.
                      </td>
                    </tr>
                  ) : (
                    filteredDetail.map((row, idx) => (
                      <tr key={row.nip} className="hover:bg-muted/30">
                        <td className="sticky left-0 z-10 bg-card px-3 py-2.5 text-center font-mono text-[11px] text-muted-foreground">
                          {idx + 1}
                        </td>
                        <td className="sticky left-10 z-10 bg-card px-4 py-2.5 border-r">
                          <p className="font-semibold text-foreground whitespace-nowrap">{row.nama}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">{row.nip}</p>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{row.jenis || "Dosen"}</td>
                        {dailyHeaders.map((tgl) => {
                          const asli = String(row.daily_cells?.[tgl] ?? "").trim()
                          const val = simbolSel(asli, String(row.jenis || "Dosen").toLowerCase() !== "dosen")
                          const isOff = val === "Libur" || val === "-"
                          const isAbsent = val === "A"
                          const isLeave = ["C", "I", "S"].includes(val)
                          const isDl = val === "DL"
                          const isTl = val === "TL"
                          return (
                            <td
                              key={`${row.nip}-${tgl}`}
                              className={`px-2 py-2 text-center font-mono text-[10px] whitespace-pre-line ${
                                isOff
                                  ? "text-muted-foreground bg-muted/20"
                                  : isAbsent
                                  ? "text-rose-700 dark:text-rose-300 bg-rose-50/60 dark:bg-rose-950/40 font-semibold"
                                  : isLeave
                                  ? "text-amber-800 dark:text-amber-200 bg-amber-50/50 dark:bg-amber-950/40 font-semibold"
                                  : isDl
                                  ? "text-emerald-800 dark:text-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/40 font-semibold"
                                  : isTl
                                  ? "text-orange-700 dark:text-orange-300 font-semibold"
                                  : "text-foreground"
                              }`}
                              title={labelStatusHarian(val === "Libur" ? "OFF" : val === "-" ? "" : val)}
                            >
                              {val}
                            </td>
                          )
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
            <table className="w-full min-w-[52rem] text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-3 py-3 text-center font-semibold">No</th>
                  <th className="px-4 py-3 font-semibold">NIP / Nama Pegawai</th>
                  <th className="px-3 py-3 font-semibold">Jenis</th>
                  {KOLOM_REKAP_HARIAN.map((k) => (
                    <th key={k} className="px-3 py-3 text-center font-semibold" title={JUDUL_KOLOM_REKAP[k]}>
                      {k}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-center font-semibold" title="Jam lembur: hari kerja setelah 16:00 maks. 4 jam/hari; hari libur maks. 8 jam/hari">
                    Lembur
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredDetail.length === 0 ? (
                  <tr>
                    <td colSpan={KOLOM_REKAP_HARIAN.length + 4} className="py-10 text-center text-muted-foreground">
                      Tidak ada baris presensi yang cocok.
                    </td>
                  </tr>
                ) : (
                  filteredDetail.map((row, idx) => {
                    const rekap = rekapBaris(row)
                    return (
                      <tr key={row.nip} className="hover:bg-muted/30">
                        <td className="px-3 py-3 text-center font-mono text-[11px] text-muted-foreground">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{row.nama}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">{row.nip}</p>
                          {row.dikoreksi && row.alasan_koreksi && (
                            <p className="mt-1 inline-block rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              <span className="font-medium text-foreground">Koreksi Kepegawaian:</span> {row.alasan_koreksi}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">{row.jenis || "Dosen"}</td>
                        {KOLOM_REKAP_HARIAN.map((k) => (
                          <td key={k} className={`px-3 py-3 text-center tabular-nums ${WARNA_KOLOM_REKAP[k] ?? ""}`}>
                            {Number.isNaN(rekap[k]) ? "-" : rekap[k]}
                          </td>
                        ))}
                        <td className="px-3 py-3 text-center tabular-nums" title={`Hari normal ${row.lembur_normal ?? "00:00"} · Hari libur ${row.lembur_libur ?? "00:00"}`}>
                          {row.lembur_total && row.lembur_total !== "00:00" ? row.lembur_total : "-"}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Dialog Setuju */}
      <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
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
          <div className="rounded-lg border bg-muted/40 p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Periode</span>
              <span className="font-semibold">{report.masa_file || report.periode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Unit Kerja</span>
              <span className="font-semibold">{report.unit?.nama}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Data Pegawai Valid</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">{report.jumlah_valid} Pegawai</span>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="catatan-detail">Catatan Persetujuan (Opsional)</Label>
            <Textarea
              id="catatan-detail"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tambahkan catatan jika diperlukan..."
              rows={3}
            />
          </div>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setApproveOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button onClick={handleApprove} disabled={submitting} className="bg-emerald-700 hover:bg-emerald-800 text-white">
              {submitting ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 size-4" />}
              {submitting ? "Menyimpan..." : "Ya, Setujui Rekap"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Tolak */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <div className="mb-1 flex size-12 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300">
              <XCircle className="size-6" />
            </div>
            <DialogTitle>Tolak Rekap Absensi</DialogTitle>
            <DialogDescription>
              Tuliskan alasan penolakan agar Bidang Kepegawaian dapat memperbaiki dan mengunggah ulang berkas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="alasan-detail">Alasan Penolakan *</Label>
            <Textarea
              id="alasan-detail"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Contoh: Terdapat data ketidakhadiran yang belum sesuai surat izin..."
              rows={3}
            />
          </div>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setRejectOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleReject} disabled={submitting || !alasan.trim()}>
              {submitting ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <XCircle className="mr-1.5 size-4" />}
              {submitting ? "Menyimpan..." : "Tolak Berkas"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
