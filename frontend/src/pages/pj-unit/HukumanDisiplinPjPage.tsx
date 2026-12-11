import { useCallback, useEffect, useMemo, useState } from "react"
import { CheckCircle2, Eye, FileText, Gavel, Hourglass, Info, Loader2, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { AreaTeks, Bidang, TabBar } from "@/components/kepegawaian/ui"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { pjUnitService } from "@/services/pjUnitService"
import { tglID } from "@/types/kepegawaian"
import { rupiah } from "@/lib/format"

type StatusPersetujuan = "menunggu_persetujuan" | "disetujui" | "ditolak" | "dibatalkan"

interface HukumanPj {
  id: number
  kode: string
  nip: string
  nama: string
  tingkat: "Ringan" | "Sedang" | "Berat"
  jenis: string
  nomor_sk: string
  mulai?: string | null
  berakhir?: string | null
  uraian?: string | null
  potongan_p1: number
  perubahan_jabatan: boolean
  jabatan_asal?: { nama: string; grade?: string | null } | null
  jabatan_tujuan?: { nama: string; grade?: string | null } | null
  status: StatusPersetujuan
  ada_sk: boolean
  sk_nama?: string | null
  diajukan_at?: string | null
  diputuskan_at?: string | null
  diputuskan_oleh_nama?: string | null
  catatan_keputusan?: string | null
  alasan_pembatalan?: string | null
}

interface DetailHukuman extends HukumanPj {
  pegawai: {
    nip: string
    nama: string
    jenis?: string | null
    status_kepegawaian?: string | null
    unit?: string | null
    jabatan?: string | null
    grade?: string | null
  }
  dicatat_at?: string | null
  periode_terdampak: { daftar: string[]; jumlah: number | null; keterangan: string }
  estimasi: { p1_gross_asal: number; p1_gross_tujuan: number | null; pengurangan_per_periode: number; keterangan: string } | null
  riwayat_proses: { aksi: string; oleh: string; waktu?: string | null; catatan?: string | null }[]
  hukuman_lain: { id: number; tingkat: string; jenis: string; nomor_sk: string; mulai?: string | null; berakhir?: string | null; status: StatusPersetujuan }[]
}

type Tab = "menunggu" | "riwayat"

const LABEL_STATUS: Record<StatusPersetujuan, string> = {
  menunggu_persetujuan: "Menunggu persetujuan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan Kepegawaian",
}

const WARNA_STATUS: Record<StatusPersetujuan, string> = {
  menunggu_persetujuan: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200",
  disetujui: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200",
  ditolak: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200",
  dibatalkan: "",
}

const labelJabatan = (j?: { nama: string; grade?: string | null } | null) => (j ? `${j.nama}${j.grade ? ` (${j.grade})` : ""}` : "-")

const dampakP1 = (h: HukumanPj) =>
  h.perubahan_jabatan
    ? `Tanpa potongan persen — selama hukuman P1 dihitung dari ${labelJabatan(h.jabatan_tujuan)}`
    : h.potongan_p1 > 0
      ? `Potongan P1 ${h.potongan_p1}% selama masa hukuman`
      : "Tidak memotong P1"

function Baris({ label, nilai, className }: { label: string; nilai: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="font-medium">{nilai || "-"}</p>
    </div>
  )
}

function Angka({ label, nilai, tegas }: { label: string; nilai: string; tegas?: boolean }) {
  return (
    <div className="rounded-md bg-muted/40 px-3 py-2">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={tegas ? "font-bold text-rose-700 dark:text-rose-300" : "font-semibold"}>{nilai}</p>
    </div>
  )
}

const pesanGalat = (err: unknown, cadangan: string) => {
  const data = (err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data
  return (data?.errors && Object.values(data.errors)[0]?.[0]) || data?.message || cadangan
}

export default function HukumanDisiplinPjPage() {
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<HukumanPj[]>([])
  const [tab, setTab] = useState<Tab>("menunggu")
  const [keputusan, setKeputusan] = useState<{ h: HukumanPj; aksi: "setujui" | "tolak" } | null>(null)
  const [catatan, setCatatan] = useState("")
  const [saving, setSaving] = useState(false)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [detail, setDetail] = useState<DetailHukuman | null>(null)
  const [skUrl, setSkUrl] = useState<string | null>(null)
  const [memuatDetail, setMemuatDetail] = useState(false)

  const muat = useCallback(
    () =>
      pjUnitService
        .getHukumanDisiplinList()
        .then((res) => setItems(Array.isArray(res?.data) ? res.data : []))
        .catch((err) => toast.error(pesanGalat(err, "Gagal memuat data hukuman disiplin.")))
        .finally(() => setLoading(false)),
    []
  )

  useEffect(() => {
    pjUnitService
      .getHukumanDisiplinList()
      .then((res) => setItems(Array.isArray(res?.data) ? res.data : []))
      .catch((err) => toast.error(pesanGalat(err, "Gagal memuat data hukuman disiplin.")))
      .finally(() => setLoading(false))
  }, [])

  const menunggu = useMemo(() => items.filter((h) => h.status === "menunggu_persetujuan"), [items])
  const riwayat = useMemo(() => items.filter((h) => h.status !== "menunggu_persetujuan"), [items])
  const rows = tab === "menunggu" ? menunggu : riwayat

  async function bukaSk(h: HukumanPj) {
    try {
      const blob = await pjUnitService.unduhSkHukumanDisiplin(h.id)
      window.open(URL.createObjectURL(blob), "_blank", "noopener,noreferrer")
    } catch {
      toast.error("Gagal membuka berkas SK.")
    }
  }

  async function bukaDetail(id: number) {
    setDetailId(id)
    setDetail(null)
    setSkUrl(null)
    setMemuatDetail(true)
    try {
      const res = await pjUnitService.getHukumanDisiplinDetail(id)
      const d = res?.data as DetailHukuman
      setDetail(d)
      if (d?.ada_sk) {
        const blob = await pjUnitService.unduhSkHukumanDisiplin(id).catch(() => null)
        if (blob) setSkUrl(URL.createObjectURL(blob))
      }
    } catch (err) {
      toast.error(pesanGalat(err, "Gagal memuat detail hukuman."))
      setDetailId(null)
    } finally {
      setMemuatDetail(false)
    }
  }

  function tutupDetail() {
    if (skUrl) URL.revokeObjectURL(skUrl)
    setDetailId(null)
    setDetail(null)
    setSkUrl(null)
  }

  function tutupKeputusan() {
    setKeputusan(null)
    setCatatan("")
  }

  async function kirimKeputusan() {
    if (!keputusan) return
    setSaving(true)
    try {
      const res =
        keputusan.aksi === "setujui"
          ? await pjUnitService.setujuiHukumanDisiplin(keputusan.h.id, catatan.trim() ? { catatan: catatan.trim() } : {})
          : await pjUnitService.tolakHukumanDisiplin(keputusan.h.id, { alasan: catatan.trim() })
      toast.success(res?.message || "Keputusan tersimpan.")
      tutupKeputusan()
      tutupDetail()
      await muat()
    } catch (err) {
      toast.error(pesanGalat(err, "Gagal menyimpan keputusan."))
    } finally {
      setSaving(false)
    }
  }

  const tolak = keputusan?.aksi === "tolak"

  return (
    <>
      <PageHeading
        title="Approval Hukuman Disiplin"
        desc="Tinjau hukuman disiplin yang dicatat Kepegawaian beserta SK-nya. Hukuman baru memengaruhi P1 setelah Anda setujui."
      />
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              [menunggu.length, "Menunggu persetujuan", Hourglass],
              [items.filter((h) => h.status === "disetujui").length, "Disetujui", CheckCircle2],
              [items.filter((h) => h.status === "ditolak").length, "Ditolak", XCircle],
            ] as const
          ).map(([n, l, Icon]) => (
            <Panel key={l} className="flex items-center gap-3 p-4">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-4" />
              </span>
              <div>
                <p className="text-xl font-bold leading-none">{n}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">{l}</p>
              </div>
            </Panel>
          ))}
        </div>

        <TabBar<Tab>
          aktif={tab}
          onChange={setTab}
          tabs={[
            ["menunggu", `Perlu ditinjau (${menunggu.length})`],
            ["riwayat", `Riwayat (${riwayat.length})`],
          ]}
        />

        {loading ? (
          <Panel className="flex items-center justify-center gap-2 py-14 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Memuat data hukuman disiplin...
          </Panel>
        ) : rows.length === 0 ? (
          <Panel className="flex flex-col items-center gap-2 py-14 text-center">
            <Gavel className="size-7 text-muted-foreground/50" />
            <p className="text-sm font-medium">{tab === "menunggu" ? "Tidak ada hukuman yang menunggu persetujuan" : "Belum ada riwayat keputusan"}</p>
          </Panel>
        ) : (
          <div className="space-y-3">
            {rows.map((h) => (
              <Panel key={h.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{h.nama}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {h.nip} · {h.kode}
                    </p>
                  </div>
                  <Badge variant="outline" className={WARNA_STATUS[h.status]}>
                    {LABEL_STATUS[h.status]}
                  </Badge>
                </div>

                <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-[10px] text-muted-foreground">Tingkat & jenis</p>
                    <p className="font-semibold">{h.tingkat}</p>
                    <p>{h.jenis}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Nomor SK</p>
                    <p className="font-semibold">{h.nomor_sk}</p>
                    {h.ada_sk ? (
                      <button className="mt-0.5 flex items-center gap-1 text-primary hover:underline" onClick={() => bukaSk(h)}>
                        <FileText className="size-3.5" /> {h.sk_nama || "Lihat SK"}
                      </button>
                    ) : (
                      <p className="text-rose-600">Berkas SK belum ada</p>
                    )}
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Masa berlaku</p>
                    <p className="font-semibold">
                      {h.mulai ? tglID(h.mulai) : "-"} – {h.berakhir ? tglID(h.berakhir) : h.tingkat === "Berat" ? "Permanen" : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Dampak pada P1</p>
                    <p className="font-semibold">{dampakP1(h)}</p>
                  </div>
                </div>

                {h.perubahan_jabatan && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs dark:border-amber-800/60 dark:bg-amber-950/30">
                    <span className="text-muted-foreground">Jabatan untuk P1 selama hukuman:</span>
                    <span className="font-semibold">{labelJabatan(h.jabatan_asal)}</span>
                    <span>→</span>
                    <span className="font-semibold text-amber-800 dark:text-amber-200">{labelJabatan(h.jabatan_tujuan)}</span>
                  </div>
                )}

                {h.uraian && <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs">{h.uraian}</p>}

                {h.status === "menunggu_persetujuan" ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <p className="text-[11px] text-muted-foreground">Diajukan {h.diajukan_at ?? "-"}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="ghost" size="sm" onClick={() => bukaDetail(h.id)}>
                        <Eye className="size-4" /> Lihat detail
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setKeputusan({ h, aksi: "tolak" })}>
                        <XCircle className="size-4" /> Tolak
                      </Button>
                      <Button size="sm" disabled={!h.ada_sk} onClick={() => setKeputusan({ h, aksi: "setujui" })}>
                        <CheckCircle2 className="size-4" /> Setujui
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <p className="text-[11px] text-muted-foreground">
                      {h.status === "dibatalkan"
                        ? `Dibatalkan Kepegawaian: ${h.alasan_pembatalan ?? "-"}`
                        : `${h.status === "ditolak" ? "Ditolak" : "Disetujui"} PJ Unit${h.diputuskan_oleh_nama ? ` oleh ${h.diputuskan_oleh_nama}` : ""} · ${h.diputuskan_at ?? "-"}${h.catatan_keputusan ? ` · ${h.catatan_keputusan}` : ""}`}
                    </p>
                    <Button variant="ghost" size="sm" onClick={() => bukaDetail(h.id)}>
                      <Eye className="size-4" /> Lihat detail
                    </Button>
                  </div>
                )}
              </Panel>
            ))}
          </div>
        )}
      </div>

      <Sheet open={detailId !== null} onOpenChange={(o) => !o && tutupDetail()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl!">
          {memuatDetail || !detail ? (
            <div className="flex h-full items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Memuat detail hukuman...
            </div>
          ) : (
            <>
              <SheetHeader className="border-b">
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle className="text-lg">{detail.kode}</SheetTitle>
                  <Badge variant="outline" className={WARNA_STATUS[detail.status]}>{LABEL_STATUS[detail.status]}</Badge>
                </div>
                <SheetDescription>
                  Hukuman disiplin {detail.tingkat.toLowerCase()} · dicatat Kepegawaian {detail.dicatat_at ?? "-"}
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-5 px-4 pb-4 text-xs">
                <section className="space-y-2">
                  <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Pegawai</h3>
                  <div className="grid gap-x-4 gap-y-2 rounded-lg border p-3 sm:grid-cols-2">
                    <Baris label="Nama" nilai={detail.pegawai.nama} />
                    <Baris label="NIP" nilai={<span className="font-mono">{detail.pegawai.nip}</span>} />
                    <Baris label="Unit kerja" nilai={detail.pegawai.unit} />
                    <Baris label="Jenis / status" nilai={[detail.pegawai.jenis, detail.pegawai.status_kepegawaian].filter(Boolean).join(" · ")} />
                    <Baris label="Jabatan dasar P1 saat ini" nilai={labelJabatan(detail.pegawai.jabatan ? { nama: detail.pegawai.jabatan, grade: detail.pegawai.grade } : null)} />
                  </div>
                </section>

                <section className="space-y-2">
                  <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Hukuman</h3>
                  <div className="grid gap-x-4 gap-y-2 rounded-lg border p-3 sm:grid-cols-2">
                    <Baris label="Tingkat" nilai={detail.tingkat} />
                    <Baris label="Jenis" nilai={detail.jenis} />
                    <Baris label="Nomor SK" nilai={detail.nomor_sk} />
                    <Baris
                      label="Masa berlaku"
                      nilai={`${detail.mulai ? tglID(detail.mulai) : "-"} – ${detail.berakhir ? tglID(detail.berakhir) : detail.tingkat === "Berat" ? "Permanen" : "—"}`}
                    />
                    {detail.perubahan_jabatan && (
                      <Baris
                        label="Jabatan untuk P1 selama hukuman"
                        nilai={`${labelJabatan(detail.jabatan_asal)} → ${labelJabatan(detail.jabatan_tujuan)}`}
                        className="sm:col-span-2"
                      />
                    )}
                    {detail.uraian && <Baris label="Uraian pelanggaran" nilai={detail.uraian} className="sm:col-span-2" />}
                  </div>
                </section>

                <section className="space-y-2">
                  <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Dampak pada P1</h3>
                  <div className="space-y-3 rounded-lg border p-3">
                    <p className="font-semibold">{dampakP1(detail)}</p>
                    {detail.estimasi && detail.estimasi.pengurangan_per_periode > 0 && (
                      <div className="grid gap-2 sm:grid-cols-3">
                        <Angka label="P1 Gross jabatan asal" nilai={rupiah(detail.estimasi.p1_gross_asal)} />
                        {detail.estimasi.p1_gross_tujuan !== null && (
                          <Angka label="P1 Gross selama hukuman" nilai={rupiah(detail.estimasi.p1_gross_tujuan)} />
                        )}
                        <Angka label="Estimasi berkurang / periode" nilai={rupiah(detail.estimasi.pengurangan_per_periode)} tegas />
                      </div>
                    )}
                    <div>
                      <p className="text-[10px] text-muted-foreground">Periode P1 terdampak (bulan absensi) · {detail.periode_terdampak.keterangan}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {detail.periode_terdampak.daftar.map((p) => (
                          <span key={p} className="rounded-md border bg-muted/40 px-2 py-0.5">{p}</span>
                        ))}
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Estimasi sebelum potongan kehadiran, SKP, dan status kepegawaian. Nilai final muncul saat Bendahara menghitung P1.
                    </p>
                  </div>
                </section>

                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Berkas SK</h3>
                    {skUrl && (
                      <a href={skUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                        <FileText className="size-3.5" /> Buka di tab baru
                      </a>
                    )}
                  </div>
                  {skUrl ? (
                    <iframe src={skUrl} title="Berkas SK hukuman" className="h-80 w-full rounded-lg border bg-muted/30" />
                  ) : (
                    <p className="rounded-lg border border-dashed py-6 text-center text-muted-foreground">
                      {detail.ada_sk ? "Berkas SK tidak dapat dimuat." : "Berkas SK belum diunggah."}
                    </p>
                  )}
                </section>

                <section className="space-y-2">
                  <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Riwayat proses</h3>
                  {detail.riwayat_proses.length === 0 ? (
                    <p className="text-muted-foreground">Belum ada riwayat.</p>
                  ) : (
                    <ol className="space-y-2 border-l-2 border-muted pl-4">
                      {detail.riwayat_proses.map((r, i) => (
                        <li key={i} className="relative">
                          <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-primary" />
                          <p className="font-semibold">{r.aksi}</p>
                          <p className="text-[11px] text-muted-foreground">{r.oleh}{r.waktu ? ` · ${r.waktu} WIB` : ""}</p>
                          {r.catatan && <p className="mt-0.5">{r.catatan}</p>}
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                <section className="space-y-2">
                  <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Riwayat hukuman lain pegawai ini</h3>
                  {detail.hukuman_lain.length === 0 ? (
                    <p className="text-muted-foreground">Tidak ada hukuman disiplin lain.</p>
                  ) : (
                    <div className="divide-y rounded-lg border">
                      {detail.hukuman_lain.map((h) => (
                        <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                          <div>
                            <p className="font-medium">{h.tingkat} · {h.jenis}</p>
                            <p className="text-[11px] text-muted-foreground">
                              SK {h.nomor_sk} · {h.mulai ? tglID(h.mulai) : "-"} – {h.berakhir ? tglID(h.berakhir) : "—"}
                            </p>
                          </div>
                          <Badge variant="outline" className={WARNA_STATUS[h.status]}>{LABEL_STATUS[h.status]}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {detail.status === "menunggu_persetujuan" && (
                <SheetFooter className="flex-row justify-end gap-2 border-t">
                  <Button variant="outline" size="sm" onClick={() => setKeputusan({ h: detail, aksi: "tolak" })}>
                    <XCircle className="size-4" /> Tolak
                  </Button>
                  <Button size="sm" disabled={!detail.ada_sk} onClick={() => setKeputusan({ h: detail, aksi: "setujui" })}>
                    <CheckCircle2 className="size-4" /> Setujui
                  </Button>
                </SheetFooter>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>

      {keputusan && (
        <Dialog open onOpenChange={(o) => !o && tutupKeputusan()}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{tolak ? "Tolak" : "Setujui"} Hukuman Disiplin</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 text-xs">
              <p>
                <strong>{keputusan.h.nama}</strong> · {keputusan.h.tingkat} · SK {keputusan.h.nomor_sk}
              </p>
              {!tolak && (
                <div className="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <p>Setelah disetujui, hukuman dipakai pada perhitungan P1 periode berlakunya: {dampakP1(keputusan.h).toLowerCase()}.</p>
                </div>
              )}
              <Bidang label={tolak ? "Alasan penolakan (wajib)" : "Catatan (opsional)"}>
                <AreaTeks
                  rows={3}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder={tolak ? "Contoh: Tanggal TMT pada form tidak sesuai dengan SK terlampir." : "Catatan untuk Kepegawaian"}
                />
              </Bidang>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={tutupKeputusan} disabled={saving}>
                Batal
              </Button>
              <Button
                variant={tolak ? "destructive" : "default"}
                onClick={kirimKeputusan}
                disabled={saving || (tolak && catatan.trim().length < 10)}
              >
                {saving ? "Menyimpan..." : tolak ? "Tolak Hukuman" : "Setujui Hukuman"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
