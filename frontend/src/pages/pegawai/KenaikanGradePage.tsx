import { useEffect, useState } from "react"
import { ArrowRight, Briefcase, CalendarClock, FileText, Loader2, Plus, Send, TrendingUp, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { api } from "@/lib/api"
import { rupiah } from "@/lib/format"
import { olehPelaku, waktuPelaku } from "@/lib/pelaku"
import {
  bukaBerkas,
  LABEL_JENIS,
  perkiraanBerlakuP1,
  pesanGalat,
  WARNA_STATUS_GRADE,
  type JenisPengajuan,
  type PengajuanGrade,
} from "@/lib/pengajuanGrade"
import { cn } from "@/lib/utils"
import { aksiLunak } from "@/lib/aksi"

type InfoJabatan = { id: number; nama: string; grade: string | null; nilai: number }
type JabatanPengelola = InfoJabatan & { nomor_sk: string | null; tmt_mulai: string | null; tmt_selesai: string | null }

type DataHalaman = {
  jenis_pegawai: "Dosen" | "Tendik"
  status_kepegawaian: { kode: "PNS" | "PT" | "CPNS" | "CPT" | "PTT"; label: string; persen_p1: number }
  aturan_status: Record<JenisPengajuan, string | null>
  sumber_resmi: "SISTER" | "SIASN" | "SK Rektor"
  batas_tanggal: number
  jabatan_fungsional: InfoJabatan | null
  jabatan_pengelola: JabatanPengelola[]
  jabatan_p1: InfoJabatan | null
  opsi: Record<"kenaikan_jabatan_fungsional" | "pengangkatan_pengelola", InfoJabatan[]>
  ada_proses: boolean
  data: PengajuanGrade[]
}

const FORM_KOSONG = { jabatan_id: "", pengelola_id: "", nomor_sk: "", nomor_pak: "", tanggal_berlaku: "", alasan: "" }

const PENJELASAN_JENIS: Record<JenisPengajuan, string> = {
  kenaikan_jabatan_fungsional: "Jabatan akademik/fungsional naik (mis. Lektor → Lektor Kepala). Wajib SK dan SPMT.",
  pengangkatan_pengelola: "Diangkat sebagai Dekan, Wakil Dekan, Kaprodi, Kepala Seksi, dll. Boleh merangkap; P1 memakai grade tertinggi.",
  berakhir_pengelola: "Masa jabatan pengelola selesai/diberhentikan. Berlaku sesuai TMT pada SK pemberhentian dengan batas tanggal Pasal 16 ayat 4.",
}

const fmtTanggal = (t: string | null) =>
  t ? new Date(`${t}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-"

export default function KenaikanGradePage() {
  const [loading, setLoading] = useState(true)
  const [halaman, setHalaman] = useState<DataHalaman | null>(null)
  const [formBuka, setFormBuka] = useState(false)
  const [jenis, setJenis] = useState<JenisPengajuan>("kenaikan_jabatan_fungsional")
  const [form, setForm] = useState(FORM_KOSONG)
  const [berkasSk, setBerkasSk] = useState<File | null>(null)
  const [berkasSpmt, setBerkasSpmt] = useState<File | null>(null)
  const [berkasPak, setBerkasPak] = useState<File | null>(null)
  const [mengirim, setMengirim] = useState(false)

  const muat = () =>
    api
      .get("/pegawai/kenaikan-grade")
      .then((res) => setHalaman(res.data))
      .catch((e) => toast.error(pesanGalat(e, "Gagal memuat pengajuan jabatan.")))
      .finally(() => setLoading(false))

  useEffect(() => {
    muat()
  }, [])

  const berakhir = jenis === "berakhir_pengelola"
  const fungsional = jenis === "kenaikan_jabatan_fungsional"

  const bukaForm = (j: JenisPengajuan) => {
    setJenis(j)
    setForm(FORM_KOSONG)
    setBerkasSk(null)
    setBerkasSpmt(null)
    setBerkasPak(null)
    setFormBuka(true)
  }

  const kirim = async () => {
    if (!berkasSk) {
      toast.error("Berkas SK (PDF) wajib diunggah.")
      return
    }
    if (!berakhir && !berkasSpmt) {
      toast.error("Berkas SPMT (PDF) wajib diunggah.")
      return
    }
    const fd = new FormData()
    fd.append("jenis", jenis)
    Object.entries(form).forEach(([k, v]) => v && fd.append(k, v))
    fd.append("dokumen_sk", berkasSk)
    if (berkasSpmt && !berakhir) fd.append("dokumen_spmt", berkasSpmt)
    if (berkasPak && fungsional) fd.append("dokumen_pak", berkasPak)
    try {
      setMengirim(true)
      await api.post("/pegawai/kenaikan-grade", fd)
      toast.success("Pengajuan terkirim ke Kepegawaian Unit.")
      setFormBuka(false)
      muat()
    } catch (e) {
      toast.error(pesanGalat(e, "Gagal mengirim pengajuan."))
    } finally {
      setMengirim(false)
    }
  }

  const batal = async (p: PengajuanGrade) => {
    try {
      await api.post(`/pegawai/kenaikan-grade/${p.id}/batal`)
      toast.success("Pengajuan dibatalkan.")
      muat()
    } catch (e) {
      toast.error(pesanGalat(e, "Gagal membatalkan pengajuan."))
    }
  }

  const lihat = (p: PengajuanGrade, dokumenId: number) =>
    bukaBerkas(`/pegawai/kenaikan-grade/${p.id}/dokumen/${dokumenId}`).catch(() => toast.error("Berkas tidak dapat dibuka."))

  if (loading || !halaman) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    )
  }

  const opsiJenis = berakhir ? [] : halaman.opsi[jenis]
  const opsiTerpilih = opsiJenis.find((o) => String(o.id) === form.jabatan_id)
  const pengelolaTerpilih = halaman.jabatan_pengelola.find((o) => String(o.id) === form.pengelola_id)
  const perkiraan = form.tanggal_berlaku ? perkiraanBerlakuP1(jenis, form.tanggal_berlaku, halaman.batas_tanggal) : null
  const pengelolaBisaDiakhiri = halaman.jabatan_pengelola.filter((j) => !j.tmt_selesai)
  const bisaJenis: Record<JenisPengajuan, boolean> = {
    kenaikan_jabatan_fungsional: !halaman.aturan_status.kenaikan_jabatan_fungsional && halaman.opsi.kenaikan_jabatan_fungsional.length > 0,
    pengangkatan_pengelola: !halaman.aturan_status.pengangkatan_pengelola && halaman.opsi.pengangkatan_pengelola.length > 0,
    berakhir_pengelola: !halaman.aturan_status.berakhir_pengelola && pengelolaBisaDiakhiri.length > 0,
  }
  const jenisPertama = (Object.keys(bisaJenis) as JenisPengajuan[]).find((j) => bisaJenis[j])
  const alasanStatus = Array.from(new Set(Object.values(halaman.aturan_status).filter(Boolean)))
  const pilihanLengkap = berakhir ? !!form.pengelola_id : !!form.jabatan_id

  return (
    <div className="space-y-5">
      <PageHeading
        title="Pengajuan Jabatan & Grade"
        desc="Laporkan kenaikan jabatan fungsional, pengangkatan, atau berakhirnya jabatan pengelola Anda. Diperiksa Kepegawaian Unit, lalu disahkan PJ Unit."
        action={
          <Button onClick={() => jenisPertama && bukaForm(jenisPertama)} disabled={halaman.ada_proses || !jenisPertama}>
            <Plus className="size-4" /> Ajukan Perubahan
          </Button>
        }
      />

      {alasanStatus.length > 0 && (
        <p className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200">
          Status kepegawaian Anda <strong>{halaman.status_kepegawaian.label}</strong>: {alasanStatus.join(" ")}
        </p>
      )}

      {halaman.ada_proses && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          Masih ada pengajuan yang sedang diproses. Pengajuan baru dapat dibuat setelah pengajuan tersebut selesai.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        <Panel className="p-3.5 sm:p-5">
          <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">Status Kepegawaian</p>
          <p className="mt-1.5 text-sm font-semibold sm:mt-2 sm:text-base">{halaman.status_kepegawaian.label}</p>
          <p className="mt-0.5 text-[10px] text-muted-foreground sm:text-[11px]">
            {halaman.jenis_pegawai} · hak P1 {halaman.status_kepegawaian.persen_p1}% · dicocokkan dengan {halaman.sumber_resmi}
          </p>
        </Panel>
        <Panel className="p-3.5 sm:p-5">
          <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">Jabatan Fungsional</p>
          <p className="mt-1.5 text-sm font-semibold sm:mt-2 sm:text-base">{halaman.jabatan_fungsional?.nama ?? "Belum tercatat"}</p>
          <p className="mt-0.5 text-[10px] text-muted-foreground sm:text-[11px]">
            {halaman.jabatan_fungsional?.grade ?? "-"} · nilai jabatan {rupiah(halaman.jabatan_fungsional?.nilai ?? 0)}
          </p>
        </Panel>
        <Panel className="p-3.5 sm:p-5">
          <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">Jabatan Pengelola</p>
          {halaman.jabatan_pengelola.length === 0 ? (
            <p className="mt-1.5 text-xs text-muted-foreground sm:mt-2 sm:text-sm">Tidak sedang menjabat</p>
          ) : (
            <ul className="mt-1.5 space-y-1 sm:mt-2">
              {halaman.jabatan_pengelola.map((j) => (
                <li key={j.id} className="text-xs sm:text-sm">
                  <span className="font-semibold">{j.nama}</span>{" "}
                  <span className="text-[10px] text-muted-foreground sm:text-[11px]">
                    · {j.grade} · TMT {fmtTanggal(j.tmt_mulai)}
                    {j.tmt_selesai && <span className="text-amber-700 dark:text-amber-300"> · berakhir {fmtTanggal(j.tmt_selesai)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel className="p-3.5 sm:p-5">
          <p className="text-[11px] font-medium text-muted-foreground sm:text-xs">Jabatan Dasar P1 (tertinggi)</p>
          <p className="mt-1.5 text-sm font-semibold sm:mt-2 sm:text-base">{halaman.jabatan_p1?.nama ?? "-"}</p>
          <p className="mt-0.5 text-[10px] text-muted-foreground sm:text-[11px]">
            {halaman.jabatan_p1?.grade ?? "-"} · nilai jabatan {rupiah(halaman.jabatan_p1?.nilai ?? 0)}
          </p>
        </Panel>
      </div>

      <Panel className="p-0">
        <div className="border-b px-5 py-4">
          <h2 className="text-sm font-semibold">Riwayat Pengajuan</h2>
        </div>
        {halaman.data.length === 0 ? (
          <p className="px-5 py-10 text-center text-xs text-muted-foreground">Belum ada pengajuan.</p>
        ) : (
          <div className="divide-y">
            {halaman.data.map((p) => (
              <div key={p.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-primary">{p.jenis_label}</p>
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                    {p.jabatan_lama ?? "-"} <span className="text-muted-foreground">({p.grade_lama ?? "-"})</span>
                    <ArrowRight className="size-4 text-emerald-600" />
                    {p.jabatan_baru ?? "-"} <span className="text-muted-foreground">({p.grade_baru ?? "-"})</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    SK {p.nomor_sk ?? "-"}
                    {p.nomor_pak ? ` · PAK ${p.nomor_pak}` : ""} · {p.jenis === "berakhir_pengelola" ? "TMT berakhir" : "SPMT"} {fmtTanggal(p.tanggal_berlaku)} · Diajukan{" "}
                    {waktuPelaku(p.diajukan_at)}
                  </p>
                  {p.berlaku_p1 && (
                    <p className="inline-flex items-center gap-1 text-[11px] text-foreground">
                      <CalendarClock className="size-3" /> {p.berlaku_p1}
                    </p>
                  )}
                  {(p.catatan_kepegawaian || p.catatan_pj) && (
                    <p className="text-[11px] text-foreground">
                      <span className="font-medium">Catatan:</span> {p.catatan_pj || p.catatan_kepegawaian}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                    {(
                      [
                        ["SK", p.dokumen_sk],
                        ["SPMT", p.dokumen_spmt],
                        ["PAK", p.dokumen_pak],
                      ] as const
                    ).map(
                      ([label, d]) =>
                        d && (
                          <button key={label} type="button" className={aksiLunak("primary")} onClick={() => lihat(p, d.id)}>
                            <FileText className="size-3" /> {label}
                          </button>
                        ),
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-start gap-1.5 lg:items-end">
                  <Badge variant="outline" className={cn("text-[11px]", WARNA_STATUS_GRADE[p.status])}>
                    {p.status_label}
                  </Badge>
                  {p.pelaku && <p className="text-[10px] text-muted-foreground">{olehPelaku(p.pelaku, p.pelaku_at)}</p>}
                  {p.dicocokkan_sumber && <p className="text-[10px] text-muted-foreground">Dicocokkan dengan {p.dicocokkan_sumber}</p>}
                  {p.status === "diajukan_pegawai" && (
                    <Button variant="ghost" size="sm" className="h-7 text-[11px] text-rose-600" onClick={() => batal(p)}>
                      <XCircle className="size-3.5" /> Batalkan
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Dialog open={formBuka} onOpenChange={setFormBuka}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {fungsional ? <TrendingUp className="size-5 text-primary" /> : <Briefcase className="size-5 text-primary" />} Ajukan Perubahan Jabatan
            </DialogTitle>
            <DialogDescription>Kepegawaian Unit akan mencocokkan SK Anda dengan data di {halaman.sumber_resmi} sebelum diteruskan ke PJ Unit.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Jenis Pengajuan</Label>
              <Select
                value={jenis}
                onValueChange={(v) => {
                  setJenis(v as JenisPengajuan)
                  setForm({ ...form, jabatan_id: "", pengelola_id: "" })
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(LABEL_JENIS) as JenisPengajuan[]).map((j) => (
                    <SelectItem key={j} value={j} disabled={!bisaJenis[j]}>
                      {LABEL_JENIS[j]}
                      {halaman.aturan_status[j] ? " (tidak tersedia untuk status Anda)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">{PENJELASAN_JENIS[jenis]}</p>
            </div>

            {berakhir ? (
              <div className="space-y-1.5">
                <Label>Jabatan Pengelola yang Berakhir</Label>
                <Select value={form.pengelola_id} onValueChange={(v) => setForm({ ...form, pengelola_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih jabatan" />
                  </SelectTrigger>
                  <SelectContent>
                    {pengelolaBisaDiakhiri.map((o) => (
                      <SelectItem key={o.id} value={String(o.id)}>
                        {o.nama} · {o.grade}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {pengelolaTerpilih?.tmt_mulai && <p className="text-[11px] text-muted-foreground">Menjabat sejak {fmtTanggal(pengelolaTerpilih.tmt_mulai)}.</p>}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>{fungsional ? "Jabatan Fungsional Baru" : "Jabatan Pengelola"}</Label>
                <Select value={form.jabatan_id} onValueChange={(v) => setForm({ ...form, jabatan_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih jabatan sesuai SK" />
                  </SelectTrigger>
                  <SelectContent>
                    {opsiJenis.map((o) => (
                      <SelectItem key={o.id} value={String(o.id)}>
                        {o.nama} · {o.grade}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fungsional && halaman.jenis_pegawai === "Dosen" && (
                  <p className="text-[11px] text-muted-foreground">Jabatan akademik dosen hanya dapat naik satu jenjang.</p>
                )}
                {opsiTerpilih && <p className="text-[11px] text-muted-foreground">Nilai jabatan {rupiah(opsiTerpilih.nilai)}.</p>}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{berakhir ? "Nomor SK Pemberhentian" : "Nomor SK"}</Label>
                <Input value={form.nomor_sk} onChange={(e) => setForm({ ...form, nomor_sk: e.target.value })} placeholder="mis. 1234/UN16/KP/2026" />
              </div>
              <div className="space-y-1.5">
                <Label>{berakhir ? "TMT Berakhir" : "Tanggal SPMT"}</Label>
                <Input type="date" value={form.tanggal_berlaku} onChange={(e) => setForm({ ...form, tanggal_berlaku: e.target.value })} />
              </div>
            </div>
            {perkiraan && (
              <p className="flex items-center gap-1.5 rounded-md bg-muted px-3 py-2 text-[11px] text-foreground">
                <CalendarClock className="size-3.5 shrink-0" />
                {perkiraan}
                {berakhir
                  ? ` (TMT tanggal 1–${halaman.batas_tanggal} tidak dihitung bulan itu; setelahnya bulan itu masih dihitung).`
                  : ` (SPMT tanggal 1–${halaman.batas_tanggal} berlaku bulan itu, setelahnya bulan berikutnya).`}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{berakhir ? "Berkas SK Pemberhentian (PDF, wajib)" : "Berkas SK (PDF, wajib)"}</Label>
                <Input type="file" accept="application/pdf" onChange={(e) => setBerkasSk(e.target.files?.[0] ?? null)} />
              </div>
              {!berakhir && (
                <div className="space-y-1.5">
                  <Label>Berkas SPMT (PDF, wajib)</Label>
                  <Input type="file" accept="application/pdf" onChange={(e) => setBerkasSpmt(e.target.files?.[0] ?? null)} />
                </div>
              )}
            </div>

            {fungsional && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Nomor PAK (opsional)</Label>
                  <Input value={form.nomor_pak} onChange={(e) => setForm({ ...form, nomor_pak: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Berkas PAK (PDF, opsional)</Label>
                  <Input type="file" accept="application/pdf" onChange={(e) => setBerkasPak(e.target.files?.[0] ?? null)} />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Keterangan</Label>
              <Textarea rows={2} value={form.alasan} onChange={(e) => setForm({ ...form, alasan: e.target.value })} placeholder="Opsional." />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormBuka(false)}>
              Batal
            </Button>
            <Button onClick={kirim} disabled={mengirim || !pilihanLengkap || !form.nomor_sk || !form.tanggal_berlaku}>
              {mengirim ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Kirim ke Kepegawaian
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
