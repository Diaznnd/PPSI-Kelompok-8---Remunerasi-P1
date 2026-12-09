import { useState, useMemo, useEffect } from "react"
import { useNavigate, useParams } from "react-router-dom"
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Info,
  Eye,
  Lock,
  Loader2,
  FileText,
} from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  StatusBadge,
  Stepper,
  Button,
  WarningBanner,
  ConfirmDialog,
  DetailDrawer,
  DrawerSection,
  DrawerSummaryCard,
  RupiahText,
  DataTable,
  type ColumnDef,
} from "./components"
import {
  type PegawaiHitungP1Item,
  type UPTStatus,
} from "@/types/upt"
import { rupiah } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"

type ValidationFilterKey =
  | "semua"
  | "ketidakhadiranLebih50"
  | "hukumanDisiplinAktif"
  | "jabatanBerubah"
  | "tidakMemenuhiSyaratBayar"
  | "dikoreksiBendahara"

export default function HitungPajakDetailPage() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const decodedId = decodeURIComponent(id ?? "")
  const [pengajuan, setPengajuan] = useState<any>(null)

  const [status, setStatus] = useState<string>("diverifikasi")
  const isAlreadyFinal =
    status === "disahkan" ||
    status === "netto_ditetapkan" ||
    status === "amprah_tersedia" ||
    status === "disetujui" ||
    status === "selesai"
  const isReadyToProcess = status === "terverifikasi" || status === "diverifikasi"

  const [loading, setLoading] = useState(true)
  const [isCalculated, setIsCalculated] = useState<boolean>(isAlreadyFinal)
  const [hitungError, setHitungError] = useState<string | null>(null)

  const [pegawaiList, setPegawaiList] = useState<PegawaiHitungP1Item[]>([])
  const [activeFilter, setActiveFilter] = useState<ValidationFilterKey>("semua")

  const [selectedPegawai, setSelectedPegawai] = useState<PegawaiHitungP1Item | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)

  const [isConfirmTetapkanOpen, setIsConfirmTetapkanOpen] = useState(false)

  // Fetch detail data from API
  useEffect(() => {
    const fetchDetail = async () => {
      try {
        setLoading(true)
        const response = await uptRemunerasiService.getHitungPajakDetail(decodedId)
        const pengajuanData = response.data?.pengajuan || response.pengajuan || response.data
        const pegawaiRaw = response.data?.pegawai || response.pegawai || []
        
        if (pengajuanData) {
          setPengajuan(pengajuanData)
          const st = pengajuanData.status || "diverifikasi"
          setStatus(st)
          const hasDihitung = (Array.isArray(pegawaiRaw) ? pegawaiRaw : []).some(
            (p: any) => p.status_hitung === "Dihitung"
          )
          if (
            hasDihitung ||
            ["disahkan", "netto_ditetapkan", "amprah_tersedia", "disetujui", "selesai"].includes(st)
          ) {
            setIsCalculated(true)
          }
          const mappedPegawai: PegawaiHitungP1Item[] = (Array.isArray(pegawaiRaw) ? pegawaiRaw : []).map((p: any) => ({
            id: String(p.id || p.nip),
            nama: p.nama,
            nip: p.nip,
            grade: p.grade,
            jabatan: p.jabatan || "Pegawai",
            statusKepegawaian: p.status_kepegawaian || p.statusKepegawaian || "PNS",
            p1Gross: p.bruto || p.p1_gross || 0,
            pengaliStatus: p.pengali_status || 100,
            potonganKehadiran: p.potongan_kehadiran || 0,
            rincianKehadiran: p.rincian_kehadiran || [],
            potonganHukdis: p.potongan_hukdis || 0,
            rincianHukdis: p.rincian_hukdis || "",
            totalPotongan: p.total_potongan || 0,
            persenKetidakhadiran: p.persen_ketidakhadiran || 0,
            p1SetelahPotongan: p.p1_setelah_potongan || p.bruto || 0,
            tarifPajakPersen: p.tarif_pajak ? parseFloat(p.tarif_pajak) : (p.tarifPajakPersen || 5),
            pajak: p.pajak || 0,
            netto: p.netto || 0,
            melebihiAmbang50: p.melebihi_ambang_50 || false,
            catatan: p.catatan || "",
            flags: {
              ketidakhadiranLebih50: p.flags?.ketidakhadiran_lebih_50 || false,
              hukumanDisiplinAktif: p.flags?.hukuman_disiplin_aktif || false,
              jabatanBerubah: p.flags?.jabatan_berubah || false,
              tidakMemenuhiSyaratBayar: p.flags?.tidak_memenuhi_syarat_bayar || false,
              dikoreksiBendahara: p.flags?.dikoreksi_bendahara || false,
            },
            riwayatKoreksiPajak: p.riwayat_koreksi_pajak || [],
          }))
          setPegawaiList(mappedPegawai)
        }
      } catch (error) {
        console.error("Error fetching detail:", error)
        toast.error("Gagal memuat detail pengajuan dari database.")
        setPengajuan(null)
        setPegawaiList([])
      } finally {
        setLoading(false)
      }
    }

    if (decodedId) {
      fetchDetail()
    }
  }, [decodedId])

  const totals = useMemo(() => {
    const gross = pegawaiList.reduce((s, p) => s + p.p1Gross, 0)
    const potongan = pegawaiList.reduce((s, p) => s + p.totalPotongan, 0)
    const setelahPotongan = pegawaiList.reduce((s, p) => s + p.p1SetelahPotongan, 0)
    const pajak = pegawaiList.reduce((s, p) => s + p.pajak, 0)
    const netto = pegawaiList.reduce((s, p) => s + p.netto, 0)
    return { gross, potongan, setelahPotongan, pajak, netto }
  }, [pegawaiList])

  const flagCounts = useMemo(
    () => ({
      ketidakhadiranLebih50: pegawaiList.filter((p) => p.flags.ketidakhadiranLebih50).length,
      hukumanDisiplinAktif: pegawaiList.filter((p) => p.flags.hukumanDisiplinAktif).length,
      jabatanBerubah: pegawaiList.filter((p) => p.flags.jabatanBerubah).length,
      tidakMemenuhiSyaratBayar: pegawaiList.filter((p) => p.flags.tidakMemenuhiSyaratBayar).length,
      dikoreksiBendahara: pegawaiList.filter((p) => p.flags.dikoreksiBendahara).length,
    }),
    [pegawaiList]
  )

  const filteredPegawai = useMemo(() => {
    if (activeFilter === "semua") return pegawaiList
    return pegawaiList.filter((p) => p.flags[activeFilter])
  }, [pegawaiList, activeFilter])

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!pengajuan) {
    return <EmptyHint text="Pengajuan tidak ditemukan di database." />
  }

  const currentStep =
    status === "amprah_tersedia" || status === "selesai" || status === "disetujui"
      ? 4
      : status === "netto_ditetapkan" || status === "disahkan"
      ? 3
      : status === "terverifikasi" || status === "diverifikasi"
      ? 2
      : 1

  const handleHitungPreview = () => {
    setHitungError(null)
    setIsCalculated(true)
    toast.success("Pratinjau perhitungan pajak PPh 21 TER dan P1 Netto berhasil dihitung (belum disimpan).")
  }

  const handleConfirmTetapkanNetto = async () => {
    try {
      setLoading(true)
      const response = await uptRemunerasiService.tetapkanNetto(decodedId, {
        catatan: "P1 Netto ditetapkan oleh UPT Remunerasi"
      })

      if (response.success || response.message) {
        setStatus("amprah_tersedia")
        setIsConfirmTetapkanOpen(false)
        toast.success("Pengajuan P1 disahkan! Slip P1 Bruto, Lembar Verifikasi, dan Amprah resmi otomatis diterbitkan.")
        navigate(`/upt-remunerasi/hitung/${encodeURIComponent(decodedId)}/lembar-verifikasi`)
      } else {
        toast.error(response.message || "Gagal mengesahkan pengajuan.")
      }
    } catch (error: any) {
      console.error("Error pengesahan P1:", error)
      toast.error(error.response?.data?.message || "Gagal mengesahkan pengajuan.")
    } finally {
      setLoading(false)
    }
  }

  const columns: ColumnDef<PegawaiHitungP1Item>[] = [
    {
      header: "Nama / NIP",
      cell: (item) => (
        <div>
          <p className="font-semibold text-xs text-foreground">{item.nama}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{item.nip}</p>
        </div>
      ),
    },
    {
      header: "Grade",
      cell: (item) => (
        <Badge variant="outline" className="text-[11px] font-mono">
          {String(item.grade || "-").startsWith("G") ? item.grade : `G${item.grade}`}
        </Badge>
      ),
      className: "w-16",
    },
    {
      header: "P1 Gross",
      cell: (item) => <RupiahText value={item.p1Gross} className="text-xs" />,
    },
    {
      header: "Pengali",
      cell: (item) => <span className="text-xs font-medium">{item.pengaliStatus}%</span>,
      className: "w-20",
    },
    {
      header: "Pot. Kehadiran",
      cell: (item) => <RupiahText value={item.potonganKehadiran} className="text-xs text-rose-700" />,
    },
    {
      header: "Pot. Hukdis",
      cell: (item) => <RupiahText value={item.potonganHukdis} className="text-xs text-rose-700" />,
    },
    {
      header: "Jumlah Bruto P1",
      cell: (item) => (
        <RupiahText
          value={item.p1SetelahPotongan}
          className={`text-xs font-bold ${item.melebihiAmbang50 ? "text-rose-600" : "text-emerald-700"}`}
        />
      ),
    },
    {
      header: "Catatan",
      cell: (item) => {
        const hasFlag = Object.values(item.flags).some(Boolean)
        return (
          <div title={item.catatan} className="flex justify-center">
            {item.melebihiAmbang50 ? (
              <AlertTriangle className="size-4 text-rose-600" />
            ) : hasFlag ? (
              <Info className="size-4 text-amber-600" />
            ) : (
              <CheckCircle2 className="size-4 text-emerald-600" />
            )}
          </div>
        )
      },
      className: "w-16 text-center",
    },
    {
      header: "Aksi",
      cell: (item) => (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-primary gap-1"
            onClick={() => {
              setSelectedPegawai(item)
              setIsDrawerOpen(true)
            }}
          >
            <Eye className="size-3.5" /> Rincian
          </Button>
        </div>
      ),
    },
  ]

  const validationCards: { key: ValidationFilterKey; label: string; count: number }[] = [
    { key: "ketidakhadiranLebih50", label: "Ketidakhadiran > 50%", count: flagCounts.ketidakhadiranLebih50 },
    { key: "hukumanDisiplinAktif", label: "Hukuman Disiplin Aktif", count: flagCounts.hukumanDisiplinAktif },
    { key: "jabatanBerubah", label: "Jabatan / Grade Berubah", count: flagCounts.jabatanBerubah },
    { key: "tidakMemenuhiSyaratBayar", label: "Tidak Memenuhi Syarat Bayar", count: flagCounts.tidakMemenuhiSyaratBayar },
    { key: "dikoreksiBendahara", label: "Data Dikoreksi Bendahara", count: flagCounts.dikoreksiBendahara },
  ]

  return (
    <div className="space-y-6">
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div>
            <Button
              variant="ghost"
              size="sm"
              className="px-0 text-xs gap-1.5"
              onClick={() => navigate("/upt-remunerasi/hitung")}
            >
              <ArrowLeft className="size-4" /> Kembali ke Daftar Pengajuan
            </Button>
          </div>

      <PageHeader
        title={
          <div className="flex flex-wrap items-center gap-3">
            <span>{pengajuan.unit}</span>
            <StatusBadge status={status} />
          </div>
        }
        subtitle={`Kode: ${pengajuan.id || pengajuan.nomor} • Periode: ${pengajuan.periode} • Unit: ${pengajuan.unit}`}
        actions={
          isReadyToProcess ? (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                disabled={!isCalculated}
                className="gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white"
                onClick={() => setIsConfirmTetapkanOpen(true)}
              >
                <CheckCircle2 className="size-4" /> Sahkan Bruto &amp; Terbitkan Amprah
              </Button>
            </div>
          ) : isAlreadyFinal ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => navigate(`/upt-remunerasi/hitung/${encodeURIComponent(decodedId)}/lembar-verifikasi`)}
              >
                <FileText className="size-4" /> Lembar Verifikasi Resmi
              </Button>
              <Badge variant="outline" className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-800 px-3 py-1">
                <Lock className="size-3.5" /> Disahkan UPT
              </Badge>
            </div>
          ) : undefined
        }
      />

      <Stepper
        steps={["Diajukan", "Terverifikasi", "Disahkan UPT", "Amprah Tersedia"]}
        currentStep={currentStep}
      />

      {hitungError && (
        <WarningBanner variant="error" title="Perhitungan Gagal">
          {hitungError} Tidak ada perubahan yang disimpan.
        </WarningBanner>
      )}

      {isAlreadyFinal && (
        <WarningBanner variant="info" title="Pengajuan disahkan; slip bruto & amprah terbit otomatis">
          Pengajuan P1 Bruto telah disahkan secara final. Lembar Verifikasi, Amprah, dan Slip P1 Bruto pegawai unit{" "}
          <strong>{pengajuan.unit}</strong> telah diterbitkan otomatis dan data kini bersifat hanya-baca.
        </WarningBanner>
      )}

      {isReadyToProcess && isCalculated && (
        <WarningBanner variant="warning" title="Mode Pratinjau Pengesahan Bruto">
          Verifikasi UPT Remunerasi mencakup sampai nilai <strong>Bruto (P1 Setelah Potongan)</strong>. Klik{" "}
          <strong>Sahkan Bruto &amp; Terbitkan Lembar Verifikasi</strong> untuk menerbitkan Lembar Verifikasi Resmi
          dan Slip P1 Bruto pegawai (pajak PPh 21 &amp; Netto final diproses BPP di SAKU).
        </WarningBanner>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-[11px] text-muted-foreground">Total P1 Gross</p>
          <p className="mt-1 text-base font-bold text-foreground">{rupiah(totals.gross)}</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-[11px] text-muted-foreground">Total Potongan</p>
          <p className="mt-1 text-base font-bold text-rose-700">{rupiah(totals.potongan)}</p>
        </div>
        <div className="rounded-xl border bg-emerald-50/50 border-emerald-200 p-4">
          <p className="text-[11px] text-emerald-800 font-medium">Jumlah Bruto (Terverifikasi UPT)</p>
          <p className="mt-1 text-base font-bold text-emerald-700">{rupiah(totals.setelahPotongan)}</p>
        </div>
        <div className="rounded-xl border bg-amber-50/40 border-amber-200 p-4">
          <p className="text-[11px] text-amber-800 font-medium">Pajak PPh 21 &amp; Netto Final</p>
          <p className="mt-1 text-xs font-semibold text-amber-900">Dihitung oleh BPP di SAKU</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Ringkasan Validasi Otomatis (Klik untuk Menyaring Tabel)
          </h3>
          {activeFilter !== "semua" && (
            <Button
              variant="link"
              size="sm"
              className="h-6 p-0 text-xs"
              onClick={() => setActiveFilter("semua")}
            >
              Tampilkan Semua Pegawai
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {validationCards.map((card) => {
            const isSelected = activeFilter === card.key
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => setActiveFilter(isSelected ? "semua" : card.key)}
                className={`rounded-xl border p-3 text-left transition-all ${
                  isSelected
                    ? "border-primary bg-primary/10 ring-1 ring-primary"
                    : "bg-card hover:bg-muted/40"
                }`}
              >
                <p className="text-[11px] text-muted-foreground">{card.label}</p>
                <p className="mt-1 text-lg font-bold text-foreground">{card.count} Pegawai</p>
              </button>
            )
          })}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredPegawai}
        emptyText="Tidak ada pegawai pada kategori validasi ini."
      />

      <ConfirmDialog
        open={isConfirmTetapkanOpen}
        onOpenChange={setIsConfirmTetapkanOpen}
        title="Sahkan Pengajuan P1 (Bruto)"
        description="Hasil bruto menjadi final, serta Lembar Verifikasi, Slip P1 Bruto, dan Amprah resmi terbit otomatis."
        summary={
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Unit Kerja:</span>
              <span className="font-semibold">{pengajuan.unit}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Jumlah Bruto (Terverifikasi):</span>
              <span className="font-bold text-emerald-700">{rupiah(totals.setelahPotongan)}</span>
            </div>
            <p className="text-[11px] text-amber-700 pt-1">
              * PPh 21 &amp; Netto final diproses oleh Bendahara (BPP) unit di SAKU.
            </p>
          </div>
        }
        confirmText="Sahkan Bruto & Terbitkan Lembar Verifikasi"
        onConfirm={handleConfirmTetapkanNetto}
      />

      <DetailDrawer
        open={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title="Rincian Perhitungan Bruto P1"
        subtitle={selectedPegawai ? `${selectedPegawai.nama} • NIP ${selectedPegawai.nip}` : undefined}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setIsDrawerOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedPegawai && (
          <>
            {selectedPegawai.melebihiAmbang50 && (
              <WarningBanner variant="error" title="Melebihi Ambang Ketidakhadiran 50%">
                Ketidakhadiran mencapai <strong>{selectedPegawai.persenKetidakhadiran}%</strong> (&gt;50%). Sesuai
                ketentuan, Bruto P1 ditetapkan <strong>Rp 0</strong>.
              </WarningBanner>
            )}

            <DrawerSummaryCard
              items={[
                { label: "Nama Pegawai", value: selectedPegawai.nama },
                { label: "NIP", value: selectedPegawai.nip, mono: true },
                { label: "Jabatan & Grade", value: `Grade ${selectedPegawai.grade} (${selectedPegawai.jabatan})` },
                { label: "Status Kepegawaian", value: `${selectedPegawai.statusKepegawaian} (${selectedPegawai.pengaliStatus}%)` },
              ]}
              totalLabel="Jumlah Bruto P1"
              totalValue={rupiah(selectedPegawai.p1SetelahPotongan)}
            />

            <DrawerSection title="Tahapan Perhitungan Bruto P1">
              <div className="space-y-3 text-sm">
                <div className="rounded-xl border p-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">1. P1 Gross</p>
                    <p className="text-xs text-muted-foreground">Grade {selectedPegawai.grade} ({selectedPegawai.jabatan})</p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">{rupiah(selectedPegawai.p1Gross)}</span>
                </div>

                <div className="rounded-xl border p-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">2. Pengali Status Kepegawaian</p>
                    <p className="text-xs text-muted-foreground">Status: {selectedPegawai.statusKepegawaian}</p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">{selectedPegawai.pengaliStatus}%</span>
                </div>

                <div className="rounded-xl border p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-semibold text-foreground">3. Total Potongan</span>
                    <span className="shrink-0 font-semibold tabular-nums text-rose-700">
                      - {rupiah(selectedPegawai.totalPotongan)}
                    </span>
                  </div>
                  <div className="border-t pt-2.5 space-y-1.5 text-xs">
                    <p className="font-medium text-muted-foreground">Rincian Kehadiran (TL/PSW &amp; Ketidakhadiran):</p>
                    {selectedPegawai.rincianKehadiran.length > 0 ? (
                      selectedPegawai.rincianKehadiran.map((rk, i) => (
                        <div key={i} className="flex justify-between gap-3 text-muted-foreground">
                          <span>• {rk.jenis} ({rk.jumlah}) [{rk.persenPotongan}%]</span>
                          <span className="shrink-0 tabular-nums">{rupiah(rk.nominal)}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-muted-foreground italic">• Tidak ada potongan kehadiran</p>
                    )}
                    <p className="font-medium text-muted-foreground pt-1">Hukuman Disiplin:</p>
                    <div className="flex justify-between gap-3 text-muted-foreground">
                      <span>• {selectedPegawai.rincianHukdis}</span>
                      <span className="shrink-0 tabular-nums">{rupiah(selectedPegawai.potonganHukdis)}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border p-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">4. Cek Ambang 50%</p>
                    <p className="text-xs text-muted-foreground">Ketidakhadiran: {selectedPegawai.persenKetidakhadiran}%</p>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      selectedPegawai.melebihiAmbang50
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }
                  >
                    {selectedPegawai.melebihiAmbang50 ? "Melebihi (>50%)" : "Memenuhi Syarat"}
                  </Badge>
                </div>

                <div className="rounded-xl border bg-emerald-50/50 border-emerald-200 p-3.5 flex items-center justify-between gap-4">
                  <span className="font-semibold text-emerald-900">5. Jumlah Bruto P1 (Setelah Potongan)</span>
                  <span className="shrink-0 font-bold tabular-nums text-emerald-700">{rupiah(selectedPegawai.p1SetelahPotongan)}</span>
                </div>
              </div>
            </DrawerSection>
          </>
        )}
      </DetailDrawer>
        </>
      )}
    </div>
  )
}
