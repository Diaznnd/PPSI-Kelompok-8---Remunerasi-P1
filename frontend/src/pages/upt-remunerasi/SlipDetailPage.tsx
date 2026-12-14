import { useState, useEffect } from "react"
import { useNavigate, useParams } from "react-router-dom"
import {
  ArrowLeft,
  Download,
  Eye,
  Users,
  CheckCircle2,
  Loader2,
} from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  StatusBadge,
  WarningBanner,
  Button,
  DataTable,
  RupiahText,
  type ColumnDef,
} from "./components"
import { rupiah } from "@/lib/format"
import { downloadSlipP1Pdf } from "@/components/pegawai/pegawaiPdf"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"

type SlipPegawaiStatus = "terbit" | "belum_terbit" | "gagal"

type SlipPegawaiRow = {
  id?: number
  nip: string
  nama: string
  pangkat?: string
  npwp?: string
  grade: number | null
  kodeGrade?: string
  jabatan?: string
  statusKepegawaian?: string
  pengaliStatus?: number
  persenP1?: number
  p1Gross: number
  p1SetelahPotongan?: number
  statusSlip: SlipPegawaiStatus
  nilaiJabatan: number
  remunerasiPerJabatan: number
  totalPersenPotongan?: number
  totalPotonganRp?: number
  rincianKehadiran?: any[]
  rincianHukdis?: string
  potonganHukdis?: number
}

export default function SlipDetailPage() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const decodedId = decodeURIComponent(id ?? "")
  
  const [loading, setLoading] = useState(true)
  const [pengajuan, setPengajuan] = useState<any>(null)
  const [rows, setRows] = useState<SlipPegawaiRow[]>([])
  const [selectedSlip, setSelectedSlip] = useState<SlipPegawaiRow | null>(null)
  const [isSlipModalOpen, setIsSlipModalOpen] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [kepalaUpt, setKepalaUpt] = useState<{ nama: string; nip: string; jabatan: string } | null>(null)
  const [kotaTandaTangan, setKotaTandaTangan] = useState<string>("Padang")

  useEffect(() => {
    if (decodedId) {
      fetchSlipDetail()
    }
  }, [decodedId])

  const fetchSlipDetail = async () => {
    try {
      setLoading(true)
      const res = await uptRemunerasiService.getPenerbitanSlipList("semua")
      if (res?.kepala_upt) setKepalaUpt(res.kepala_upt)
      if (res?.kota_tanda_tangan) setKotaTandaTangan(String(res.kota_tanda_tangan))
      const found = (res.data || []).find(
        (p: any) => String(p.id) === decodedId || String(p.pengajuan_id) === decodedId
      )
      
      if (found) {
        setPengajuan(found)
        
        const mappedRows: SlipPegawaiRow[] = (found.pegawai_list || []).map((p: any) => ({
          id: p.id,
          nip: p.NIP || p.nip,
          nama: p.nama,
          pangkat: p.pangkat || "-",
          npwp: p.npwp || "-",
          grade: p.grade ?? null,
          kodeGrade: p.kode_grade || (p.grade ? `Grade ${p.grade}` : "-"),
          jabatan: p.jabatan || "-",
          statusKepegawaian: p.status_kepegawaian || "PNS",
          pengaliStatus: p.pengali_status || 100,
          persenP1: p.persen_p1 || 40,
          p1Gross: p.p1_bruto || 0,
          p1SetelahPotongan: p.p1_setelah_potongan ?? p.p1_bruto ?? 0,
          statusSlip: p.slip_terbit ? "terbit" : p.slip_gagal ? "gagal" : "belum_terbit",
          nilaiJabatan: p.nilai_jabatan || 0,
          remunerasiPerJabatan: p.remun_per_jabatan || p.nilai_jabatan || 0,
          totalPersenPotongan: p.total_persen_potongan || 0,
          totalPotonganRp: p.total_potongan_rp || 0,
          rincianKehadiran: Array.isArray(p.rincian_kehadiran) ? p.rincian_kehadiran : [],
          rincianHukdis: p.rincian_hukdis || "Tidak ada hukuman disiplin",
          potonganHukdis: p.potongan_hukdis || 0,
        }))
        
        setRows(mappedRows)
      } else {
        setPengajuan(null)
        setRows([])
      }
    } catch (error) {
      console.error("Error fetching slip detail:", error)
      toast.error("Gagal memuat detail slip dari database.")
      setPengajuan(null)
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  const gagalCount = rows.filter((r) => r.statusSlip === "gagal").length
  const terbitCount = rows.filter((r) => r.statusSlip === "terbit").length

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!pengajuan) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <p className="text-muted-foreground">Pengajuan tidak ditemukan</p>
      </div>
    )
  }

  const columns: ColumnDef<SlipPegawaiRow>[] = [
    {
      header: "Nama / NIP",
      cell: (r) => (
        <div>
          <p className="font-semibold text-xs text-foreground">{r.nama}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{r.nip}</p>
        </div>
      ),
    },
    {
      header: "Grade",
      cell: (r) => <Badge variant="outline" className="font-mono text-[11px]">{r.grade ? `G${r.grade}` : "-"}</Badge>,
      className: "w-20",
    },
    {
      header: "P1 Bruto",
      cell: (r) => <RupiahText value={r.p1SetelahPotongan || r.p1Gross} className="text-xs font-semibold" />,
    },
    {
      header: "Status Slip",
      cell: (r) =>
        r.statusSlip === "terbit" ? (
          <Badge className="bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60 text-[11px]">
            Terbit
          </Badge>
        ) : r.statusSlip === "gagal" ? (
          <Badge className="bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800/60 text-[11px]">
            Gagal Terbit
          </Badge>
        ) : (
          <Badge variant="outline" className="bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300 border-slate-200 dark:border-border text-[11px]">
            Belum Terbit
          </Badge>
        ),
      className: "w-32",
    },
    {
      header: "Aksi",
      cell: (r) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs text-primary gap-1.5"
          onClick={() => {
            setSelectedSlip(r)
            setIsSlipModalOpen(true)
          }}
        >
          <Eye className="size-3.5" /> Lihat Slip
        </Button>
      ),
      className: "w-28",
    },
  ]

  const slipDocumentContent = selectedSlip && (
    <div className="space-y-4 text-xs">
      <div className="border-b pb-3 text-center">
        <p className="font-bold text-sm uppercase tracking-wide">UNIVERSITAS ANDALAS</p>
        <p className="text-muted-foreground">SLIP PEMBAYARAN REMUNERASI P1 — PERIODE {pengajuan.periode.toUpperCase()}</p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/20 p-3">
        <div>
          <p className="text-muted-foreground">Nama Pegawai</p>
          <p className="font-semibold">{selectedSlip.nama}</p>
        </div>
        <div>
          <p className="text-muted-foreground">NIP</p>
          <p className="font-mono">{selectedSlip.nip}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Unit Kerja</p>
          <p className="font-medium">{pengajuan.unit}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Jabatan / Grade</p>
          <p className="font-medium">{selectedSlip.jabatan || 'N/A'} (Grade {selectedSlip.grade ?? "-"})</p>
        </div>
      </div>

      <div className="rounded-lg border p-3 space-y-1.5">
        <p className="font-semibold text-foreground border-b pb-1">Dasar Perhitungan</p>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Remunerasi per Grade Jabatan ({selectedSlip.kodeGrade || "-"})</span>
          <span className="font-medium">{rupiah(selectedSlip.remunerasiPerJabatan)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Porsi Komponen P1 ({selectedSlip.persenP1 || 40}%)</span>
          <span className="font-medium">{rupiah(Math.round((selectedSlip.remunerasiPerJabatan * (selectedSlip.persenP1 || 40)) / 100))}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Pengali Status ({selectedSlip.statusKepegawaian || "PNS"})</span>
          <span className="font-medium">{selectedSlip.pengaliStatus || 100}%</span>
        </div>
        <div className="flex justify-between font-semibold border-t pt-1">
          <span>Remunerasi P1 Awal (Gross)</span>
          <span>{rupiah(selectedSlip.p1Gross)}</span>
        </div>
      </div>

      <div className="rounded-lg border p-3 space-y-1.5">
        <p className="font-semibold text-foreground border-b pb-1">Pengurangan Kehadiran & Hukuman Disiplin</p>
        {selectedSlip.rincianKehadiran && selectedSlip.rincianKehadiran.length > 0 ? (
          selectedSlip.rincianKehadiran.map((rk: any, i: number) => (
            <div key={i} className="flex justify-between text-rose-700 dark:text-rose-300">
              <span>• {rk.jenis} ({rk.persenPotongan}%)</span>
              <span>- {rupiah(rk.nominal)}</span>
            </div>
          ))
        ) : (
          <p className="text-muted-foreground italic">• Tidak ada pengurangan kehadiran</p>
        )}
        <div className="flex justify-between text-rose-700 dark:text-rose-300">
          <span>• {selectedSlip.rincianHukdis || "Tidak ada hukuman disiplin"}</span>
          <span>- {rupiah(selectedSlip.potonganHukdis || 0)}</span>
        </div>
      </div>

      <div className="rounded-lg border bg-emerald-50/40 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 p-3 space-y-1.5">
        <p className="font-semibold text-emerald-950 dark:text-emerald-100 border-b border-emerald-200 dark:border-emerald-800/60 pb-1">Ringkasan Pembayaran (P1 Bruto)</p>
        <div className="flex justify-between text-sm font-bold text-emerald-800 dark:text-emerald-200 pt-0.5">
          <span>Total P1 Bruto</span>
          <span>{rupiah(selectedSlip.p1SetelahPotongan ?? selectedSlip.p1Gross)}</span>
        </div>
        <p className="text-[11px] text-amber-700 dark:text-amber-300 pt-1">
          Pemotongan pajak PPh 21 dan pencairan nilai Netto ke rekening dilakukan oleh BPP melalui sistem SAKU.
        </p>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      <div>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 text-xs"
          onClick={() => navigate("/upt-remunerasi/slip")}
        >
          <ArrowLeft className="size-4" /> Kembali ke Daftar Slip P1
        </Button>
      </div>

      <PageHeader
        title={
          <div className="flex flex-wrap items-center gap-3">
            <span>Slip P1 {pengajuan.unit}</span>
            <StatusBadge status={pengajuan.status} />
          </div>
        }
        subtitle={`${pengajuan.id} • Periode ${pengajuan.periode} • Terbit ${terbitCount} dari ${rows.length} pegawai (otomatis terbit saat P1 Bruto disahkan)`}
      />

      <WarningBanner variant="info" title="Mekanisme Penerbitan Slip Otomatis">
        Penerbitan slip P1 berlangsung otomatis saat UPT Remunerasi mengesahkan <strong>P1 Bruto</strong>. Halaman ini
        hanya digunakan untuk memantau status penerbitan dan rincian slip per pegawai.
      </WarningBanner>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Users className="size-3.5" /> Total Pegawai Unit
          </p>
          <p className="mt-1 text-lg font-bold">{pengajuan.pegawai} orang</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total P1 Bruto Unit</p>
          <p className="mt-1 text-lg font-bold text-primary">{rupiah(pengajuan.bruto)}</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Slip Terbit (Sampel)
          </p>
          <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-300">{terbitCount} / {rows.length}</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Gagal Terbit</p>
          <p className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400">{gagalCount}</p>
        </div>
      </div>

      <DataTable columns={columns} data={rows} />

      <Dialog open={isSlipModalOpen} onOpenChange={setIsSlipModalOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Pratinjau Slip P1 Pegawai</DialogTitle>
            <DialogDescription>
              Tampilan slip resmi sesuai rincian perhitungan yang diterima pegawai.
            </DialogDescription>
          </DialogHeader>
          {slipDocumentContent}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setIsSlipModalOpen(false)}>
              Tutup
            </Button>
            <Button
              size="sm"
              className="gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800"
              disabled={downloadingPdf || !selectedSlip}
              onClick={async () => {
                if (!selectedSlip || !pengajuan) return
                try {
                  setDownloadingPdf(true)
                  await downloadSlipP1Pdf({
                    IDSlip: selectedSlip.id || pengajuan.id,
                    NomorSlip: `SLP-P1/${pengajuan.periode_kode || ""}/${selectedSlip.nip}`,
                    Periode: pengajuan.periode,
                    StatusSlip: selectedSlip.statusSlip === "terbit" ? "Terbit" : "Belum Terbit",
                    RemunerasiGrade: selectedSlip.remunerasiPerJabatan,
                    PersenP1: selectedSlip.persenP1 || 40,
                    PengaliStatus: selectedSlip.pengaliStatus || 100,
                    RemunerasiP1: selectedSlip.p1Gross,
                    TotalPersenPengurangan: selectedSlip.totalPersenPotongan || 0,
                    PenguranganKehadiran: selectedSlip.totalPotonganRp || 0,
                    JumlahBruto: selectedSlip.p1SetelahPotongan ?? selectedSlip.p1Gross,
                    kepala_upt: kepalaUpt,
                    kota_tanda_tangan: kotaTandaTangan,
                    pegawai: {
                      Nama: selectedSlip.nama,
                      NIP: selectedSlip.nip,
                      NPWP: selectedSlip.npwp || "-",
                      Pangkat: selectedSlip.pangkat || "-",
                      StatusPegawai: selectedSlip.statusKepegawaian || "PNS",
                      NamaJabatan: selectedSlip.jabatan || "-",
                      KodeGrade: selectedSlip.kodeGrade || "-",
                      NamaUnit: pengajuan.unit,
                    },
                    komponen: [
                      ...(selectedSlip.rincianKehadiran || []).map((rk: any) => ({
                        NamaKomponen: rk.jenis,
                        PersentasePotongan: rk.persenPotongan,
                        Nominal: rk.nominal,
                      })),
                      ...(selectedSlip.potonganHukdis && selectedSlip.potonganHukdis > 0
                        ? [{ NamaKomponen: selectedSlip.rincianHukdis || "Hukuman Disiplin", PersentasePotongan: 0, Nominal: selectedSlip.potonganHukdis }]
                        : []),
                    ],
                  })
                  toast.success("Slip P1 PDF resmi berhasil diunduh.")
                } catch (err: any) {
                  toast.error(err?.message || "Gagal mengunduh file PDF.")
                } finally {
                  setDownloadingPdf(false)
                }
              }}
            >
              <Download className="size-4" /> {downloadingPdf ? "Menyiapkan..." : "Cetak / Export Slip P1 Resmi (PDF)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
