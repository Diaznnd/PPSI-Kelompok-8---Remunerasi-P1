import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Download, FileText, Info, Loader2, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Stepper } from "@/components/bendahara/Stepper"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { warnaUsulan } from "@/components/kepegawaian/warna"
import { kepegawaianService } from "@/services/kepegawaianService"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"

type Dok = { id?: number; judul: string; berkas: string; ukuran: string; url?: string }

function PratinjauDokumen({ dok, nama, onClose }: { dok: Dok; nama: string; onClose: () => void }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [loadingPdf, setLoadingPdf] = useState(true)

  useEffect(() => {
    let active = true
    let createdUrl: string | null = null

    async function loadPdf() {
      const endpoint = dok.id ? `/kepegawaian/dokumen/${dok.id}/download` : dok.url
      if (!endpoint) {
        setLoadingPdf(false)
        return
      }
      try {
        setLoadingPdf(true)
        const res = await api.get(endpoint, { responseType: "blob" })
        createdUrl = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
        if (active) setBlobUrl(createdUrl)
      } catch {
        if (active) setBlobUrl(null)
      } finally {
        if (active) setLoadingPdf(false)
      }
    }

    loadPdf()
    return () => {
      active = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [dok.id, dok.url])

  const unduh = async () => {
    const endpoint = dok.id ? `/kepegawaian/dokumen/${dok.id}/download` : dok.url
    if (!endpoint) return toast.error("Berkas PDF tidak ditemukan di server.")
    try {
      const res = await api.get(endpoint, { responseType: "blob" })
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = dok.berkas || `${dok.judul}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error("Gagal mengunduh berkas PDF.")
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl!">
        <DialogHeader>
          <DialogTitle>
            Pratinjau {dok.judul} — {nama}
          </DialogTitle>
        </DialogHeader>
        <div className="h-[68vh] w-full overflow-hidden rounded-lg border bg-muted/40">
          {loadingPdf ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              <p className="text-xs">Memuat pratinjau dokumen PDF...</p>
            </div>
          ) : blobUrl ? (
            <iframe src={blobUrl} title={dok.berkas} className="h-full w-full border-0" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
              <FileText className="size-8 text-muted-foreground/50" />
              <p>Berkas PDF fisik tidak ditemukan atau belum tersedia di server.</p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
          <Button onClick={unduh}>
            <Download className="mr-1.5 size-4" /> Unduh PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function DetailUsulanPage() {
  const { id } = useParams()
  const [u, setU] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [riwayatJabatan, setRiwayatJabatan] = useState<any[]>([])
  const [dok, setDok] = useState<Dok | null>(null)

  const fetchDetail = async () => {
    if (!id) {
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const res = await kepegawaianService.getUsulanDetail(id)
      if (res) {
        setU({
          id: res.kode_usulan || res.id,
          rawId: res.id,
          nip: res.NIP || res.nip,
          nama: res.nama || res.nama_pegawai,
          lama: res.lama || {
            jabatan: res.jabatan_lama?.nama,
            grade: res.jabatan_lama?.grade_num || res.jabatan_lama?.grade,
          },
          baru: res.baru || {
            jabatan: res.jabatan_baru?.nama,
            grade: res.jabatan_baru?.grade_num || res.jabatan_baru?.grade,
          },
          jenis: res.jenis || res.jenis_perubahan,
          mulai: res.mulai || res.tanggal_berlaku,
          alasan: res.alasan || "-",
          statusRaw: res.status || "menunggu_pj",
          status: res.status_label || "Menunggu PJ Unit",
          skDok: res.dokumen || null,
          spmtDok: res.dokumen_spmt || null,
          catatanKembali: res.catatan_verifikator || res.catatanKembali,
          jejak: res.jejak || [],
          unitBaruNama: res.unit_baru_nama || null,
        })
        setRiwayatJabatan(Array.isArray(res.riwayat_jabatan) ? res.riwayat_jabatan : [])
      } else {
        setU(null)
      }
    } catch {
      setU(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDetail()
  }, [id])

  if (loading) {
    return (
      <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs font-medium">Memuat detail usulan jabatan...</p>
      </Panel>
    )
  }

  if (!u) {
    return (
      <Panel>
        <p className="text-sm">Usulan tidak ditemukan.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/kepegawaian/usulan">Kembali</Link>
        </Button>
      </Panel>
    )
  }

  const st = String(u.statusRaw || "").toLowerCase()
  const done = st === "ditetapkan" ? 3 : st === "menunggu_kepegawaian_tujuan" ? 2 : 1
  const isRejected = st === "ditolak_pj" || st === "ditolak_tujuan" || st === "dikembalikan"

  const jenisDok: Dok[] = [
    u.skDok
      ? {
          id: u.skDok.id,
          judul: "SK jabatan/grade",
          berkas: u.skDok.nama_file,
          ukuran: u.skDok.ukuran_kb ? `PDF • ${Math.round(Number(u.skDok.ukuran_kb))} KB` : "PDF",
          url: u.skDok.url,
        }
      : null,
    u.spmtDok
      ? {
          id: u.spmtDok.id,
          judul: "SPMT",
          berkas: u.spmtDok.nama_file,
          ukuran: u.spmtDok.ukuran_kb ? `PDF • ${Math.round(Number(u.spmtDok.ukuran_kb))} KB` : "PDF",
          url: u.spmtDok.url,
        }
      : null,
  ].filter(Boolean) as Dok[]

  return (
    <>
      <Link to="/kepegawaian/usulan" className="mb-3 inline-flex items-center gap-1 text-xs text-primary hover:underline">
        <ArrowLeft className="size-3" /> Kembali <span className="text-muted-foreground">Usulan Jabatan/Grade</span>
      </Link>
      <PageHeading
        title={`Usulan ${u.id}`}
        desc={`${u.nama} • ${u.nip}`}
        action={
          <Badge variant="outline" className={warnaUsulan[u.status] || "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200"}>
            {u.status}
          </Badge>
        }
      />

      <div className="space-y-5">
        <Panel>
          <Stepper
            steps={["Diajukan Kepegawaian", "Persetujuan PJ Unit", "Riwayat resmi"]}
            done={done}
            notes={{
              0: <span className="text-[10px] text-muted-foreground">Bidang Kepegawaian</span>,
              1: <span className="text-[10px] text-muted-foreground">Verifikasi PJ Unit</span>,
              2: <span className="text-[10px] text-muted-foreground">Dipakai perhitungan P1</span>,
            }}
          />
        </Panel>

        {st === "menunggu_pj" && (
          <div className="flex gap-2 rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 p-4 text-xs text-sky-900 dark:text-sky-200">
            <Info className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Menunggu persetujuan Penanggung Jawab Unit</p>
              <p>Usulan sedang diperiksa oleh PJ Unit. Setelah disetujui, riwayat jabatan pegawai akan diperbarui sesuai ketentuan tanggal berlaku.</p>
            </div>
          </div>
        )}
        {st === "menunggu_kepegawaian_tujuan" && (
          <div className="flex gap-2 rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 p-4 text-xs text-sky-900 dark:text-sky-200">
            <Info className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Menunggu penerimaan Kepegawaian Unit Tujuan</p>
              <p>Usulan mutasi ke {u.unitBaruNama || "unit tujuan"} telah disetujui PJ Unit asal dan menunggu konfirmasi Kepegawaian Unit Tujuan.</p>
            </div>
          </div>
        )}
        {isRejected && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 p-4">
            <div className="flex gap-2 text-xs text-red-800 dark:text-red-200">
              <XCircle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">{u.status}</p>
                <p>{u.catatanKembali || "Perlu perbaikan dokumen atau data usulan."}</p>
              </div>
            </div>
            <Button asChild size="sm">
              <Link to={`/kepegawaian/usulan/baru?edit=${u.rawId || u.id}`}>
                Perbaiki dan Ajukan Ulang
              </Link>
            </Button>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <h2 className="font-semibold">Perubahan</h2>
            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="rounded-lg bg-muted/60 p-3">
                <p className="text-[10px] text-muted-foreground">Lama</p>
                <p className="text-sm font-semibold">{u.lama.jabatan || "Belum ada"}</p>
                <p className="text-[11px] text-muted-foreground">{u.lama.grade ? `Grade ${u.lama.grade}` : ""}</p>
              </div>
              <span className="text-muted-foreground">→</span>
              <div className="rounded-lg bg-primary/10 p-3">
                <p className="text-[10px] text-muted-foreground">Baru</p>
                <p className="text-sm font-semibold">{u.baru.jabatan}</p>
                <p className="text-[11px] text-muted-foreground">{u.baru.grade ? `Grade ${u.baru.grade}` : ""}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg border p-3 text-xs">
              <div>
                <p className="text-[10px] text-muted-foreground">Jenis</p>
                <p className="font-semibold">{u.jenis}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Mulai berlaku</p>
                <p className="font-semibold">{u.mulai}</p>
              </div>
            </div>
            <p className="mt-3 text-xs">
              <b>Alasan:</b> <span className="text-muted-foreground">{u.alasan}</span>
            </p>
          </Panel>

          <Panel>
            <h2 className="font-semibold">Dokumen pendukung</h2>
            <div className="mt-4 space-y-3">
              {jenisDok.length === 0 ? (
                <p className="text-xs text-muted-foreground">Belum ada dokumen pendukung yang diunggah.</p>
              ) : (
                jenisDok.map((d) => (
                  <div key={d.judul} className="flex items-center gap-3 rounded-lg border p-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
                      <FileText className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] text-muted-foreground">{d.judul}</p>
                      <p className="truncate text-xs font-semibold">{d.berkas}</p>
                      <p className="text-[10px] text-muted-foreground">{d.ukuran}</p>
                    </div>
                    <button
                      type="button"
                      className="text-xs font-semibold text-primary hover:underline"
                      onClick={() => setDok(d)}
                    >
                      Lihat
                    </button>
                  </div>
                ))
              )}
            </div>
          </Panel>

          <Panel>
            <h2 className="font-semibold">Riwayat status</h2>
            <ol className="mt-4 space-y-4">
              {u.jejak.map((j: any, i: number) => (
                <li key={i} className="flex gap-3 text-xs">
                  <span
                    className={cn(
                      "mt-1 size-2 shrink-0 rounded-full",
                      String(j.label || "").startsWith("Ditolak") || String(j.label || "").startsWith("Dikembalikan")
                        ? "bg-red-500"
                        : "bg-primary"
                    )}
                  />
                  <div>
                    <p className="font-semibold">
                      {j.label} oleh {j.oleh}
                    </p>
                    <p className="text-[10px] text-muted-foreground">{j.waktu}</p>
                    {j.catatan && <p className="mt-1 text-[11px] text-muted-foreground">Catatan: {j.catatan}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel className="p-0">
            <div className="flex items-center justify-between p-5 pb-3">
              <h2 className="font-semibold">Riwayat jabatan/grade pegawai</h2>
              <Link to="/kepegawaian/pegawai" className="text-xs font-semibold text-primary hover:underline">
                Lihat data pegawai
              </Link>
            </div>
            <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[36rem] text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                <tr>
                  {["Jabatan", "Grade", "Mulai berlaku", "Berakhir", "Keterangan"].map((h) => (
                    <th key={h} className="px-4 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {riwayatJabatan.length > 0 ? (
                  riwayatJabatan.map((r, idx) => (
                    <tr key={r.id || idx} className="border-t">
                      <td className="px-4 py-3">{r.jabatan}</td>
                      <td className="px-4 py-3">{r.grade}</td>
                      <td className="px-4 py-3">{r.mulai_berlaku}</td>
                      <td className="px-4 py-3 text-muted-foreground">{r.berakhir}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={r.status === "Berlaku" ? "outline" : "secondary"}
                          className={r.status === "Berlaku" ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200" : ""}
                        >
                          {r.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="border-t">
                    <td className="px-4 py-3">{u.lama.jabatan || "-"}</td>
                    <td className="px-4 py-3">{u.lama.grade ? `Grade ${u.lama.grade}` : "-"}</td>
                    <td className="px-4 py-3">-</td>
                    <td className="px-4 py-3 text-muted-foreground">Sekarang</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200">
                        Berlaku
                      </Badge>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
          </Panel>
        </div>
      </div>

      {dok && <PratinjauDokumen dok={dok} nama={u.nama} onClose={() => setDok(null)} />}
    </>
  )
}
