import { useState, useMemo, useEffect } from "react"
import { useNavigate, useParams } from "react-router-dom"
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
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
  FormDialog,
  DetailDrawer,
  DrawerSection,
  DrawerSummaryCard,
  RupiahText,
  DataTable,
  type ColumnDef,
} from "./components"
import {
  type PegawaiHitungP1Item,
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

const BADGE_ROSE = "border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
const BADGE_AMBER = "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
const BADGE_SKY = "border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300"
const BADGE_EMERALD = "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"

/** Badge teks status kepegawaian khusus & kondisi perhitungan untuk kolom Status & Keterangan. */
function badgeKeterangan(item: PegawaiHitungP1Item): { label: string; className: string }[] {
  const badges: { label: string; className: string }[] = []
  const pengali = Number(item.pengaliStatus ?? 100)
  if (pengali !== 100) {
    const nama = pengali === 60 ? "Tugas Belajar" : item.statusKepegawaian || "Status Khusus"
    badges.push({ label: `${nama} ${pengali}%`, className: pengali === 0 ? BADGE_ROSE : BADGE_SKY })
  }
  if (item.flags.hukumanDisiplinAktif) badges.push({ label: "Hukdis", className: BADGE_ROSE })
  if (item.melebihiAmbang50 || item.flags.ketidakhadiranLebih50) {
    badges.push({ label: "Ketidakhadiran >50%", className: BADGE_ROSE })
  }
  if (item.flags.tidakMemenuhiSyaratBayar && !item.melebihiAmbang50) {
    badges.push({ label: "Tidak Memenuhi Syarat Bayar", className: BADGE_ROSE })
  }
  if (item.flags.jabatanBerubah) badges.push({ label: "Jabatan Berubah", className: BADGE_AMBER })
  if (item.flags.dikoreksiBendahara) badges.push({ label: "Dikoreksi", className: BADGE_AMBER })
  if (badges.length === 0) badges.push({ label: "Normal", className: BADGE_EMERALD })
  return badges
}

export default function PengesahanP1DetailPage() {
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

  const [pegawaiList, setPegawaiList] = useState<PegawaiHitungP1Item[]>([])
  const [activeFilter, setActiveFilter] = useState<ValidationFilterKey>("semua")

  const [selectedPegawai, setSelectedPegawai] = useState<PegawaiHitungP1Item | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)

  const [isConfirmTetapkanOpen, setIsConfirmTetapkanOpen] = useState(false)
  const [menyahkan, setMenyahkan] = useState(false)

  // Fetch detail data from API
  useEffect(() => {
    const fetchDetail = async () => {
      try {
        setLoading(true)
        const response = await uptRemunerasiService.getPengesahanDetail(decodedId)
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
            melebihiAmbang50: p.melebihi_ambang_50 || false,
            catatan: p.catatan || "",
            flags: {
              ketidakhadiranLebih50: p.flags?.ketidakhadiran_lebih_50 || false,
              hukumanDisiplinAktif: p.flags?.hukuman_disiplin_aktif || false,
              jabatanBerubah: p.flags?.jabatan_berubah || false,
              tidakMemenuhiSyaratBayar: p.flags?.tidak_memenuhi_syarat_bayar || false,
              dikoreksiBendahara: p.flags?.dikoreksi_bendahara || false,
            },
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
    return { gross, potongan, setelahPotongan }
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
    return (
      <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
        Pengajuan tidak ditemukan di database.
      </div>
    )
  }

  const currentStep =
    status === "amprah_tersedia" || status === "selesai" || status === "disetujui"
      ? 4
      : status === "netto_ditetapkan" || status === "disahkan"
      ? 3
      : status === "terverifikasi" || status === "diverifikasi"
      ? 2
      : 1

  const pegawaiTanpaBruto = pegawaiList.filter((p) => !(p.p1Gross > 0))
  const siapDisusun = isReadyToProcess && pegawaiList.length > 0 && pegawaiTanpaBruto.length === 0

  const handleConfirmSahkan = async () => {
    try {
      setMenyahkan(true)
      const response = await uptRemunerasiService.sahkanPengajuan(decodedId, {
        catatan: "P1 Bruto disahkan oleh UPT Remunerasi"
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
      setMenyahkan(false)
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
      cell: (item) => <RupiahText value={item.potonganKehadiran} className="text-xs text-rose-700 dark:text-rose-300" />,
    },
    {
      header: "Pot. Hukdis",
      cell: (item) => <RupiahText value={item.potonganHukdis} className="text-xs text-rose-700 dark:text-rose-300" />,
    },
    {
      header: "Jumlah Bruto P1",
      cell: (item) => (
        <RupiahText
          value={item.p1SetelahPotongan}
          className={`text-xs font-bold ${item.melebihiAmbang50 ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-300"}`}
        />
      ),
    },
    {
      header: "Status & Keterangan",
      cell: (item) => {
        const badges = badgeKeterangan(item)
        return (
          <div className="flex max-w-[220px] flex-col gap-1">
            <div className="flex flex-wrap gap-1">
              {badges.map((b) => (
                <Badge key={b.label} variant="outline" className={`whitespace-nowrap text-[10px] font-medium ${b.className}`}>
                  {b.label}
                </Badge>
              ))}
            </div>
            {item.catatan && (
              <p className="line-clamp-2 text-[10px] text-muted-foreground" title={item.catatan}>
                {item.catatan}
              </p>
            )}
          </div>
        )
      },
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
                disabled={pegawaiList.length === 0}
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
              <Badge variant="outline" className="gap-1.5 border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 px-3 py-1">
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

      {isAlreadyFinal && (
        <WarningBanner variant="info" title="Pengajuan disahkan; slip bruto & amprah terbit otomatis">
          Pengajuan P1 Bruto telah disahkan secara final. Lembar Verifikasi, Amprah, dan Slip P1 Bruto pegawai unit{" "}
          <strong>{pengajuan.unit}</strong> telah diterbitkan otomatis dan data kini bersifat hanya-baca.
        </WarningBanner>
      )}

      {isReadyToProcess && isCalculated && (
        <WarningBanner variant="warning" title="Mode Pratinjau Pengesahan Bruto">
          Verifikasi UPT Remunerasi mencakup sampai nilai <strong>Bruto (P1 Setelah Potongan)</strong>. Klik{" "}
          <strong>Sahkan Bruto &amp; Terbitkan Amprah</strong>, periksa kesiapan di modal Susun Amprah, lalu sahkan untuk menerbitkan Amprah, Lembar Verifikasi Resmi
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
          <p className="mt-1 text-base font-bold text-rose-700 dark:text-rose-300">{rupiah(totals.potongan)}</p>
        </div>
        <div className="rounded-xl border bg-emerald-50/50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 p-4">
          <p className="text-[11px] text-emerald-800 dark:text-emerald-200 font-medium">Jumlah Bruto (Terverifikasi UPT)</p>
          <p className="mt-1 text-base font-bold text-emerald-700 dark:text-emerald-300">{rupiah(totals.setelahPotongan)}</p>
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

      <FormDialog
        open={isConfirmTetapkanOpen}
        onOpenChange={setIsConfirmTetapkanOpen}
        title="Susun Amprah Pembayaran P1"
        description="Periksa kesiapan P1 Bruto unit. Saat disahkan, Amprah, Lembar Verifikasi, dan Slip P1 Bruto terbit otomatis."
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsConfirmTetapkanOpen(false)} disabled={menyahkan}>
              Batal
            </Button>
            <Button
              size="sm"
              className="bg-emerald-700 text-white hover:bg-emerald-800"
              disabled={!siapDisusun || menyahkan}
              onClick={handleConfirmSahkan}
            >
              {menyahkan ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" /> Mengesahkan...
                </>
              ) : (
                "Sahkan & Susun Amprah"
              )}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <p className="font-semibold text-foreground">Unit Kerja</p>
              <p className="mt-1 rounded-md border bg-muted/30 px-3 py-2">{pengajuan.unit}</p>
            </div>
            <div>
              <p className="font-semibold text-foreground">Periode</p>
              <p className="mt-1 rounded-md border bg-muted/30 px-3 py-2">{pengajuan.periode}</p>
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border p-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Jumlah pegawai</span>
              <span className="font-semibold">{pegawaiList.length} orang</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total P1 Gross</span>
              <span className="font-semibold">{rupiah(totals.gross)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total potongan</span>
              <span className="font-semibold text-rose-700 dark:text-rose-300">− {rupiah(totals.potongan)}</span>
            </div>
            <div className="flex justify-between border-t pt-1.5">
              <span className="font-semibold">Jumlah Bruto (nilai amprah)</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-300">{rupiah(totals.setelahPotongan)}</span>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border bg-muted/20 p-4">
            <h4 className="font-semibold text-foreground">Panel Kesiapan Bruto</h4>
            {siapDisusun ? (
              <ul className="space-y-1.5 text-emerald-800 dark:text-emerald-200">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" /> Pengajuan sudah diverifikasi Verifikator
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" /> Seluruh {pegawaiList.length} pegawai memiliki nilai P1 Bruto
                </li>
              </ul>
            ) : (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="size-4 shrink-0" /> Belum memenuhi syarat penyusunan amprah:
                </p>
                <div className="space-y-1 rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-800/60 dark:bg-rose-950/30">
                  {pegawaiList.length === 0 ? (
                    <p className="text-[11px] text-rose-800 dark:text-rose-200">Belum ada pegawai pada pengajuan ini.</p>
                  ) : (
                    pegawaiTanpaBruto.map((p) => (
                      <div key={p.id} className="flex justify-between gap-2 text-[11px] text-rose-800 dark:text-rose-200">
                        <span>
                          {p.nama} ({p.nip})
                        </span>
                        <span className="font-medium">Nilai P1 Gross belum tersedia</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
            {flagCounts.tidakMemenuhiSyaratBayar > 0 && (
              <p className="flex items-start gap-1.5 text-amber-800 dark:text-amber-200">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                {flagCounts.tidakMemenuhiSyaratBayar} pegawai tidak memenuhi syarat bayar dan masuk amprah dengan nilai Rp 0.
              </p>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200">
            <Info className="mt-0.5 size-4 shrink-0" />
            <span>
              Setelah disahkan, nilai bruto menjadi final (hanya-baca). Amprah per unit tersusun otomatis dan dapat dibuka di menu{" "}
              <strong>Amprah &amp; Lembar Verifikasi</strong>.
            </span>
          </div>
        </div>
      </FormDialog>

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
                    <span className="shrink-0 font-semibold tabular-nums text-rose-700 dark:text-rose-300">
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
                        ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60"
                        : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                    }
                  >
                    {selectedPegawai.melebihiAmbang50 ? "Melebihi (>50%)" : "Memenuhi Syarat"}
                  </Badge>
                </div>

                <div className="rounded-xl border bg-emerald-50/50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 p-3.5 flex items-center justify-between gap-4">
                  <span className="font-semibold text-emerald-900 dark:text-emerald-200">5. Jumlah Bruto P1 (Setelah Potongan)</span>
                  <span className="shrink-0 font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{rupiah(selectedPegawai.p1SetelahPotongan)}</span>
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
