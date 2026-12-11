import { useEffect, useMemo, useState } from "react"
import { ArrowRight, CalendarClock, CheckCircle2, Clock, FileText, Forward, Loader2, Search, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { api } from "@/lib/api"
import { rupiah } from "@/lib/format"
import { olehPelaku, waktuPelaku } from "@/lib/pelaku"
import { bukaBerkas, pesanGalat, WARNA_STATUS_GRADE, type PengajuanGrade } from "@/lib/pengajuanGrade"
import { cn } from "@/lib/utils"

type Stats = { menunggu: number; diteruskan: number; ditolak: number }
type Aksi = { jenis: "teruskan" | "tolak"; item: PengajuanGrade } | null

const FILTER = [
  ["menunggu", "Menunggu Kepegawaian"],
  ["diteruskan", "Diteruskan ke PJ"],
  ["ditolak", "Ditolak Kepegawaian"],
  ["semua", "Semua"],
] as const

export default function PengajuanGradePegawaiPage() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<PengajuanGrade[]>([])
  const [stats, setStats] = useState<Stats>({ menunggu: 0, diteruskan: 0, ditolak: 0 })
  const [filter, setFilter] = useState<(typeof FILTER)[number][0]>("menunggu")
  const [cari, setCari] = useState("")
  const [aksi, setAksi] = useState<Aksi>(null)
  const [catatan, setCatatan] = useState("")
  const [dicocokkan, setDicocokkan] = useState(false)
  const [memproses, setMemproses] = useState(false)

  const muat = () =>
    api
      .get("/kepegawaian/pengajuan-grade")
      .then((res) => {
        setData(Array.isArray(res.data?.data) ? res.data.data : [])
        if (res.data?.stats) setStats(res.data.stats)
      })
      .catch((e) => toast.error(pesanGalat(e, "Gagal memuat pengajuan jabatan pegawai.")))
      .finally(() => setLoading(false))

  useEffect(() => {
    muat()
  }, [])

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase()
    return data
      .filter((p) =>
        filter === "semua"
          ? true
          : filter === "menunggu"
          ? p.status === "diajukan_pegawai"
          : filter === "ditolak"
          ? p.status === "ditolak_kepegawaian"
          : !["diajukan_pegawai", "ditolak_kepegawaian"].includes(p.status)
      )
      .filter((p) => !q || `${p.nama} ${p.nip} ${p.nomor_sk ?? ""}`.toLowerCase().includes(q))
  }, [data, filter, cari])

  const kerjakan = async () => {
    if (!aksi) return
    try {
      setMemproses(true)
      await api.post(`/kepegawaian/pengajuan-grade/${aksi.item.id}/${aksi.jenis}`, {
        catatan: catatan || undefined,
        dicocokkan: aksi.jenis === "teruskan" ? dicocokkan : undefined,
      })
      toast.success(aksi.jenis === "teruskan" ? "Pengajuan diteruskan ke PJ Unit." : "Pengajuan ditolak dan pegawai diberi tahu.")
      setAksi(null)
      setCatatan("")
      setDicocokkan(false)
      muat()
    } catch (e) {
      toast.error(pesanGalat(e, "Gagal memproses pengajuan."))
    } finally {
      setMemproses(false)
    }
  }

  const lihat = (p: PengajuanGrade, dokumenId: number) =>
    bukaBerkas(`/kepegawaian/pengajuan-grade/${p.id}/dokumen/${dokumenId}`).catch(() => toast.error("Berkas tidak dapat dibuka."))

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    )
  }

  const KARTU = [
    ["menunggu", "Menunggu Kepegawaian Unit", stats.menunggu, "Diajukan pegawai, perlu diperiksa", Clock],
    ["diteruskan", "Diteruskan ke PJ Unit", stats.diteruskan, "Diputuskan PJ Unit", CheckCircle2],
    ["ditolak", "Ditolak Kepegawaian Unit", stats.ditolak, "Dikembalikan ke pegawai", XCircle],
  ] as const

  return (
    <div className="space-y-5">
      <PageHeading
        title="Pengajuan Jabatan & Grade Pegawai"
        desc="Pegawai melaporkan kenaikan jabatan fungsional serta pengangkatan/berakhirnya jabatan pengelola. Cocokkan SK dengan SISTER (dosen) atau SIASN (tendik), lalu teruskan ke PJ Unit atau tolak dengan alasan."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {KARTU.map(([kunci, judul, nilai, sub, Icon]) => (
          <button
            key={kunci}
            type="button"
            onClick={() => setFilter(kunci)}
            className={cn("rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/30", filter === kunci && "border-primary ring-1 ring-primary")}
          >
            <div className="flex items-start justify-between">
              <p className="text-xs font-medium text-muted-foreground">{judul}</p>
              <Icon className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-2 text-2xl font-bold">{nilai}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>
          </button>
        ))}
      </div>

      <Panel className="space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {FILTER.map(([k, l]) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} className="h-8 text-xs" onClick={() => setFilter(k)}>
              {l}
            </Button>
          ))}
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, NIP, atau nomor SK..." className="h-9 pl-8 text-xs" />
          </div>
        </div>

        {tampil.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">Tidak ada pengajuan pada filter ini.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[56rem] text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Pegawai</th>
                  <th className="px-4 py-3 font-semibold">Perubahan Jabatan</th>
                  <th className="px-4 py-3 font-semibold">SK & TMT</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tampil.map((p) => (
                  <tr key={p.id} className="align-top hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{p.nama}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">{p.nip}</p>
                      <Badge variant="outline" className="mt-1 text-[10px]">{p.jenis_pegawai ?? "-"}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-primary">{p.jenis_label}</p>
                      <p>
                        {p.jabatan_lama ?? "-"} <span className="text-muted-foreground">({p.grade_lama ?? "-"})</span>
                      </p>
                      <p className="flex items-center gap-1 font-medium">
                        <ArrowRight className="size-3.5 text-emerald-600" /> {p.jabatan_baru ?? "-"} <span className="text-muted-foreground">({p.grade_baru ?? "-"})</span>
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {rupiah(p.nilai_lama)} → {rupiah(p.nilai_baru)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-[11px]">{p.nomor_sk ?? "-"}</p>
                      {p.nomor_pak && <p className="font-mono text-[10px] text-muted-foreground">PAK {p.nomor_pak}</p>}
                      <p className="text-[10px] text-muted-foreground">
                        {p.jenis === "berakhir_pengelola" ? "TMT berakhir" : "SPMT"} {p.tanggal_berlaku ?? "-"} · diajukan {waktuPelaku(p.diajukan_at)}
                      </p>
                      {p.berlaku_p1 && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-foreground">
                          <CalendarClock className="size-3" /> {p.berlaku_p1}
                        </p>
                      )}
                      <div className="mt-1 flex gap-3 text-[11px]">
                        {(
                          [
                            ["SK", p.dokumen_sk],
                            ["SPMT", p.dokumen_spmt],
                            ["PAK", p.dokumen_pak],
                          ] as const
                        ).map(
                          ([label, d]) =>
                            d && (
                              <button key={label} type="button" className="inline-flex items-center gap-1 font-medium text-primary hover:underline" onClick={() => lihat(p, d.id)}>
                                <FileText className="size-3" /> {label}
                              </button>
                            ),
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={cn("text-[10px]", WARNA_STATUS_GRADE[p.status])}>
                        {p.status_label}
                      </Badge>
                      {p.pelaku && <p className="mt-1 text-[10px] text-muted-foreground">{olehPelaku(p.pelaku, p.pelaku_at)}</p>}
                      {p.dicocokkan_sumber && <p className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-300">✓ Dicocokkan dengan {p.dicocokkan_sumber}</p>}
                      {p.catatan_kepegawaian && <p className="mt-1 max-w-56 text-[10px] text-muted-foreground">Catatan: {p.catatan_kepegawaian}</p>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.status === "diajukan_pegawai" ? (
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="outline" className="h-7 text-[11px] text-rose-600" onClick={() => setAksi({ jenis: "tolak", item: p })}>
                            <XCircle className="size-3.5" /> Tolak
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 text-[11px]"
                            onClick={() => {
                              setDicocokkan(false)
                              setAksi({ jenis: "teruskan", item: p })
                            }}
                          >
                            <Forward className="size-3.5" /> Teruskan ke PJ
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog open={!!aksi} onOpenChange={(o) => !o && setAksi(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{aksi?.jenis === "teruskan" ? "Teruskan ke PJ Unit" : "Tolak Pengajuan"}</DialogTitle>
            <DialogDescription>
              {aksi?.item.nama} · {aksi?.item.jenis_label} · {aksi?.item.jabatan_baru} ({aksi?.item.grade_baru}) · SK {aksi?.item.nomor_sk}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>{aksi?.jenis === "tolak" ? "Alasan penolakan (wajib)" : "Catatan untuk PJ Unit (opsional)"}</Label>
            <Textarea rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          </div>
          {aksi?.jenis === "teruskan" && (
            <label className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-xs">
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={dicocokkan} onChange={(e) => setDicocokkan(e.target.checked)} />
              <span>
                Saya sudah mencocokkan nomor SK, jabatan, dan tanggal dengan data di <strong>{aksi.item.sumber_resmi ?? "SISTER/SIASN"}</strong>.
              </span>
            </label>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAksi(null)}>
              Batal
            </Button>
            <Button
              variant={aksi?.jenis === "tolak" ? "destructive" : "default"}
              onClick={kerjakan}
              disabled={memproses || (aksi?.jenis === "tolak" && catatan.trim().length < 5) || (aksi?.jenis === "teruskan" && !dicocokkan)}
            >
              {memproses && <Loader2 className="size-4 animate-spin" />}
              {aksi?.jenis === "teruskan" ? "Teruskan" : "Tolak"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
