import { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Gavel,
  Layers,
  Loader2,
  Scale,
  UserCheck,
  Workflow,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { api } from "@/lib/api"
import { rupiah } from "@/lib/format"
import { cn } from "@/lib/utils"

type Parameter = {
  kode: string
  nama: string
  kategori: string
  nilai: number
  satuan: string | null
  keterangan: string | null
  dasar_hukum: string | null
}

type GradeBaris = { kode_grade: string; nilai: number }

/** Dokumen asli yang diletakkan di frontend/public/peraturan/. */
const DOKUMEN = [
  {
    file: "peraturan-rektor-remunerasi.pdf",
    judul: "Peraturan Rektor Universitas Andalas tentang Remunerasi",
    keterangan: "Dokumen utama dasar perhitungan Remunerasi P1.",
  },
] as const

type Scope = { id: string; judul: string; icon: LucideIcon }

const SCOPE: Scope[] = [
  { id: "dokumen", judul: "Dokumen Asli", icon: FileText },
  { id: "komponen", judul: "Komponen & Besaran P1", icon: Layers },
  { id: "status", judul: "Status Kepegawaian", icon: UserCheck },
  { id: "ketidakhadiran", judul: "Ketidakhadiran & Cuti", icon: CalendarClock },
  { id: "keterlambatan", judul: "Terlambat & Pulang Cepat", icon: Clock },
  { id: "disiplin", judul: "Hukuman Disiplin", icon: Gavel },
  { id: "syarat", judul: "Ambang & Syarat Bayar", icon: AlertTriangle },
  { id: "jabatan", judul: "Perubahan Jabatan", icon: Scale },
  { id: "alur", judul: "Alur & Jadwal Bulanan", icon: Workflow },
]

const angka = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 })

function nilaiParam(p: Parameter): string {
  const satuan = p.satuan ?? ""
  if (satuan.startsWith("Rp")) return `Rp ${angka(p.nilai)}${satuan.replace("Rp", "")}`
  if (satuan === "tanggal") return `Tanggal ${angka(p.nilai)}`
  if (satuan.startsWith("%")) return `${angka(p.nilai)}${satuan}`
  return `${angka(p.nilai)} ${satuan}`.trim()
}

/** Cek keberadaan PDF: Vite/Caddy mengembalikan index.html (200) untuk berkas yang tidak ada. */
async function dokumenTersedia(file: string): Promise<boolean> {
  try {
    const res = await fetch(`/peraturan/${file}`, { method: "HEAD", cache: "no-store" })
    return res.ok && (res.headers.get("content-type") ?? "").includes("pdf")
  } catch {
    return false
  }
}

function Bagian({ scope, children, ringkas }: { scope: Scope; children: React.ReactNode; ringkas: string }) {
  const Icon = scope.icon
  return (
    <section id={scope.id} className="scroll-mt-24">
    <Panel className="space-y-4 p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        <div>
          <h2 className="font-semibold">{scope.judul}</h2>
          <p className="text-xs text-muted-foreground">{ringkas}</p>
        </div>
      </div>
      {children}
    </Panel>
    </section>
  )
}

function TabelParameter({ data, kolomNilai = "Nilai" }: { data: Parameter[]; kolomNilai?: string }) {
  if (data.length === 0) return <p className="text-xs text-muted-foreground">Parameter belum dikonfigurasi.</p>
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[36rem] text-xs">
        <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
          <tr>
            <th className="px-3 py-2.5 font-semibold">Ketentuan</th>
            <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">{kolomNilai}</th>
            <th className="px-3 py-2.5 font-semibold">Penjelasan</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {data.map((p) => (
            <tr key={p.kode}>
              <td className="px-3 py-2.5 font-medium text-foreground">{p.nama}</td>
              <td className="px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">{nilaiParam(p)}</td>
              <td className="px-3 py-2.5 text-muted-foreground">{p.keterangan ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function PeraturanPage() {
  const [loading, setLoading] = useState(true)
  const [parameter, setParameter] = useState<Parameter[]>([])
  const [grade, setGrade] = useState<GradeBaris[]>([])
  const [tersedia, setTersedia] = useState<Record<string, boolean>>({})
  const [dokumenAktif, setDokumenAktif] = useState<string | null>(null)

  useEffect(() => {
    let batal = false
    const muat = async () => {
      try {
        const [res, ...cek] = await Promise.all([
          api.get("/peraturan"),
          ...DOKUMEN.map((d) => dokumenTersedia(d.file)),
        ])
        if (batal) return
        setParameter(Array.isArray(res.data?.parameter) ? res.data.parameter : [])
        setGrade(Array.isArray(res.data?.grade) ? res.data.grade : [])
        const status = Object.fromEntries(DOKUMEN.map((d, i) => [d.file, Boolean(cek[i])]))
        setTersedia(status)
        setDokumenAktif(DOKUMEN.find((d) => status[d.file])?.file ?? null)
      } catch {
        if (!batal) setParameter([])
      } finally {
        if (!batal) setLoading(false)
      }
    }
    muat()
    return () => {
      batal = true
    }
  }, [])

  const per = useMemo(() => {
    const kat = (k: string) => parameter.filter((p) => p.kategori === k)
    const kode = (k: string) => parameter.find((p) => p.kode === k)
    return { kat, kode }
  }, [parameter])

  const persenP1 = per.kode("PERSEN_P1")?.nilai ?? 0
  const pir = per.kode("PIR")?.nilai ?? 0
  const dasarHukum = parameter.find((p) => p.dasar_hukum)?.dasar_hukum ?? "Peraturan Rektor Universitas Andalas"
  const tl = per.kat("Keterlambatan & Pulang Cepat").filter((p) => p.kode.startsWith("TARIF_TL"))
  const psw = per.kat("Keterlambatan & Pulang Cepat").filter((p) => p.kode.startsWith("TARIF_PSW"))
  const jadwal = per.kat("Jadwal Bulanan")
  const tglJadwal = (k: string) => per.kode(k)?.nilai ?? "-"

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="size-7 animate-spin text-primary" />
        <span className="ml-3 text-sm text-muted-foreground">Memuat peraturan remunerasi P1...</span>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-10">
      <PageHeading
        title="Peraturan Remunerasi P1"
        desc={`Ringkasan ketentuan Remunerasi P1 (Pay for Position) berdasarkan ${dasarHukum}. Angka pada halaman ini mengikuti parameter yang sedang berlaku di sistem.`}
      />

      <div className="grid gap-5 lg:grid-cols-[15rem_1fr]">
        {/* Daftar isi per scope */}
        <nav className="h-max space-y-1 rounded-xl border bg-card p-2 lg:sticky lg:top-20" aria-label="Daftar isi peraturan">
          {SCOPE.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <s.icon className="size-3.5 shrink-0" />
              {s.judul}
            </a>
          ))}
        </nav>

        <div className="min-w-0 space-y-5">
          <Bagian scope={SCOPE[0]} ringkas="Naskah resmi peraturan. Penjelasan di halaman ini adalah ringkasan; bila berbeda, naskah asli yang berlaku.">
            <div className="grid gap-3 sm:grid-cols-2">
              {DOKUMEN.map((d) => (
                <div
                  key={d.file}
                  className={cn(
                    "rounded-lg border p-3.5",
                    dokumenAktif === d.file && "border-primary ring-1 ring-primary"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{d.judul}</p>
                    {tersedia[d.file] ? (
                      <Badge variant="outline" className="shrink-0 border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-[10px] text-emerald-700 dark:text-emerald-300">
                        Tersedia
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="shrink-0 text-[10px] text-muted-foreground">
                        Belum diunggah
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">{d.keterangan}</p>
                  {tersedia[d.file] && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => setDokumenAktif(d.file)}>
                        <BookOpen className="size-3.5" /> Baca di sini
                      </Button>
                      <Button asChild size="sm" variant="ghost" className="h-8 gap-1.5 text-xs">
                        <a href={`/peraturan/${d.file}`} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-3.5" /> Tab baru
                        </a>
                      </Button>
                      <Button asChild size="sm" variant="ghost" className="h-8 gap-1.5 text-xs">
                        <a href={`/peraturan/${d.file}`} download>
                          <Download className="size-3.5" /> Unduh
                        </a>
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {dokumenAktif ? (
              <iframe
                key={dokumenAktif}
                src={`/peraturan/${dokumenAktif}#view=FitH`}
                title="Dokumen peraturan remunerasi"
                className="h-[70vh] w-full rounded-lg border bg-muted/30"
              />
            ) : (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                Dokumen asli peraturan belum diunggah ke sistem. Penjelasan per scope di bawah tetap dapat digunakan sebagai acuan.
              </p>
            )}
          </Bagian>

          <Bagian scope={SCOPE[1]} ringkas="Besaran P1 ditentukan oleh grade jabatan yang telah ditetapkan.">
            <div className="rounded-lg bg-muted/40 p-3.5 text-xs leading-relaxed">
              <p className="font-semibold text-foreground">Rumus dasar</p>
              <p className="mt-1">
                <span className="font-mono">Nilai Jabatan (Rp) = Poin Jabatan × PIR</span> dengan PIR{" "}
                <strong>{rupiah(pir)}</strong> per poin.
              </p>
              <p>
                <span className="font-mono">P1 = Nilai Jabatan × {angka(persenP1)}% × Pengali Status</span>, kemudian dikurangi potongan
                kehadiran dan hukuman disiplin sehingga menjadi <strong>Jumlah Bruto</strong>.
              </p>
              <p className="mt-1 text-muted-foreground">Pajak (PPh21) tidak dihitung di sistem ini; diproses Bendahara di SAKU.</p>
            </div>
            <TabelParameter data={per.kat("Umum")} />
            {grade.length > 0 && (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[30rem] text-xs">
                  <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Grade Jabatan</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Nilai Jabatan / Bulan</th>
                      <th className="px-3 py-2.5 text-right font-semibold">P1 Penuh ({angka(persenP1)}%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {grade.map((g) => (
                      <tr key={g.kode_grade}>
                        <td className="px-3 py-2 font-medium">{g.kode_grade}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rupiah(g.nilai)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{rupiah(Math.round((g.nilai * persenP1) / 100))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Bagian>

          <Bagian scope={SCOPE[2]} ringkas="Persentase P1 yang dibayarkan menurut status kepegawaian.">
            <TabelParameter data={per.kat("Status Kepegawaian & Pengali")} kolomNilai="Dibayar" />
            <p className="text-[11px] text-muted-foreground">Pegawai Tidak Tetap (PTT) bukan penerima P1.</p>
          </Bagian>

          <Bagian scope={SCOPE[3]} ringkas="Potongan per hari kerja tidak hadir. Kode harian: H, DL, TL, C, I, S, A (TD dihitung A), Libur.">
            <TabelParameter data={per.kat("Ketidakhadiran")} kolomNilai="Potongan" />
          </Bagian>

          <Bagian scope={SCOPE[4]} ringkas="Jam kerja 07.30–16.00. Potongan per kejadian menurut lama keterlambatan / pulang sebelum waktunya.">
            <div className="grid gap-4 xl:grid-cols-2">
              <TabelParameter data={tl} kolomNilai="Potongan" />
              <TabelParameter data={psw} kolomNilai="Potongan" />
            </div>
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              <li>Keterlambatan 0–60 menit tidak dipotong bila kekurangan jam kerja diganti pada hari yang sama.</li>
              <li>Jam pulang (OUT) yang tidak tercatat tidak langsung dipotong; Kepegawaian wajib melengkapinya melalui koreksi absensi harian.</li>
              <li>Dinas luar (DL) dihitung hadir dan tidak dipotong.</li>
            </ul>
          </Bagian>

          <Bagian scope={SCOPE[5]} ringkas="Potongan P1 selama masa hukuman disiplin yang disetujui PJ Unit.">
            <TabelParameter data={per.kat("Hukuman Disiplin")} kolomNilai="Potongan" />
          </Bagian>

          <Bagian scope={SCOPE[6]} ringkas="Kondisi yang membuat P1 tidak dibayarkan atau tidak penuh.">
            <TabelParameter data={per.kat("Ambang & Syarat Bayar")} kolomNilai="Ambang" />
          </Bagian>

          <Bagian scope={SCOPE[7]} ringkas="Kapan jabatan/grade baru mulai dipakai dalam perhitungan P1.">
            <TabelParameter data={per.kat("Aturan Perubahan Jabatan")} kolomNilai="Batas" />
            <p className="text-xs text-muted-foreground">
              Usulan perubahan jabatan diajukan Kepegawaian Unit dan berlaku setelah disetujui PJ Unit. Jabatan dosen dan tendik
              memiliki sumber SK yang berbeda; pastikan SK yang dilampirkan sesuai.
            </p>
          </Bagian>

          <Bagian scope={SCOPE[8]} ringkas="Periode P1 adalah bulan absensi; pembayaran dilakukan pada bulan berikutnya.">
            <ol className="grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
              {[
                ["Kepegawaian Unit", `Mengunggah rekap absensi (tgl ${tglJadwal("JADWAL_ABSENSI_MULAI")}–${tglJadwal("JADWAL_ABSENSI_SELESAI")}).`],
                ["PJ Unit", "Menyetujui atau menolak rekap absensi."],
                ["Bendahara Unit", `Menghitung dan mengajukan P1 (tgl ${tglJadwal("JADWAL_PERHITUNGAN_MULAI")}–${tglJadwal("JADWAL_PERHITUNGAN_SELESAI")}).`],
                ["Verifikator", "Memverifikasi atau mengembalikan pengajuan."],
                ["UPT Remunerasi", `Mengesahkan bruto dan menerbitkan amprah (tgl ${tglJadwal("JADWAL_PENGESAHAN_MULAI")}–${tglJadwal("JADWAL_PENGESAHAN_SELESAI")}).`],
                ["Bendahara Unit", "Mencairkan melalui SAKU (pajak dihitung di SAKU)."],
              ].map(([peran, isi], i) => (
                <li key={i} className="rounded-lg border p-3">
                  <p className="font-semibold text-foreground">
                    {i + 1}. {peran}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">{isi}</p>
                </li>
              ))}
            </ol>
            <TabelParameter data={jadwal} kolomNilai="Tanggal" />
          </Bagian>
        </div>
      </div>
    </div>
  )
}
