import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Printer,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { Button, Card, CardContent, EmptyHint, PageHeader, StatusBadge } from "./components"
import { ApprovalStamp } from "@/components/shared/ApprovalStamp"
import { rupiah } from "@/lib/format"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { pjUnitService } from "@/services/pjUnitService"
import { bendaharaService } from "@/services/bendaharaService"

interface LembarVerifikasiPayload {
  kop: {
    kementerian: string
    universitas: string
    upt: string
    alamat: string
    kontak: string
    web_email: string
  }
  judul: string
  pejabat: {
    nama: string
    nip: string
    jabatan: string
  }
  pengajuan: {
    id: number | string
    nomor_pengajuan: string
    unit: string
    periode: string
    periode_kode?: string
    status?: string
    jumlah_penerima: number
    jumlah_kotor: number
    kelompok: string
  }
  ringkasan?: {
    total_gross: number
    total_potongan: number
    total_bruto: number
    bendahara: string
    verifikator: string
    tanggal_diajukan: string
    tanggal_disahkan: string
  }
  titimangsa: {
    tempat: string
    tanggal: string
  }
}

export default function LembarVerifikasiPage() {
  const { akun } = useAuth()
  const isPjUnit = akun?.peran === "penanggung_jawab"
  const isBendahara = akun?.peran === "bendahara"
  const { id } = useParams<{ id: string }>()
  const decodedId = decodeURIComponent(id ?? "")
  const backUrl = isPjUnit
    ? "/pj-unit/status"
    : isBendahara
    ? "/bendahara/status"
    : `/upt-remunerasi/hitung/${encodeURIComponent(decodedId)}`

  const [data, setData] = useState<LembarVerifikasiPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    const loadData = async () => {
      if (!decodedId) return
      setLoading(true)
      try {
        const res = isPjUnit
          ? await pjUnitService.getLembarVerifikasi(decodedId)
          : isBendahara
          ? await bendaharaService.getLembarVerifikasi(decodedId)
          : await uptRemunerasiService.getLembarVerifikasi(decodedId)
        setData(res?.data ?? res)
      } catch {
        toast.error("Gagal memuat data Lembar Verifikasi Resmi UPT.")
        setData(null)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [decodedId])

  const handleExportPdf = async () => {
    if (!decodedId || !data) return
    setExporting(true)
    try {
      const blob = isPjUnit
        ? await pjUnitService.exportLembarVerifikasiPdf(decodedId)
        : isBendahara
        ? await bendaharaService.exportLembarVerifikasiPdf(decodedId)
        : await uptRemunerasiService.exportLembarVerifikasiPdf(decodedId)
      const url = window.URL.createObjectURL(new Blob([blob], { type: "application/pdf" }))
      const link = document.createElement("a")
      const safeNomor = (data.pengajuan.nomor_pengajuan || decodedId).replace(/[^A-Za-z0-9\-_]/g, "_")
      link.href = url
      link.setAttribute("download", `Lembar-Verifikasi-${safeNomor}.pdf`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success("PDF Lembar Verifikasi berhasil diunduh (Real PDF siap dikonversi ke Word).")
    } catch {
      toast.error("Gagal mengekspor PDF dari server.")
    } finally {
      setExporting(false)
    }
  }

  const handlePrint = () => {
    window.print()
  }

  const formatNominal = (val: number) =>
    new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(val)

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link to={backUrl}>
            <ArrowLeft className="size-4" /> Kembali
          </Link>
        </Button>
        <EmptyHint text="Data Lembar Verifikasi tidak ditemukan." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #lembar-verifikasi-surat,
          #lembar-verifikasi-surat * {
            visibility: visible !important;
          }
          #lembar-verifikasi-surat {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 16mm 18mm !important;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      <div className="print:hidden">
        <PageHeader
          title="Lembar Verifikasi Resmi UPT"
          subtitle={`Pratinjau dokumen resmi pengesahan amprah P1 — ${data.pengajuan.unit} (${data.pengajuan.periode})`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link to={backUrl}>
                  <ArrowLeft className="size-4" /> Kembali
                </Link>
              </Button>
              <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5">
                <Printer className="size-4" /> Cetak
              </Button>
              <Button size="sm" onClick={handleExportPdf} disabled={exporting} className="gap-1.5">
                {exporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                {exporting ? "Mengekspor PDF..." : "Export PDF (Real PDF)"}
              </Button>
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px] items-start">
        <div className="rounded-xl border bg-slate-100/80 dark:bg-muted p-4 sm:p-6 overflow-x-auto print:border-0 print:bg-white print:p-0">
          <div
            id="lembar-verifikasi-surat"
            className="tema-kertas mx-auto w-full max-w-[210mm] min-h-[270mm] bg-white dark:bg-card p-10 sm:p-14 text-black font-serif shadow-md border border-slate-200 dark:border-border leading-relaxed"
          >
            <div className="flex items-start gap-4 border-b-2 border-black pb-3">
              <img
                src="/LOGO UNAND.svg"
                alt="Logo Universitas Andalas"
                className="w-20 h-20 object-contain shrink-0"
              />
              <div className="text-center flex-1">
                <h2 className="text-xs sm:text-sm font-bold tracking-wide uppercase">
                  {data.kop.kementerian}
                </h2>
                <h1 className="text-sm sm:text-base font-extrabold tracking-wide uppercase">
                  {data.kop.universitas}
                </h1>
                <h3 className="text-sm sm:text-base font-bold tracking-wide uppercase">
                  {data.kop.upt}
                </h3>
                <p className="text-[10px] sm:text-[11px] font-sans mt-0.5">
                  Alamat : {data.kop.alamat}
                </p>
                <p className="text-[10px] sm:text-[11px] font-sans">
                  {data.kop.kontak}
                </p>
                <p className="text-[10px] sm:text-[11px] font-sans">
                  {data.kop.web_email}
                </p>
              </div>
            </div>
            <div className="h-0.5 bg-black mt-0.5 mb-7" />

            <div className="text-center mb-7">
              <h2 className="text-base sm:text-lg font-bold tracking-wider uppercase underline underline-offset-4">
                {data.judul || "LEMBAR VERIFIKASI"}
              </h2>
              {data.pengajuan.nomor_pengajuan && (
                <p className="text-xs font-sans text-gray-600 dark:text-slate-300 mt-1">
                  Nomor: {data.pengajuan.nomor_pengajuan}
                </p>
              )}
            </div>

            <div className="mb-6 space-y-1 text-xs sm:text-sm">
              <div className="grid grid-cols-[100px_16px_1fr]">
                <span>Nama</span>
                <span>:</span>
                <span className="font-semibold">{data.pejabat.nama}</span>
              </div>
              <div className="grid grid-cols-[100px_16px_1fr]">
                <span>NIP</span>
                <span>:</span>
                <span>{data.pejabat.nip}</span>
              </div>
              <div className="grid grid-cols-[100px_16px_1fr]">
                <span>Jabatan</span>
                <span>:</span>
                <span>{data.pejabat.jabatan}</span>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-justify mb-4">
              Telah memverifikasi kebenaran Amprah P1 Remunerasi {data.pengajuan.kelompok} Periode{" "}
              {data.pengajuan.periode}, Unit Kerja{" "}
              <span className="font-bold">{data.pengajuan.unit}</span> Universitas Andalas, dengan
              rincian sebagai berikut:
            </p>

            <div className="my-4 ml-6 space-y-2 text-xs sm:text-sm">
              <div className="grid grid-cols-[170px_16px_1fr]">
                <span className="font-medium">1. Jumlah Penerima</span>
                <span>:</span>
                <span className="font-bold">{data.pengajuan.jumlah_penerima} &nbsp;orang</span>
              </div>
              <div className="grid grid-cols-[170px_16px_1fr]">
                <span className="font-medium">2. Jumlah Kotor (Bruto)</span>
                <span>:</span>
                <span className="font-bold">Rp. &nbsp;{formatNominal(data.pengajuan.jumlah_kotor)}</span>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-justify mt-6 mb-14">
              Demikian verifikasi ini dilakukan, untuk dapat dipergunakan sebagaimana mestinya.
            </p>

            <div className="flex justify-end text-xs sm:text-sm">
              <div className="w-72 text-left">
                <p>
                  {data.titimangsa.tempat}, {data.titimangsa.tanggal}
                </p>
                <p className="mt-0.5">{data.pejabat.jabatan}</p>
                <ApprovalStamp
                  approved={Boolean(
                    (data as any).approval
                      ? (data as any).approval.sudah_disetujui || (data as any).approval.sudah_diverifikasi
                      : ["disahkan", "amprah_tersedia", "disetujui", "selesai", "diverifikasi", "terverifikasi"].includes(
                          String(data.pengajuan.status || "").toLowerCase()
                        )
                  )}
                  compact
                  label={(data as any).approval?.label || "DISETUJUI & DISAHKAN"}
                  actor={`${data.pejabat.nama}${data.pejabat.nip && data.pejabat.nip !== "-" ? ` (${data.pejabat.nip})` : ""}`}
                  timestamp={
                    (data as any).approval?.pengesah_at
                      ? `Disahkan: ${(data as any).approval.pengesah_at} WIB`
                      : data.titimangsa.tanggal
                  }
                />
                <p className="font-bold underline underline-offset-2">{data.pejabat.nama}</p>
                <p>NIP. {data.pejabat.nip}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 print:hidden">
          <Card className="rounded-xl border shadow-none">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-primary" />
                  <h3 className="text-sm font-bold text-foreground">Informasi Pengajuan</h3>
                </div>
                {data.pengajuan.status && <StatusBadge status={data.pengajuan.status} />}
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <Building2 className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-muted-foreground">Unit Kerja</p>
                    <p className="font-semibold text-foreground">{data.pengajuan.unit}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Calendar className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-muted-foreground">Periode Pembayaran</p>
                    <p className="font-semibold text-foreground">{data.pengajuan.periode}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Users className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-muted-foreground">Jumlah Penerima</p>
                    <p className="font-semibold text-foreground">
                      {data.pengajuan.jumlah_penerima} orang ({data.pengajuan.kelompok})
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {data.ringkasan && (
            <Card className="rounded-xl border shadow-none">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center gap-2 border-b pb-3">
                  <Wallet className="size-4 text-primary" />
                  <h3 className="text-sm font-bold text-foreground">Ringkasan Nominal</h3>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total P1 Gross</span>
                    <span className="font-medium tabular-nums">{rupiah(data.ringkasan.total_gross)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Potongan</span>
                    <span className="font-medium tabular-nums text-rose-700 dark:text-rose-300">
                      -{rupiah(data.ringkasan.total_potongan)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t pt-2">
                    <span className="font-bold text-foreground">Total P1 Bruto</span>
                    <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {rupiah(data.ringkasan.total_bruto)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {data.ringkasan && (
            <Card className="rounded-xl border shadow-none">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center gap-2 border-b pb-3">
                  <UserCheck className="size-4 text-primary" />
                  <h3 className="text-sm font-bold text-foreground">Pejabat &amp; Jejak Pengesahan</h3>
                </div>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <p className="text-muted-foreground">Bendahara Pengaju</p>
                    <p className="font-semibold text-foreground">{data.ringkasan.bendahara}</p>
                    <p className="text-[11px] text-muted-foreground">{data.ringkasan.tanggal_diajukan}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Pejabat Penandatangan UPT</p>
                    <p className="font-semibold text-foreground">{data.pejabat.nama}</p>
                    <p className="text-[11px] text-muted-foreground">NIP. {data.pejabat.nip}</p>
                  </div>
                  {data.ringkasan.tanggal_disahkan !== "-" && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60">
                      <CheckCircle2 className="size-4 shrink-0" />
                      <span>Disahkan pada {data.ringkasan.tanggal_disahkan}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
