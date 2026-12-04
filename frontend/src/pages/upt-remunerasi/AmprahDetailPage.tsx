import { useState, useMemo, useEffect } from "react"
import { useNavigate, useParams } from "react-router-dom"
import {
  ArrowLeft,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  RefreshCw,
  Loader2,
  FileText,
} from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  WarningBanner,
  Button,
  PrintPreview,
} from "./components"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { Badge } from "@/components/ui/badge"

const rupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n)

type PegawaiAmprah = {
  no: number
  nama: string
  nip: string
  golongan: string
  npwp: string
  jabatan: string
  unitKerja: string
  grade: number
  nilaiGrade: number
  remunerasiP1: number
  penguranganKehadiran: number
  jumlahBruto: number
  pajak: number
  pajakTer: number
  tabPajak: number
  jumlahNetto: number
}

type AmprahDetail = {
  id: string
  pengajuan_id?: string | number
  nomor: string
  periode: string
  unit_id: number
  unit_nama: string
  kelompok: string
  status: string
  tanggal_terbit: string
  pegawai: PegawaiAmprah[]
  total_bruto: number
  total_pajak: number
  total_netto: number
  penanggung_jawab: {
    nama: string
    nip: string
    jabatan: string
  }
  kepala_upt: {
    nama: string
    nip: string
    jabatan: string
  }
}

function terbilang(n: number): string {
  const satuan = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"]
  if (n < 12) return satuan[n]
  if (n < 20) return `${terbilang(n - 10)} Belas`
  if (n < 100) return `${terbilang(Math.floor(n / 10))} Puluh ${terbilang(n % 10)}`.trim()
  if (n < 200) return `Seratus ${terbilang(n - 100)}`.trim()
  if (n < 1000) return `${terbilang(Math.floor(n / 100))} Ratus ${terbilang(n % 100)}`.trim()
  if (n < 2000) return `Seribu ${terbilang(n - 1000)}`.trim()
  if (n < 1_000_000) return `${terbilang(Math.floor(n / 1000))} Ribu ${terbilang(n % 1000)}`.trim()
  if (n < 1_000_000_000) return `${terbilang(Math.floor(n / 1_000_000))} Juta ${terbilang(n % 1_000_000)}`.trim()
  if (n < 1_000_000_000_000) return `${terbilang(Math.floor(n / 1_000_000_000))} Miliar ${terbilang(n % 1_000_000_000)}`.trim()
  return String(n)
}

export default function AmprahDetailPage() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()

  const [loading, setLoading] = useState(true)
  const [amprah, setAmprah] = useState<AmprahDetail | null>(null)
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (id) {
      loadAmprahDetail()
    }
  }, [id])

  const loadAmprahDetail = async () => {
    if (!id) return

    try {
      setLoading(true)
      const res = await uptRemunerasiService.getAmprahDetail(id)
      const raw = res.data || res.amprah
      const pegawaiRaw = raw?.pegawai || res.daftar_pegawai || []

      if (!raw) {
        throw new Error("Data amprah kosong")
      }

      // Map API response to component format
      const detail: AmprahDetail = {
        id: String(raw.id),
        pengajuan_id: raw.pengajuan_id ?? raw.id,
        nomor: raw.nomor_amprah || raw.nomor || `AMP-${raw.id}`,
        periode: raw.periode,
        unit_id: raw.unit_id || 0,
        unit_nama: raw.unit_nama || "Universitas Andalas",
        kelompok: raw.kelompok || "Semua Pegawai",
        status: raw.status || "terbit",
        tanggal_terbit: raw.tanggal_terbit || raw.created_at || "-",
        pegawai: pegawaiRaw.map((p: any, idx: number) => ({
          no: idx + 1,
          nama: p.nama,
          nip: p.NIP || p.nip,
          golongan: p.pangkat_golongan || p.golongan || p.pangkat || "-",
          npwp: p.npwp || "-",
          jabatan: p.nama_jabatan || p.jabatan || "-",
          unitKerja: p.unit || raw.unit_nama || "-",
          grade: Number(p.grade || 0),
          nilaiGrade: Number(p.nilai_grade || 0),
          remunerasiP1: Number(p.p1_gross || p.remunerasi_p1 || 0),
          penguranganKehadiran: Number(p.total_potongan || p.pengurangan_kehadiran || 0),
          jumlahBruto: Number(p.p1_setelah_potongan || p.jumlah_bruto || p.bruto || 0),
          pajak: Number(p.pajak || 0),
          pajakTer: Number(p.pajak_ter || p.pajak || 0),
          tabPajak: Number(p.tab_pajak || 0),
          jumlahNetto: Number(p.p1_netto || p.jumlah_netto || p.netto || 0),
        })),
        total_bruto: Number(raw.total_bruto || 0),
        total_pajak: Number(raw.total_pajak || 0),
        total_netto: Number(raw.total_netto || 0),
        penanggung_jawab: raw.penanggung_jawab || {
          nama: "Bendahara Unit",
          nip: "-",
          jabatan: "Bendahara Pengeluaran Pembantu",
        },
        kepala_upt: raw.kepala_upt || {
          nama: "Ketua UPT Remunerasi",
          nip: "-",
          jabatan: "Ketua UPT Remunerasi Universitas Andalas",
        },
      }

      setAmprah(detail)
    } catch (error) {
      console.error("Error loading amprah detail:", error)
      toast.error("Gagal memuat detail amprah")
    } finally {
      setLoading(false)
    }
  }

  const rows = useMemo(() => amprah?.pegawai || [], [amprah])

  const totals = useMemo(() => {
    if (!amprah) {
      return {
        remunerasiP1: 0,
        penguranganKehadiran: 0,
        jumlahBruto: 0,
        pajak: 0,
        pajakTer: 0,
        tabPajak: 0,
        jumlahNetto: 0,
      }
    }

    return rows.reduce(
      (acc, r) => ({
        remunerasiP1: acc.remunerasiP1 + r.remunerasiP1,
        penguranganKehadiran: acc.penguranganKehadiran + r.penguranganKehadiran,
        jumlahBruto: acc.jumlahBruto + r.jumlahBruto,
        pajak: acc.pajak + r.pajak,
        pajakTer: acc.pajakTer + r.pajakTer,
        tabPajak: acc.tabPajak + r.tabPajak,
        jumlahNetto: acc.jumlahNetto + r.jumlahNetto,
      }),
      {
        remunerasiP1: 0,
        penguranganKehadiran: 0,
        jumlahBruto: 0,
        pajak: 0,
        pajakTer: 0,
        tabPajak: 0,
        jumlahNetto: 0,
      }
    )
  }, [rows, amprah])

  const sumNettoPegawai = rows.reduce((s, r) => s + r.jumlahNetto, 0)
  const isTotalMatch = Math.abs(totals.jumlahNetto - sumNettoPegawai) < 1 // Allow small rounding difference

  const handleDownload = async (format: "PDF" | "Excel") => {
    if (!amprah) return

    setFileError(null)
    try {
      setSubmitting(true)
      const blob = await uptRemunerasiService.downloadAmprahFile(amprah.id, format)
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement("a")
      const safeNomor = amprah.nomor.replace(/[^A-Za-z0-9\-_]/g, "_")
      link.href = url
      link.download = `Amprah-${safeNomor}.${format === "PDF" ? "pdf" : "xlsx"}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success(`Berkas Amprah ${amprah.nomor} (${format}) berhasil diunduh.`)
    } catch (error) {
      console.error("Error downloading amprah:", error)
      setFileError(`Gagal mengunduh berkas ${format}`)
      toast.error(`Gagal mengunduh berkas ${format}`)
    } finally {
      setSubmitting(false)
    }
  }

  const formatTanggal = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!amprah) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Data amprah tidak ditemukan</p>
        <Button onClick={() => navigate("/upt-remunerasi/amprah")} className="mt-4">
          Kembali ke Daftar Amprah
        </Button>
      </div>
    )
  }

  const nomorAmprah = amprah.nomor
  const tanggalTerbit = formatTanggal(amprah.tanggal_terbit)

  const documentContent = (
    <div className="space-y-5 rounded-xl border bg-white p-6 md:p-8 text-slate-900 shadow-xs print:border-0 print:rounded-none print:shadow-none print:p-0">
      {/* Kop Surat Resmi Universitas Andalas */}
      <div className="border-b-[3px] border-[#065f46] pb-3">
        <div className="flex items-center gap-4">
          <img
            src="/LOGO UNAND.svg"
            alt="Logo Universitas Andalas"
            className="size-16 shrink-0 object-contain"
          />
          <div className="flex-1 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
              KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI
            </p>
            <h2 className="text-lg font-extrabold tracking-wide text-[#065f46]">
              UNIVERSITAS ANDALAS
            </h2>
            <p className="text-xs font-bold uppercase text-slate-900">
              SISTEM REMUNERASI P1 (SIREMUN-P1) — UNIT PELAKSANA TEKNIS (UPT) REMUNERASI
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">
              Gedung Rektorat, Limau Manis Padang Kode Pos 25163 • Telepon: 0751-71181, 71175, 71086
            </p>
            <p className="text-[10px] text-slate-500">
              Website: www.unand.ac.id • e-mail: sekretariatrektor@unand.ac.id
            </p>
          </div>
        </div>
      </div>

      <div className="text-center space-y-0.5">
        <h3 className="text-sm font-bold uppercase tracking-wide text-[#065f46]">
          DAFTAR AMPRAH PEMBAYARAN REMUNERASI P1
        </h3>
        <p className="text-xs text-slate-600">
          Periode {amprah.periode} • {amprah.kelompok}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-xs border rounded-lg bg-slate-50/70 px-4 py-2.5 print:border-0 print:bg-transparent print:px-0">
        <div className="space-y-1">
          <div className="flex gap-2">
            <span className="w-28 font-semibold text-slate-600">Unit Kerja</span>
            <span>:</span>
            <span className="font-medium text-slate-900">{amprah.unit_nama}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 font-semibold text-slate-600">Periode</span>
            <span>:</span>
            <span className="font-medium text-slate-900">{amprah.periode}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 font-semibold text-slate-600">Jenis Amprah</span>
            <span>:</span>
            <Badge className="bg-[#065f46] text-white text-[10px] h-5">{amprah.kelompok}</Badge>
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex gap-2">
            <span className="w-28 font-semibold text-slate-600">Nomor Amprah</span>
            <span>:</span>
            <span className="font-mono font-bold text-slate-900">{nomorAmprah}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 font-semibold text-slate-600">Tanggal Terbit</span>
            <span>:</span>
            <span className="text-slate-900">{tanggalTerbit}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 font-semibold text-slate-600">Jumlah Penerima</span>
            <span>:</span>
            <span className="font-medium text-slate-900">{rows.length} Pegawai</span>
          </div>
        </div>
      </div>

      <div
        className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-xs font-medium print:hidden ${isTotalMatch
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
      >
        {isTotalMatch ? (
          <>
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            <span>Validasi: Total amprah = jumlah Netto seluruh pegawai ({rupiah(totals.jumlahNetto)})</span>
          </>
        ) : (
          <>
            <AlertTriangle className="size-4 shrink-0 text-rose-600" />
            <span>Peringatan: Total amprah tidak sama dengan jumlah Netto seluruh pegawai!</span>
          </>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-300 -mx-2 sm:mx-0">
        <div className="min-w-[1400px]">
          <table className="w-full text-[11px] border-collapse">
            <thead className="bg-[#065f46] text-white font-semibold text-center">
              <tr className="border-b border-[#044e3b]">
                <th className="p-2 border-r border-[#044e3b] w-10">No</th>
                <th className="p-2 border-r border-[#044e3b] text-left min-w-[180px]">Nama / NIP</th>
                <th className="p-2 border-r border-[#044e3b] text-left min-w-[140px]">Golongan / NPWP</th>
                <th className="p-2 border-r border-[#044e3b] text-left min-w-[160px]">Jabatan / Unit Kerja</th>
                <th className="p-2 border-r border-[#044e3b] w-14">Grade</th>
                <th className="p-2 border-r border-[#044e3b] w-20">Nilai Grade</th>
                <th className="p-2 border-r border-[#044e3b] text-right min-w-[100px]">Remunerasi P1</th>
                <th className="p-2 border-r border-[#044e3b] text-right min-w-[100px]">Pengurangan Kehadiran</th>
                <th className="p-2 border-r border-[#044e3b] text-right min-w-[100px]">Jumlah Bruto</th>
                <th className="p-2 border-r border-[#044e3b] text-right min-w-[90px]">Pajak</th>
                <th className="p-2 border-r border-[#044e3b] text-right min-w-[90px]">Pajak TER</th>
                <th className="p-2 border-r border-[#044e3b] text-right w-20">Tab. Pajak</th>
                <th className="p-2 border-r border-[#044e3b] text-right min-w-[100px]">Jumlah Netto</th>
                <th className="p-2 w-24">Tanda Tangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((r) => (
                <tr key={r.no} className="hover:bg-slate-50">
                  <td className="p-2 border-r border-slate-200 text-center">{r.no}</td>
                  <td className="p-2 border-r border-slate-200">
                    <p className="font-semibold">{r.nama}</p>
                    <p className="font-mono text-[10px] text-slate-500">{r.nip}</p>
                  </td>
                  <td className="p-2 border-r border-slate-200">
                    <p>{r.golongan}</p>
                    <p className="font-mono text-[10px] text-slate-500">{r.npwp}</p>
                  </td>
                  <td className="p-2 border-r border-slate-200">
                    <p>{r.jabatan}</p>
                    <p className="text-[10px] text-slate-500">{r.unitKerja}</p>
                  </td>
                  <td className="p-2 border-r border-slate-200 text-center font-mono">G{r.grade}</td>
                  <td className="p-2 border-r border-slate-200 text-center font-mono">{r.nilaiGrade}</td>
                  <td className="p-2 border-r border-slate-200 text-right">{rupiah(r.remunerasiP1)}</td>
                  <td className="p-2 border-r border-slate-200 text-right text-rose-700">{rupiah(r.penguranganKehadiran)}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-medium">{rupiah(r.jumlahBruto)}</td>
                  <td className="p-2 border-r border-slate-200 text-right">{rupiah(r.pajak)}</td>
                  <td className="p-2 border-r border-slate-200 text-right">{rupiah(r.pajakTer)}</td>
                  <td className="p-2 border-r border-slate-200 text-right">{rupiah(r.tabPajak)}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-bold text-emerald-800">{rupiah(r.jumlahNetto)}</td>
                  <td className="p-2 text-center text-slate-400 italic">{r.no}. ............</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300">
              <tr>
                <td colSpan={6} className="p-2 border-r border-slate-300 text-right uppercase">
                  Total Pembayaran (Sampel {rows.length} Pegawai)
                </td>
                <td className="p-2 border-r border-slate-300 text-right">{rupiah(totals.remunerasiP1)}</td>
                <td className="p-2 border-r border-slate-300 text-right text-rose-700">{rupiah(totals.penguranganKehadiran)}</td>
                <td className="p-2 border-r border-slate-300 text-right">{rupiah(totals.jumlahBruto)}</td>
                <td className="p-2 border-r border-slate-300 text-right">{rupiah(totals.pajak)}</td>
                <td className="p-2 border-r border-slate-300 text-right">{rupiah(totals.pajakTer)}</td>
                <td className="p-2 border-r border-slate-300 text-right">{rupiah(totals.tabPajak)}</td>
                <td className="p-2 border-r border-slate-300 text-right text-emerald-800">{rupiah(totals.jumlahNetto)}</td>
                <td className="p-2" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <span className="font-semibold text-slate-600">Terbilang: </span>
        <span className="italic font-semibold text-slate-900">
          # {terbilang(totals.jumlahNetto)} Rupiah #
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-6 text-xs">
        <div className="space-y-12">
          <div>
            <p className="text-slate-600">Mengetahui / Menyetujui,</p>
            <p className="font-semibold">{amprah.penanggung_jawab.jabatan}</p>
          </div>
          <div>
            <p className="font-bold underline">{amprah.penanggung_jawab.nama}</p>
            <p className="font-mono text-slate-600">NIP. {amprah.penanggung_jawab.nip}</p>
          </div>
        </div>

        <div className="space-y-12 sm:text-left">
          <div>
            <p className="text-slate-600">Padang, {tanggalTerbit}</p>
            <p className="font-semibold">{amprah.kepala_upt.jabatan}</p>
          </div>
          <div>
            <p className="font-bold underline">{amprah.kepala_upt.nama}</p>
            <p className="font-mono text-slate-600">NIP. {amprah.kepala_upt.nip}</p>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="px-0 text-xs gap-1.5"
          onClick={() => navigate("/upt-remunerasi/amprah")}
        >
          <ArrowLeft className="size-4" /> Kembali ke Daftar Amprah
        </Button>
      </div>

      <PageHeader
        title={`Dokumen Amprah ${amprah.unit_nama}`}
        subtitle={`${nomorAmprah} • Periode ${amprah.periode}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() =>
                navigate(
                  `/upt-remunerasi/hitung/${encodeURIComponent(String(amprah.pengajuan_id || amprah.id))}/lembar-verifikasi`
                )
              }
            >
              <FileText className="size-4" /> Lembar Verifikasi
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => handleDownload("Excel")}
              disabled={submitting}
            >
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}
              Export Excel
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setIsPrintOpen(true)} disabled={submitting}>
              <Printer className="size-4" /> Cetak Amprah
            </Button>
            <Button size="sm" className="gap-1.5" onClick={() => handleDownload("PDF")} disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              Unduh PDF
            </Button>
          </div>
        }
      />

      <WarningBanner variant="info" title="Catatan Pencairan Dana (SAKU)">
        Unggah amprah ke <strong>SAKU</strong> dilakukan di luar SIREMUN. Sistem tidak mentransfer dana.
      </WarningBanner>

      {fileError && (
        <WarningBanner variant="error" title="Gagal Membuat Berkas">
          <div className="flex items-center justify-between gap-4">
            <span>{fileError}</span>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => handleDownload("PDF")}>
              <RefreshCw className="size-3.5" /> Coba Lagi
            </Button>
          </div>
        </WarningBanner>
      )}

      {documentContent}

      <PrintPreview
        open={isPrintOpen}
        onOpenChange={setIsPrintOpen}
        title={`Cetak Amprah — ${nomorAmprah}`}
      >
        {documentContent}
      </PrintPreview>
    </div>
  )
}
