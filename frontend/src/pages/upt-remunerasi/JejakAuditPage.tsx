import { useState, useMemo, useEffect } from "react"
import {
  Lock,
  Search,
  Eye,
  Download,
  AlertCircle,
  ShieldCheck,
  Loader2,
} from "lucide-react"
import { toast } from "sonner"
import {
  PageHeader,
  DataTable,
  DetailDrawer,
  DrawerSection,
  DrawerSummaryCard,
  Button,
  Input,
  type ColumnDef,
} from "./components"
import type { JejakAuditItem } from "@/types/upt"
import { Badge } from "@/components/ui/badge"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"

/** Warna badge berdasarkan jenis tindakan pada teks aksi asli */
function aksiBadgeStyle(aksi: string): string {
  const a = aksi.toLowerCase()
  if (/(mengembalikan|menolak|batalkan|nonaktifkan|pencabutan|kunci periode)/.test(a))
    return "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60"
  if (/(verifikasi|menyetujui|selesaikan)/.test(a))
    return "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60"
  if (/(penetapan|pengesahan|penerbitan|penyusunan)/.test(a))
    return "bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-200 border-purple-200 dark:border-purple-800/60"
  if (/(ajukan|mengajukan|impor|unggah)/.test(a))
    return "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60"
  if (/(penugasan|hak akses|peran|akun)/.test(a))
    return "bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-800/60"
  if (/(tambah|pembuatan|catat|aktifkan)/.test(a))
    return "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
  return "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800/60"
}

const csvCell = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`

export default function JejakAuditUPTPage() {
  const [loading, setLoading] = useState(true)
  const [auditData, setAuditData] = useState<JejakAuditItem[]>([])
  const [search, setSearch] = useState("")
  const [tanggalAwal, setTanggalAwal] = useState("")
  const [tanggalAkhir, setTanggalAkhir] = useState("")
  const [aksiFilter, setAksiFilter] = useState("semua")
  const [pelakuFilter, setPelakuFilter] = useState("semua")
  const [unitFilter, setUnitFilter] = useState("semua")
  const [peranFilter, setPeranFilter] = useState("semua")

  const [selectedAudit, setSelectedAudit] = useState<JejakAuditItem | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)

  useEffect(() => {
    loadAuditLogs()
  }, [])

  const loadAuditLogs = async () => {
    try {
      setLoading(true)
      const res = await uptRemunerasiService.getAuditLogs()
      
      // Map API response to component format
      const mapped: JejakAuditItem[] = (res.data || []).map((item: any) => ({
        id: item.id.toString(),
        waktu: item.waktu || item.created_at || "-",
        pelaku: item.pelaku || item.aktor || "Sistem",
        peran: item.peran || "Unknown",
        unit: item.unit || "N/A",
        aksi: item.aksi || "-",
        objek: item.objek || item.objek_type || "-",
        detail: item.alasan && item.alasan !== "-" ? item.alasan : "-",
        alasan: item.alasan && item.alasan !== "-" ? item.alasan : undefined,
        perubahan: item.perubahan || [],
        tanggal: item.tanggal || item.created_at?.split(" ")[0] || "",
      }))
      
      setAuditData(mapped)
    } catch (error: any) {
      console.error("Error loading audit logs:", error)
      toast.error("Gagal memuat jejak audit")
      // Fallback to empty data
      setAuditData([])
    } finally {
      setLoading(false)
    }
  }

  const aksiOptions = useMemo(() => Array.from(new Set(auditData.map((a) => a.aksi))).sort(), [auditData])
  const pelakuOptions = useMemo(() => Array.from(new Set(auditData.map((a) => a.pelaku))), [auditData])
  const peranOptions = useMemo(() => Array.from(new Set(auditData.map((a) => a.peran))), [auditData])
  const unitOptions = useMemo(() => Array.from(new Set(auditData.map((a) => a.unit))), [auditData])

  const isDateRangeInvalid = Boolean(tanggalAwal && tanggalAkhir && tanggalAkhir < tanggalAwal)

  const filteredData = useMemo(() => {
    if (isDateRangeInvalid) return []

    return auditData.filter((item) => {
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        item.pelaku.toLowerCase().includes(q) ||
        item.objek.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        (item.alasan?.toLowerCase().includes(q) ?? false)

      const matchAksi = aksiFilter === "semua" || item.aksi === aksiFilter
      const matchPelaku = pelakuFilter === "semua" || item.pelaku === pelakuFilter
      const matchUnit = unitFilter === "semua" || item.unit === unitFilter
      const matchPeran = peranFilter === "semua" || item.peran === peranFilter

      const matchStart = !tanggalAwal || item.tanggal >= tanggalAwal
      const matchEnd = !tanggalAkhir || item.tanggal <= tanggalAkhir

      return (
        matchSearch &&
        matchAksi &&
        matchPelaku &&
        matchUnit &&
        matchPeran &&
        matchStart &&
        matchEnd
      )
    })
  }, [
    search,
    tanggalAwal,
    tanggalAkhir,
    aksiFilter,
    pelakuFilter,
    unitFilter,
    peranFilter,
    isDateRangeInvalid,
    auditData,
  ])

  const hasActiveFilters =
    Boolean(search) ||
    Boolean(tanggalAwal) ||
    Boolean(tanggalAkhir) ||
    aksiFilter !== "semua" ||
    pelakuFilter !== "semua" ||
    unitFilter !== "semua" ||
    peranFilter !== "semua"

  const resetFilters = () => {
    setSearch("")
    setTanggalAwal("")
    setTanggalAkhir("")
    setAksiFilter("semua")
    setPelakuFilter("semua")
    setUnitFilter("semua")
    setPeranFilter("semua")
  }

  const eksporCsv = () => {
    const header = ["Waktu", "Pelaku", "Peran", "Unit", "Aksi", "Objek", "Perubahan", "Alasan"]
    const baris = filteredData.map((a) => [
      a.waktu,
      a.pelaku,
      a.peran,
      a.unit,
      a.aksi,
      a.objek,
      (a.perubahan || []).map((p) => `${p.label || p.field}: ${p.sebelum} -> ${p.sesudah}`).join("; "),
      a.alasan || "",
    ])
    const csv = [header, ...baris].map((r) => r.map(csvCell).join(",")).join("\r\n")
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `jejak-audit-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success(`${filteredData.length} catatan jejak audit diekspor ke CSV.`)
  }

  const columns: ColumnDef<JejakAuditItem>[] = [
    {
      header: "Waktu",
      accessorKey: "waktu",
      className: "text-xs text-muted-foreground whitespace-nowrap w-40",
    },
    {
      header: "Pelaku",
      cell: (item) => (
        <div>
          <span className="font-semibold text-foreground text-xs">{item.pelaku}</span>
          <p className="text-[11px] text-muted-foreground md:hidden">{item.peran}</p>
        </div>
      ),
    },
    {
      header: "Peran",
      cell: (item) => (
        <span className="text-xs text-muted-foreground">{item.peran}</span>
      ),
    },
    {
      header: "Unit",
      cell: (item) => (
        <span className="text-xs text-muted-foreground">{item.unit}</span>
      ),
    },
    {
      header: "Aksi",
      cell: (item) => (
        <Badge
          variant="outline"
          className={`h-auto max-w-72 whitespace-normal rounded-md px-2.5 py-1 text-left text-[11px] font-medium leading-snug ${aksiBadgeStyle(item.aksi)}`}
        >
          {item.aksi}
        </Badge>
      ),
      className: "min-w-64",
    },
    {
      header: "Objek",
      cell: (item) => (
        <div>
          <span className="font-mono text-xs font-medium text-foreground">{item.objek}</span>
          <p className="text-[11px] text-muted-foreground line-clamp-1">{item.detail}</p>
        </div>
      ),
    },
    {
      header: "Detail",
      cell: (item) => (
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2.5 text-xs gap-1.5"
          onClick={() => {
            setSelectedAudit(item)
            setIsDrawerOpen(true)
          }}
        >
          <Eye className="size-3.5" /> Lihat Perubahan
        </Button>
      ),
      className: "w-36 text-right",
    },
  ]

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <div className="flex flex-wrap items-center gap-2.5">
            <span>Jejak Audit Sistem</span>
            <Badge
              variant="outline"
              className="gap-1 border-slate-300 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200 text-xs font-medium"
            >
              <Lock className="size-3" /> Catatan tidak dapat diubah
            </Badge>
          </div>
        }
        subtitle="Log aktivitas dan perubahan data seluruh pengguna pada sistem remunerasi P1 Universitas Andalas."
        actions={
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={eksporCsv}
            disabled={filteredData.length === 0}
          >
            <Download className="size-4" /> Ekspor Audit (CSV)
          </Button>
        }
      />

      <div className="rounded-xl border bg-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Cari teks: pelaku, objek, detail, atau alasan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <div>
            <div className="relative">
              <Input
                type="date"
                aria-label="Tanggal Awal"
                value={tanggalAwal}
                onChange={(e) => setTanggalAwal(e.target.value)}
                className={`h-9 text-xs ${isDateRangeInvalid ? "border-rose-500" : ""}`}
                title="Tanggal Awal"
              />
            </div>
          </div>

          <div>
            <div className="relative">
              <Input
                type="date"
                aria-label="Tanggal Akhir"
                value={tanggalAkhir}
                onChange={(e) => setTanggalAkhir(e.target.value)}
                className={`h-9 text-xs ${isDateRangeInvalid ? "border-rose-500" : ""}`}
                title="Tanggal Akhir"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={aksiFilter}
            onChange={(e) => setAksiFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-1 focus:ring-ring"
          >
            <option value="semua">Semua Aksi</option>
            {aksiOptions.map((aksi) => (
              <option key={aksi} value={aksi}>
                {aksi}
              </option>
            ))}
          </select>

          <select
            value={pelakuFilter}
            onChange={(e) => setPelakuFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-1 focus:ring-ring"
          >
            <option value="semua">Semua Pelaku</option>
            {pelakuOptions.map((pelaku) => (
              <option key={pelaku} value={pelaku}>
                {pelaku}
              </option>
            ))}
          </select>

          <select
            value={peranFilter}
            onChange={(e) => setPeranFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-1 focus:ring-ring"
          >
            <option value="semua">Semua Peran</option>
            {peranOptions.map((peran) => (
              <option key={peran} value={peran}>
                {peran}
              </option>
            ))}
          </select>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs focus:ring-1 focus:ring-ring"
          >
            <option value="semua">Semua Unit Kerja</option>
            {unitOptions.map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </select>
        </div>

        {isDateRangeInvalid && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-medium">
            <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>Rentang tanggal tidak valid</span>
          </div>
        )}

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-1 border-t text-xs text-muted-foreground">
            <span>Menampilkan {filteredData.length} dari {auditData.length} catatan audit</span>
            <Button
              variant="link"
              size="sm"
              className="h-6 p-0 text-xs text-primary"
              onClick={resetFilters}
            >
              Reset Filter
            </Button>
          </div>
        )}
      </div>

      <DataTable
        columns={columns}
        data={filteredData}
        pageSize={6}
        emptyText="Tidak ada catatan yang sesuai."
      />

      <DetailDrawer
        open={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title="Detail Perubahan Audit"
        subtitle={selectedAudit ? `Catatan audit ${selectedAudit.id} • Hanya-baca` : undefined}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setIsDrawerOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedAudit && (
          <>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-border bg-slate-50 dark:bg-muted/40 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200">
              <ShieldCheck className="size-4 shrink-0 text-slate-600 dark:text-slate-300" />
              <span>Catatan audit bersifat permanen dan tidak dapat diubah atau dihapus.</span>
            </div>

            <DrawerSummaryCard
              items={[
                { label: "Pelaku", value: `${selectedAudit.pelaku} (${selectedAudit.peran})` },
                { label: "Unit Kerja", value: selectedAudit.unit },
                { label: "Waktu", value: selectedAudit.waktu },
                {
                  label: "Aksi",
                  value: (
                    <Badge variant="outline" className={`whitespace-normal text-left text-xs ${aksiBadgeStyle(selectedAudit.aksi)}`}>
                      {selectedAudit.aksi}
                    </Badge>
                  ),
                },
                { label: "Objek", value: selectedAudit.objek, mono: true, fullWidth: true },
              ]}
            />

            {selectedAudit.alasan && (
              <DrawerSection title="Alasan / Catatan">
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/40 p-3.5 text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                  {selectedAudit.alasan}
                </div>
              </DrawerSection>
            )}

            <DrawerSection title="Perbandingan Nilai (Sebelum vs Sesudah)">
              {selectedAudit.perubahan && selectedAudit.perubahan.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 text-muted-foreground font-semibold">
                      <tr>
                        <th className="p-3 border-b">Atribut</th>
                        <th className="p-3 border-b border-l">Nilai Sebelum</th>
                        <th className="p-3 border-b border-l">Nilai Sesudah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {selectedAudit.perubahan.map((diff, idx) => {
                        const isDifferent = diff.berubah ?? diff.sebelum !== diff.sesudah
                        return (
                          <tr key={idx} className={isDifferent ? "bg-amber-50/40 dark:bg-amber-950/40" : ""}>
                            <td className="p-3 font-medium text-foreground">{diff.label || diff.field}</td>
                            <td
                              className={`p-3 border-l font-mono break-words ${
                                isDifferent
                                  ? "bg-rose-50/70 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 line-through decoration-rose-400/70"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {diff.sebelum}
                            </td>
                            <td
                              className={`p-3 border-l font-mono break-words ${
                                isDifferent
                                  ? "bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-semibold"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {diff.sesudah}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground italic">Tidak ada perubahan atribut data yang tercatat.</p>
              )}
            </DrawerSection>
          </>
        )}
      </DetailDrawer>
    </div>
  )
}
