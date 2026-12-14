import { useEffect, useState } from "react"
import {
  FileText,
  Download,
  Save,
  FileSignature,
  FileSpreadsheet,
  Building,
  Shield,
  Eye,
  Loader2,
} from "lucide-react"
import {
  PageHeader,
  DataTable,
  Button,
  Input,
  PrintPreview,
  Toast,
  type ColumnDef,
} from "./components"
import {
  dokumenConfigInitial,
  type PenandatanganConfig,
} from "@/types/upt"

type TemplateDokumenItem = {
  kode: string
  nama: string
  tipe: string
  revisi: string
  ukuran: string
  tanggal: string
}
import { Label } from "@/components/ui/label"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { getPeriodeSekarang, labelPencairan } from "@/lib/periode"

const PERIODE_BERJALAN = getPeriodeSekarang()

export default function DokumenTemplatePage() {
  const [config, setConfig] = useState<PenandatanganConfig>(dokumenConfigInitial)
  const [templates, setTemplates] = useState<TemplateDokumenItem[]>([])
  const [downloadingKode, setDownloadingKode] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<"penandatangan" | "template">("penandatangan")
  const [previewModalOpen, setPreviewModalOpen] = useState(false)
  const [memuat, setMemuat] = useState(true)
  const [menyimpan, setMenyimpan] = useState(false)

  useEffect(() => {
    uptRemunerasiService
      .getPengaturanDokumen()
      .then((res) => {
        if (res?.data) setConfig({ ...dokumenConfigInitial, ...res.data })
        if (Array.isArray(res?.templates)) setTemplates(res.templates)
      })
      .catch(() => Toast.error("Gagal memuat pengaturan dokumen."))
      .finally(() => setMemuat(false))
  }, [])

  const [sampleYear, sampleMonth] = PERIODE_BERJALAN.kode.split("-")
  const previewNomorRekap = (config.formatNomorRekap || "REKAP/P1/{TAHUN}/{BULAN}/{URUT}")
    .replace("{TAHUN}", sampleYear)
    .replace("{BULAN}", sampleMonth)
    .replace("{URUT}", "001")

  const handleSaveConfig = async () => {
    setMenyimpan(true)
    try {
      const res = await uptRemunerasiService.simpanPengaturanDokumen(config)
      if (res?.data) setConfig({ ...dokumenConfigInitial, ...res.data })
      Toast.success(res?.message || "Pengaturan penandatangan & format nomor dokumen berhasil disimpan!")
    } catch (error: unknown) {
      const pesan = (error as { response?: { data?: { message?: string } } })?.response?.data?.message
      Toast.error(pesan || "Gagal menyimpan pengaturan dokumen.")
    } finally {
      setMenyimpan(false)
    }
  }

  const handleDownloadTemplate = async (item: TemplateDokumenItem) => {
    setDownloadingKode(item.kode)
    try {
      const res = await uptRemunerasiService.unduhTemplateDokumen(item.kode)
      const disposition = res.headers?.["content-disposition"] as string | undefined
      const match = disposition?.match(/filename="?([^"]+)"?/)
      const fallbackExt =
        item.tipe.toLowerCase() === "xlsx"
          ? "xlsx"
          : item.tipe.toLowerCase() === "csv"
          ? "csv"
          : "pdf"
      const filename = match?.[1] || `${item.kode}.${fallbackExt}`

      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement("a")
      link.href = url
      link.setAttribute("download", filename)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      Toast.success(`Berhasil mengunduh ${item.nama}`)
    } catch {
      Toast.error(`Gagal mengunduh berkas ${item.nama}.`)
    } finally {
      setDownloadingKode(null)
    }
  }

  const columnsTemplate: ColumnDef<TemplateDokumenItem>[] = [
    { header: "Kode", accessorKey: "kode", className: "w-32 font-mono text-xs font-semibold" },
    {
      header: "Nama Dokumen / Regulasi",
      cell: (item) => (
        <div className="flex items-center gap-2">
          <FileText className="size-4 text-primary shrink-0" />
          <span className="font-semibold text-xs">{item.nama}</span>
        </div>
      ),
    },
    { header: "Format", accessorKey: "tipe", className: "w-20 font-semibold text-xs" },
    { header: "Versi", accessorKey: "revisi", className: "w-20 text-xs text-muted-foreground" },
    { header: "Ukuran", accessorKey: "ukuran", className: "w-24 text-xs text-muted-foreground" },
    { header: "Tanggal", accessorKey: "tanggal", className: "w-28 text-xs text-muted-foreground" },
    {
      header: "Aksi",
      cell: (item) => (
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs text-primary"
          disabled={downloadingKode === item.kode}
          onClick={() => handleDownloadTemplate(item)}
        >
          {downloadingKode === item.kode ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
          {downloadingKode === item.kode ? "Mengunduh..." : "Unduh"}
        </Button>
      ),
      className: "w-28 text-right",
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dokumen & Format Standar"
        subtitle="Pengaturan penandatangan resmi (Amprah, Lembar Verifikasi, Rekapitulasi), pola nomor rekap, dan berkas template standar."
        actions={
          activeTab === "penandatangan" ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => setPreviewModalOpen(true)}
              >
                <Eye className="size-3.5" /> Pratinjau Lembar TTD
              </Button>
              <Button size="sm" className="gap-1.5 text-xs" onClick={handleSaveConfig} disabled={memuat || menyimpan}>
                {menyimpan ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                {menyimpan ? "Menyimpan..." : "Simpan Pengaturan"}
              </Button>
            </div>
          ) : undefined
        }
      />

      <div className="flex border-b">
        <button
          onClick={() => setActiveTab("penandatangan")}
          className={`flex items-center gap-2 border-b-2 px-6 py-3 text-sm font-semibold transition-colors ${
            activeTab === "penandatangan"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileSignature className="size-4" />
          Penandatangan Resmi
        </button>
        <button
          onClick={() => setActiveTab("template")}
          className={`flex items-center gap-2 border-b-2 px-6 py-3 text-sm font-semibold transition-colors ${
            activeTab === "template"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileSpreadsheet className="size-4" />
          Berkas Master & Template Resmi ({templates.length})
        </button>
      </div>

      {activeTab === "penandatangan" && memuat && (
        <div className="flex min-h-[200px] items-center justify-center">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      )}

      {activeTab === "penandatangan" && !memuat && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border bg-card p-6 shadow-none space-y-4">
            <div className="flex items-center gap-2 border-b pb-3">
              <Shield className="size-5 text-primary" />
              <div>
                <h3 className="font-bold text-sm">Penandatangan 1: Kepala UPT Remunerasi</h3>
                <p className="text-xs text-muted-foreground">
                  Tercetak pada Amprah P1 Bruto, Lembar Verifikasi Resmi, dan Rekapitulasi P1.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Nama Lengkap &amp; Gelar *</Label>
                <Input
                  value={config.kepalaUpt.nama}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      kepalaUpt: { ...prev.kepalaUpt, nama: e.target.value },
                    }))
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">NIP *</Label>
                  <Input
                    value={config.kepalaUpt.nip}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        kepalaUpt: { ...prev.kepalaUpt, nip: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Kota Tanda Tangan *</Label>
                  <Input
                    value={config.kotaTandaTangan}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        kotaTandaTangan: e.target.value,
                      }))
                    }
                    placeholder="Padang"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Jabatan Naskah Dinas *</Label>
                <Input
                  value={config.kepalaUpt.jabatan}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      kepalaUpt: { ...prev.kepalaUpt, jabatan: e.target.value },
                    }))
                  }
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-card p-6 shadow-none space-y-4">
            <div className="flex items-center gap-2 border-b pb-3">
              <Building className="size-5 text-primary" />
              <div>
                <h3 className="font-bold text-sm">Penandatangan 2: Penanggung Jawab (Wakil Rektor II)</h3>
                <p className="text-xs text-muted-foreground">
                  Tercetak pada blok &ldquo;Menyetujui&rdquo; di cetakan Rekapitulasi P1 Universitas.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Nama Lengkap &amp; Gelar *</Label>
                <Input
                  value={config.penanggungJawab.nama}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      penanggungJawab: { ...prev.penanggungJawab, nama: e.target.value },
                    }))
                  }
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">NIP *</Label>
                <Input
                  value={config.penanggungJawab.nip}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      penanggungJawab: { ...prev.penanggungJawab, nip: e.target.value },
                    }))
                  }
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Jabatan Naskah Dinas *</Label>
                <Input
                  value={config.penanggungJawab.jabatan}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      penanggungJawab: { ...prev.penanggungJawab, jabatan: e.target.value },
                    }))
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "template" && (
        <div className="space-y-4">
          <DataTable columns={columnsTemplate} data={templates} />
        </div>
      )}

      <PrintPreview
        open={previewModalOpen}
        onOpenChange={setPreviewModalOpen}
        title="Pratinjau Format Tanda Tangan Rekapitulasi P1"
      >
        <div className="space-y-6 text-xs text-foreground">
          <div className="text-center space-y-1 border-b pb-4">
            <p className="font-bold text-sm uppercase">KEMENTERIAN PENDIDIKAN TINGGI, SAINS, DAN TEKNOLOGI</p>
            <p className="font-bold text-base uppercase">UNIVERSITAS ANDALAS</p>
            <p className="text-[11px] text-muted-foreground">
              Kampus Limau Manis, Padang 25163 • Laman: www.unand.ac.id
            </p>
            <p className="font-mono font-bold text-xs pt-2">REKAPITULASI REMUNERASI P1 PER UNIT KERJA</p>
            <p className="font-mono text-[11px] text-muted-foreground">Nomor: {previewNomorRekap}</p>
          </div>

          <p className="leading-relaxed">
            Telah diperiksa dan diverifikasi secara berjenjang oleh Unit Kerja dan Unit Pelaksana Teknis
            (UPT) Remunerasi Universitas Andalas untuk periode <strong>{PERIODE_BERJALAN.label}</strong> (pencairan {labelPencairan(PERIODE_BERJALAN.kode)}).
          </p>

          <div className="pt-8 grid grid-cols-2 gap-12 text-center">
            <div className="space-y-16">
              <p>
                Menyetujui,<br />
                <strong>{config.penanggungJawab.jabatan || "Wakil Rektor II (Bidang Keuangan & Umum)"}</strong>
              </p>
              <div>
                <p className="font-bold underline">{config.penanggungJawab.nama || "-"}</p>
                <p className="font-mono">NIP. {config.penanggungJawab.nip || "-"}</p>
              </div>
            </div>

            <div className="space-y-16">
              <p>
                {config.kotaTandaTangan || "Padang"}, {new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}<br />
                <strong>{config.kepalaUpt.jabatan || "Kepala UPT Remunerasi"}</strong>
              </p>
              <div>
                <p className="font-bold underline">{config.kepalaUpt.nama || "-"}</p>
                <p className="font-mono">NIP. {config.kepalaUpt.nip || "-"}</p>
              </div>
            </div>
          </div>
        </div>
      </PrintPreview>
    </div>
  )
}
