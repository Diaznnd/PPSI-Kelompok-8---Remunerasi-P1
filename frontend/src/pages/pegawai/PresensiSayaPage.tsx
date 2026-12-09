import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { CalendarCheck2, Info, Loader2, Lock, MessageSquare } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Field, PageHeading, Panel, PanelTitle } from "@/components/pegawai/shared"
import { pegawaiService } from "@/services/pegawaiService"

interface PresensiSayaItem {
  id: number
  periode: string
  periode_kode: string
  status_approval: string
  bisa_pengaduan: boolean
  alasan_penolakan?: string | null
  hari_kerja: number
  hadir: number
  tidak_hadir: number
  cuti_izin: number
  cuti_sakit: number
  cuti_tahunan: number
  izin: number
  tugas_kedinasan: number
  tl_total: number
  psw_total: number
  tl_detail?: number[]
  psw_detail?: number[]
  jenis?: string
  daily_cells?: Record<string, string> | null
  dikoreksi?: boolean
  alasan_koreksi?: string | null
}

export default function PresensiSayaPage() {
  const [items, setItems] = useState<PresensiSayaItem[]>([])
  const [selectedKode, setSelectedKode] = useState<string>("")
  const [viewMode, setViewMode] = useState<"ringkasan" | "harian">("ringkasan")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    pegawaiService
      .getPresensiSaya()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : []
        setItems(list)
        if (list.length > 0) {
          setSelectedKode(list[0].periode_kode)
        }
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }, [])

  const aktif = useMemo(
    () => items.find((x) => x.periode_kode === selectedKode) ?? items[0] ?? null,
    [items, selectedKode]
  )

  const isDosen = String(aktif?.jenis || "").toLowerCase() === "dosen"

  const statusBadge = (st: string) => {
    if (st === "disetujui") {
      return (
        <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
          Disetujui PJ Unit (Final)
        </Badge>
      )
    }
    if (st === "menunggu_approval" || st === "diajukan") {
      return (
        <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
          Menunggu ACC PJ Unit
        </Badge>
      )
    }
    if (st === "ditolak" || st === "dikembalikan") {
      return (
        <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-800">
          Ditolak PJ Unit (Perlu Perbaikan)
        </Badge>
      )
    }
    return (
      <Badge variant="outline" className="border-slate-200 bg-slate-100 text-slate-700">
        Draft (Belum Diajukan ke PJ Unit)
      </Badge>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Rekap Absensi Saya"
        desc="Pantau rekap kehadiran hasil impor Bidang Kepegawaian. Anda dapat mengajukan pengaduan absensi selama rekap belum disetujui PJ Unit."
        action={
          items.length > 0 ? (
            <Select value={aktif?.periode_kode || ""} onValueChange={setSelectedKode}>
              <SelectTrigger className="w-48 text-xs">
                <SelectValue placeholder="Pilih periode" />
              </SelectTrigger>
              <SelectContent>
                {items.map((x) => (
                  <SelectItem key={x.periode_kode} value={x.periode_kode}>
                    Periode {x.periode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : undefined
        }
      />

      {loading ? (
        <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-primary" />
          <p className="text-xs font-medium">Memuat data rekap absensi...</p>
        </Panel>
      ) : !aktif ? (
        <Panel className="flex flex-col items-center justify-center gap-2 py-14 text-center">
          <CalendarCheck2 className="size-8 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">Belum ada rekap absensi</p>
          <p className="max-w-md text-xs text-muted-foreground">
            Bidang Kepegawaian unit Anda belum mengimpor data rekap absensi untuk periode berjalan.
          </p>
        </Panel>
      ) : (
        <Panel className="space-y-5">
          <PanelTitle
            icon={CalendarCheck2}
            title={`Rekap Absensi Periode ${aktif.periode}`}
            desc="Data kehadiran sebagai dasar perhitungan P1 Bruto periode terkait"
            right={statusBadge(aktif.status_approval)}
          />

          {aktif.dikoreksi && aktif.alasan_koreksi && (
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-xs">
              <Info className="mt-0.5 size-4 shrink-0 text-slate-500" />
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Catatan Koreksi Kepegawaian:</span>{" "}
                {aktif.alasan_koreksi}
              </p>
            </div>
          )}

          {aktif.daily_cells && Object.keys(aktif.daily_cells).length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <p className="text-xs text-muted-foreground">
                {viewMode === "ringkasan"
                  ? "Ringkasan jumlah hari kerja, hadir, cuti/izin, dan TL/PSW."
                  : "Rincian status kehadiran per tanggal (termasuk jam IN/OUT untuk Tendik)."}
              </p>
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode("ringkasan")}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    viewMode === "ringkasan" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Ringkasan
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("harian")}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    viewMode === "harian" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Rincian Harian (Tanggal &amp; IN/OUT)
                </button>
              </div>
            </div>
          )}

          {viewMode === "harian" && aktif.daily_cells && Object.keys(aktif.daily_cells).length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7">
              {Object.entries(aktif.daily_cells).map(([tgl, val]) => {
                const text = String(val || "-").trim()
                const upper = text.toUpperCase()
                const isOff = upper.startsWith("OFF") || text === "-"
                const isAbsent = upper === "A"
                const isLeave = ["C", "I", "S"].includes(upper)
                const isTd = upper === "TD"
                return (
                  <div
                    key={tgl}
                    className={`rounded-lg border p-2 text-center text-[11px] ${
                      isOff
                        ? "border-border/60 bg-muted/30 text-muted-foreground"
                        : isAbsent
                        ? "border-rose-200 bg-rose-50/60 text-rose-800"
                        : isLeave
                        ? "border-amber-200 bg-amber-50/50 text-amber-900"
                        : isTd
                        ? "border-emerald-200 bg-emerald-50/50 text-emerald-900"
                        : "border-border bg-card text-foreground"
                    }`}
                  >
                    <p className="text-[10px] font-medium text-muted-foreground">
                      {tgl.replace(/\b([a-z])/g, (m) => m.toUpperCase())}
                    </p>
                    <p className="mt-1 whitespace-pre-line font-mono text-[10px] font-semibold leading-tight">
                      {text}
                    </p>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="grid gap-4 border-t pt-4 sm:grid-cols-3 lg:grid-cols-6">
              <Field label="Hari Kerja" value={`${aktif.hari_kerja} hari`} />
              <Field label="Hadir" value={`${aktif.hadir} hari`} />
              <Field label="Tidak Hadir (Alpa)" value={`${aktif.tidak_hadir} hari`} />
              <Field label="Cuti / Izin" value={`${aktif.cuti_izin} hari`} />
              <Field label="Tugas Kedinasan (TD)" value={`${aktif.tugas_kedinasan} hari`} />
              {!isDosen && (
                <>
                  <Field label="Terlambat (TL)" value={`${aktif.tl_total} hari`} />
                  <Field label="Pulang Cepat (PSW)" value={`${aktif.psw_total} hari`} />
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/25 px-4 py-3 text-xs">
            {aktif.bisa_pengaduan ? (
              <>
                <span className="text-muted-foreground">
                  Rekap absensi masih berstatus{" "}
                  <strong>{aktif.status_approval === "draft" ? "Draft" : "Belum Disetujui PJ Unit"}</strong>. Jika ada
                  ketidaksesuaian kehadiran atau bukti surat tugas/sakit/izin, silakan ajukan pengaduan sebelum disahkan PJ Unit.
                </span>
                <Button asChild size="sm" variant="outline" className="shrink-0 gap-1.5">
                  <Link
                    to={`/pegawai/pengaduan/baru?kategori=${encodeURIComponent("Kesalahan data presensi/absensi")}&periode=${encodeURIComponent(aktif.periode)}`}
                  >
                    <MessageSquare className="size-3.5" />
                    Ajukan Pengaduan Absensi
                  </Link>
                </Button>
              </>
            ) : (
              <span className="flex items-center gap-2 text-muted-foreground">
                <Lock className="size-3.5 shrink-0 text-emerald-700" />
                Rekap absensi periode ini telah disetujui Penanggung Jawab Unit (Final), sehingga pengaduan perubahan absensi sudah ditutup.
              </span>
            )}
          </div>
        </Panel>
      )}
    </div>
  )
}
