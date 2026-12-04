import { useState, useMemo, useEffect } from "react"
import { Download, Printer, BarChart3, PieChart, Loader2, Users } from "lucide-react"
import {
  PageHeader,
  StatusBadge,
  Button,
  DetailDrawer,
  DrawerSection,
  DrawerSummaryCard,
  ExportDialog,
  PrintPreview,
  RupiahText,
  usePeriode,
} from "./components"
import { dokumenConfigInitial } from "@/types/upt"
import { rupiah } from "@/lib/format"
import { buatDaftarPeriode, kodeKeLabelPeriode } from "@/lib/periode"
import { Badge } from "@/components/ui/badge"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { toast } from "sonner"

interface RekapUnitRow {
  id: string
  unit: string
  jenisUnit: string
  periode: string
  pegawai: number
  gross: number
  pengurangan: number
  bruto: number
  pajak: number
  netto: number
  status: string
  diajukanPada: string
}

interface RekapKelompokRow {
  kelompok: string
  jumlah_pegawai: number
  total_remunerasi: number
  total_pengurangan: number
  total_bruto: number
  total_pajak: number
  total_netto: number
}

interface TrenItem {
  kode: string
  bulan: string
  pegawai: number
  gross: number
  bruto: number
  pajak: number
  netto: number
}

export default function RekapitulasiUPTPage() {
  const { periode: periodeGlobal } = usePeriode()
  const daftarPeriode = useMemo(() => buatDaftarPeriode(12), [])
  const [selectedPeriode, setSelectedPeriode] = useState<string>(() => periodeGlobal || daftarPeriode[0])
  const [unitFilter, setUnitFilter] = useState<string>("semua")
  const [statusFilter, setStatusFilter] = useState<string>("semua")

  const [loading, setLoading] = useState(true)
  const [unitRows, setUnitRows] = useState<RekapUnitRow[]>([])
  const [kelompokRows, setKelompokRows] = useState<RekapKelompokRow[]>([])
  const [trenBulanan, setTrenBulanan] = useState<TrenItem[]>([])
  const [tahunTren, setTahunTren] = useState<string>(String(new Date().getFullYear()))
  const [activeTab, setActiveTab] = useState<"unit" | "kelompok" | "tahunan">("unit")
  const [selectedUnit, setSelectedUnit] = useState<RekapUnitRow | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [isPrintOpen, setIsPrintOpen] = useState(false)

  useEffect(() => {
    loadRekapitulasi()
  }, [selectedPeriode])

  const loadRekapitulasi = async () => {
    try {
      setLoading(true)
      const res = await uptRemunerasiService.getLaporanRekapitulasi(selectedPeriode)

      const rawList = Array.isArray(res?.per_unit) ? res.per_unit : []
      const mapped: RekapUnitRow[] = rawList.map((item: any) => ({
        id: String(item.id || item.pengajuan_id || item.unit_id || "-"),
        unit: item.unit || "-",
        jenisUnit: item.jenis_unit || "-",
        periode: item.periode || kodeKeLabelPeriode(selectedPeriode),
        pegawai: Number(item.jumlah_pegawai ?? 0),
        gross: Number(item.total_remunerasi ?? 0),
        pengurangan: Number(item.total_pengurangan ?? 0),
        bruto: Number(item.total_bruto ?? 0),
        pajak: Number(item.total_pajak ?? 0),
        netto: Number(item.total_netto ?? 0),
        status: item.status || "draft",
        diajukanPada: item.diajukan_pada || "-",
      }))

      setUnitRows(mapped)
      setKelompokRows(Array.isArray(res?.per_kelompok) ? res.per_kelompok : [])
      setTrenBulanan(Array.isArray(res?.tren_bulanan) ? res.tren_bulanan : [])
      if (res?.tahun) setTahunTren(String(res.tahun))
    } catch (error: any) {
      console.error("Error loading rekapitulasi:", error)
      toast.error(error?.response?.data?.message || "Gagal memuat data rekapitulasi")
      setUnitRows([])
      setKelompokRows([])
      setTrenBulanan([])
    } finally {
      setLoading(false)
    }
  }

  const filteredUnits = useMemo(() => {
    return unitRows.filter((item) => {
      const matchUnit = unitFilter === "semua" || item.unit === unitFilter
      const matchStatus =
        statusFilter === "semua" ||
        item.status === statusFilter ||
        (statusFilter === "terverifikasi" && item.status === "diverifikasi")
      return matchUnit && matchStatus
    })
  }, [unitRows, unitFilter, statusFilter])

  const summary = useMemo(() => {
    return filteredUnits.reduce(
      (acc, p) => ({
        totalPegawai: acc.totalPegawai + p.pegawai,
        totalGross: acc.totalGross + p.gross,
        totalPengurangan: acc.totalPengurangan + p.pengurangan,
        totalBruto: acc.totalBruto + p.bruto,
        totalPajak: acc.totalPajak + p.pajak,
        totalNetto: acc.totalNetto + p.netto,
      }),
      { totalPegawai: 0, totalGross: 0, totalPengurangan: 0, totalBruto: 0, totalPajak: 0, totalNetto: 0 }
    )
  }, [filteredUnits])

  const maxTrenNetto = Math.max(1, ...trenBulanan.map((t) => t.netto))
  const todayFormatted = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })

  const printArea = (
    <div className="space-y-5 text-xs text-slate-900">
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
            <p className="text-lg font-extrabold tracking-wide text-[#065f46]">
              UNIVERSITAS ANDALAS
            </p>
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
        <p className="text-sm font-bold uppercase tracking-wide text-[#065f46]">
          REKAPITULASI REMUNERASI P1 PER UNIT KERJA
        </p>
        <p className="text-xs text-slate-600">Periode: {selectedPeriode} • Dicetak pada {todayFormatted}</p>
      </div>

      <table className="w-full border-collapse border border-slate-300 text-[11px]">
        <thead className="bg-[#065f46] text-white">
          <tr>
            <th className="border border-[#044e3b] p-2 text-left">Unit Kerja</th>
            <th className="border border-[#044e3b] p-2 text-right">Pegawai</th>
            <th className="border border-[#044e3b] p-2 text-right">P1 Gross</th>
            <th className="border border-[#044e3b] p-2 text-right">Potongan</th>
            <th className="border border-[#044e3b] p-2 text-right">Bruto</th>
            <th className="border border-[#044e3b] p-2 text-right">Pajak</th>
            <th className="border border-[#044e3b] p-2 text-right">Netto</th>
            <th className="border border-[#044e3b] p-2 text-center">Status</th>
          </tr>
        </thead>
        <tbody>
          {filteredUnits.map((item) => (
            <tr key={item.id}>
              <td className="border border-slate-300 p-2 font-medium">{item.unit}</td>
              <td className="border border-slate-300 p-2 text-right">{item.pegawai}</td>
              <td className="border border-slate-300 p-2 text-right">{rupiah(item.gross)}</td>
              <td className="border border-slate-300 p-2 text-right">{rupiah(item.pengurangan)}</td>
              <td className="border border-slate-300 p-2 text-right">{rupiah(item.bruto)}</td>
              <td className="border border-slate-300 p-2 text-right">{rupiah(item.pajak)}</td>
              <td className="border border-slate-300 p-2 text-right font-semibold">{rupiah(item.netto)}</td>
              <td className="border border-slate-300 p-2 text-center">{item.status}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-100 font-bold">
          <tr>
            <td className="border border-slate-300 p-2">TOTAL</td>
            <td className="border border-slate-300 p-2 text-right">{summary.totalPegawai}</td>
            <td className="border border-slate-300 p-2 text-right">{rupiah(summary.totalGross)}</td>
            <td className="border border-slate-300 p-2 text-right">{rupiah(summary.totalPengurangan)}</td>
            <td className="border border-slate-300 p-2 text-right">{rupiah(summary.totalBruto)}</td>
            <td className="border border-slate-300 p-2 text-right">{rupiah(summary.totalPajak)}</td>
            <td className="border border-slate-300 p-2 text-right">{rupiah(summary.totalNetto)}</td>
            <td className="border border-slate-300 p-2" />
          </tr>
        </tfoot>
      </table>

      <div className="grid grid-cols-2 gap-8 pt-6">
        <div className="space-y-12">
          <div>
            <p>Menyetujui,</p>
            <p className="font-semibold">{dokumenConfigInitial.penanggungJawab.jabatan}</p>
          </div>
          <div>
            <p className="font-bold underline">{dokumenConfigInitial.penanggungJawab.nama}</p>
            <p className="font-mono">NIP. {dokumenConfigInitial.penanggungJawab.nip}</p>
          </div>
        </div>
        <div className="space-y-12">
          <div>
            <p>{dokumenConfigInitial.kotaTandaTangan}, {todayFormatted}</p>
            <p className="font-semibold">{dokumenConfigInitial.kepalaUpt.jabatan}</p>
          </div>
          <div>
            <p className="font-bold underline">{dokumenConfigInitial.kepalaUpt.nama}</p>
            <p className="font-mono">NIP. {dokumenConfigInitial.kepalaUpt.nip}</p>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rekapitulasi P1"
        subtitle={`Laporan rekapitulasi remunerasi P1 universitas • Periode ${selectedPeriode}`}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setIsPrintOpen(true)}>
              <Printer className="size-4" /> Cetak
            </Button>
            <Button size="sm" className="gap-1.5" onClick={() => setIsExportOpen(true)}>
              <Download className="size-4" /> Ekspor
            </Button>
          </div>
        }
      />

      {/* Filter Periode, Unit Kerja, & Status */}
      <div className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">Periode Bulan</p>
            <select
              value={selectedPeriode}
              onChange={(e) => setSelectedPeriode(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
            >
              {daftarPeriode.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">Unit Kerja</p>
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="semua">Semua Unit Kerja</option>
              {Array.from(new Set(unitRows.map((u) => u.unit))).map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">Status Pengajuan</p>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="semua">Semua Status</option>
              <option value="amprah_tersedia">Amprah Tersedia</option>
              <option value="netto_ditetapkan">Netto Ditetapkan</option>
              <option value="terverifikasi">Terverifikasi</option>
              <option value="diajukan">Menunggu Verifikasi</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tab Pemisahan Rekapitulasi */}
      <div className="flex overflow-x-auto border-b">
        <button
          onClick={() => setActiveTab("unit")}
          className={`border-b-2 px-5 py-3 text-sm font-semibold whitespace-nowrap transition-colors ${
            activeTab === "unit"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Per Unit Kerja ({selectedPeriode})
        </button>
        <button
          onClick={() => setActiveTab("kelompok")}
          className={`border-b-2 px-5 py-3 text-sm font-semibold whitespace-nowrap transition-colors ${
            activeTab === "kelompok"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Per Kelompok Status Pegawai
        </button>
        <button
          onClick={() => setActiveTab("tahunan")}
          className={`border-b-2 px-5 py-3 text-sm font-semibold whitespace-nowrap transition-colors ${
            activeTab === "tahunan"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Tren Bulanan ({tahunTren})
        </button>
      </div>

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-[11px] text-muted-foreground">Total Pegawai</p>
          <p className="mt-1 text-base font-bold">{summary.totalPegawai} orang</p>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-[11px] text-muted-foreground">Total Remunerasi P1</p>
          <p className="mt-1 text-sm font-bold">{rupiah(summary.totalGross)}</p>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-[11px] text-muted-foreground">Total Pengurangan</p>
          <p className="mt-1 text-sm font-bold text-rose-700">{rupiah(summary.totalPengurangan)}</p>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-[11px] text-muted-foreground">Total Bruto</p>
          <p className="mt-1 text-sm font-bold">{rupiah(summary.totalBruto)}</p>
        </div>
        <div className="rounded-xl border bg-card p-3.5">
          <p className="text-[11px] text-muted-foreground">Total Pajak</p>
          <p className="mt-1 text-sm font-bold text-amber-700">{rupiah(summary.totalPajak)}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
          <p className="text-[11px] font-medium text-emerald-800">Total Netto</p>
          <p className="mt-1 text-sm font-bold text-emerald-700">{rupiah(summary.totalNetto)}</p>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[280px] items-center justify-center">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : activeTab === "unit" ? (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Unit Kerja</th>
                  <th className="px-4 py-3 text-right font-medium">Pegawai</th>
                  <th className="px-4 py-3 text-right font-medium">P1 Gross</th>
                  <th className="px-4 py-3 text-right font-medium">Potongan</th>
                  <th className="px-4 py-3 text-right font-medium">Bruto</th>
                  <th className="px-4 py-3 text-right font-medium">Pajak</th>
                  <th className="px-4 py-3 text-right font-medium">Netto</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredUnits.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-xs text-muted-foreground">
                      Belum ada pengajuan P1 pada periode {selectedPeriode}.
                    </td>
                  </tr>
                ) : (
                  filteredUnits.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        setSelectedUnit(item)
                        setIsDrawerOpen(true)
                      }}
                      className="cursor-pointer transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">{item.unit}</span>
                          {item.status === "draft" && (
                            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] text-amber-800">
                              Draft
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-xs">{item.pegawai}</td>
                      <td className="px-4 py-3 text-right text-xs"><RupiahText value={item.gross} /></td>
                      <td className="px-4 py-3 text-right text-xs text-rose-700"><RupiahText value={item.pengurangan} /></td>
                      <td className="px-4 py-3 text-right text-xs"><RupiahText value={item.bruto} /></td>
                      <td className="px-4 py-3 text-right text-xs text-amber-700"><RupiahText value={item.pajak} /></td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-emerald-700"><RupiahText value={item.netto} /></td>
                      <td className="px-4 py-3"><StatusBadge status={item.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredUnits.length > 0 && (
                <tfoot className="border-t-2 bg-muted/50 text-xs font-bold">
                  <tr>
                    <td className="px-4 py-3">TOTAL KESELURUHAN</td>
                    <td className="px-4 py-3 text-right">{summary.totalPegawai}</td>
                    <td className="px-4 py-3 text-right">{rupiah(summary.totalGross)}</td>
                    <td className="px-4 py-3 text-right text-rose-700">{rupiah(summary.totalPengurangan)}</td>
                    <td className="px-4 py-3 text-right">{rupiah(summary.totalBruto)}</td>
                    <td className="px-4 py-3 text-right text-amber-700">{rupiah(summary.totalPajak)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">{rupiah(summary.totalNetto)}</td>
                    <td className="px-4 py-3" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <div className="space-y-4 rounded-xl border bg-card p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <PieChart className="size-4 text-primary" /> Proporsi P1 Netto per Unit ({selectedPeriode})
            </div>
            {filteredUnits.length === 0 ? (
              <p className="text-xs text-muted-foreground">Belum ada data untuk ditampilkan.</p>
            ) : (
              <div className="space-y-3">
                {filteredUnits.map((item) => {
                  const pct = summary.totalNetto > 0 ? Math.round((item.netto / summary.totalNetto) * 100) : 0
                  return (
                    <div key={item.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">{item.unit}</span>
                        <span className="text-muted-foreground">
                          {rupiah(item.netto)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      ) : activeTab === "kelompok" ? (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold">
            <Users className="size-4 text-primary" /> Rekapitulasi Berdasarkan Kelompok Status Pegawai ({selectedPeriode})
          </div>
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Kelompok Pegawai (Sesuai Amprah)</th>
                <th className="px-4 py-3 text-right font-medium">Pegawai</th>
                <th className="px-4 py-3 text-right font-medium">P1 Gross</th>
                <th className="px-4 py-3 text-right font-medium">Potongan</th>
                <th className="px-4 py-3 text-right font-medium">Bruto</th>
                <th className="px-4 py-3 text-right font-medium">Pajak</th>
                <th className="px-4 py-3 text-right font-medium">Netto</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {kelompokRows.map((k) => (
                <tr key={k.kelompok} className="hover:bg-muted/20">
                  <td className="px-4 py-3 text-sm font-semibold">{k.kelompok}</td>
                  <td className="px-4 py-3 text-right text-xs">{k.jumlah_pegawai}</td>
                  <td className="px-4 py-3 text-right text-xs"><RupiahText value={k.total_remunerasi} /></td>
                  <td className="px-4 py-3 text-right text-xs text-rose-700"><RupiahText value={k.total_pengurangan} /></td>
                  <td className="px-4 py-3 text-right text-xs"><RupiahText value={k.total_bruto} /></td>
                  <td className="px-4 py-3 text-right text-xs text-amber-700"><RupiahText value={k.total_pajak} /></td>
                  <td className="px-4 py-3 text-right text-xs font-bold text-emerald-700"><RupiahText value={k.total_netto} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-6 rounded-xl border bg-card p-6">
          <div className="flex items-center gap-2 font-semibold">
            <BarChart3 className="size-4 text-primary" /> Tren Realisasi P1 Netto Tahun {tahunTren} (12 Bulan)
          </div>
          <div className="flex h-64 items-end gap-2 border-b pb-2 sm:gap-4 overflow-x-auto">
            {trenBulanan.map((item) => {
              const hPct = item.netto > 0 ? Math.max(10, Math.round((item.netto / maxTrenNetto) * 100)) : 4
              return (
                <div key={item.kode} className="flex h-full min-w-[52px] flex-1 flex-col items-center justify-end gap-2">
                  <span className="whitespace-nowrap text-[10px] font-semibold text-muted-foreground">
                    {Math.round(item.netto / 1_000_000)} jt
                  </span>
                  <div className="flex w-full flex-1 items-end justify-center">
                    <div
                      className={`w-full max-w-[36px] rounded-t-md transition-all ${
                        item.netto > 0 ? "bg-primary hover:bg-primary/80" : "bg-muted"
                      }`}
                      style={{ height: `${hPct}%` }}
                      title={`${item.bulan}: ${rupiah(item.netto)}`}
                    />
                  </div>
                  <span className="whitespace-nowrap text-[10px] font-medium text-muted-foreground">
                    {item.bulan.split(" ")[0]}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <DetailDrawer
        open={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={`Rincian Rekapitulasi ${selectedUnit?.unit ?? ""}`}
        subtitle={`Periode ${selectedUnit?.periode ?? selectedPeriode}`}
        size="md"
        footer={
          <Button variant="outline" onClick={() => setIsDrawerOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedUnit && (
          <>
            <DrawerSummaryCard
              items={[
                { label: "Unit Kerja", value: selectedUnit.unit },
                { label: "Jumlah Pegawai", value: `${selectedUnit.pegawai} orang` },
                { label: "Status", value: <StatusBadge status={selectedUnit.status} /> },
                { label: "Diajukan Pada", value: selectedUnit.diajukanPada },
              ]}
            />
            <DrawerSection title="Komponen Keuangan (Data Resmi Database)">
              <div className="space-y-2 text-xs">
                <div className="flex justify-between border-b py-1.5">
                  <span className="text-muted-foreground">Total P1 Gross</span>
                  <span className="font-medium">{rupiah(selectedUnit.gross)}</span>
                </div>
                <div className="flex justify-between border-b py-1.5 text-rose-700">
                  <span>Total Pengurangan (Kehadiran &amp; Hukdis)</span>
                  <span>- {rupiah(selectedUnit.pengurangan)}</span>
                </div>
                <div className="flex justify-between border-b py-1.5">
                  <span className="text-muted-foreground">Jumlah Bruto</span>
                  <span className="font-medium">{rupiah(selectedUnit.bruto)}</span>
                </div>
                <div className="flex justify-between border-b py-1.5 text-amber-700">
                  <span>Pajak PPh 21</span>
                  <span>- {rupiah(selectedUnit.pajak)}</span>
                </div>
                <div className="flex justify-between py-2 text-sm font-bold text-emerald-700">
                  <span>Total P1 Netto</span>
                  <span>{rupiah(selectedUnit.netto)}</span>
                </div>
              </div>
            </DrawerSection>
          </>
        )}
      </DetailDrawer>

      <ExportDialog
        open={isExportOpen}
        onOpenChange={setIsExportOpen}
        title={`Ekspor Rekapitulasi P1 (${selectedPeriode})`}
        columns={["Unit Kerja", "Pegawai", "P1 Gross", "Potongan", "Bruto", "Pajak", "Netto", "Status"]}
        onExport={(format) => {
          if (format === "pdf") {
            setIsPrintOpen(true)
            return
          }
          const header = ["Unit Kerja", "Pegawai", "P1 Gross", "Potongan", "Bruto", "Pajak", "Netto", "Status"]
          const rows = filteredUnits.map((u) => [
            u.unit,
            String(u.pegawai),
            String(u.gross),
            String(u.pengurangan),
            String(u.bruto),
            String(u.pajak),
            String(u.netto),
            u.status,
          ])
          const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")
          const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
          const url = URL.createObjectURL(blob)
          const a = document.createElement("a")
          a.href = url
          a.download = `rekapitulasi-p1-${selectedPeriode.replace(/\s+/g, "-").toLowerCase()}.csv`
          a.click()
          URL.revokeObjectURL(url)
        }}
      />

      <PrintPreview open={isPrintOpen} onOpenChange={setIsPrintOpen} title="Pratinjau Cetak Rekapitulasi P1">
        {printArea}
      </PrintPreview>
    </div>
  )
}
