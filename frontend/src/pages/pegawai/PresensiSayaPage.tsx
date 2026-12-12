import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import {
  CalendarCheck2,
  CalendarDays,
  Clock,
  Info,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  MousePointerClick,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeading, Panel, PanelTitle } from "@/components/pegawai/shared"
import { KalenderAbsensi } from "@/components/absensi/KalenderAbsensi"
import { gayaStatus, penandaDariServer, susunKalender, type PenandaServer } from "@/components/absensi/kalender"
import { jamTercatat, labelBulanAbsensi, labelStatusHarian, labelTanggalPanjang } from "@/lib/absensiHarian"
import { cn } from "@/lib/utils"
import { pegawaiService } from "@/services/pegawaiService"

interface PresensiSayaItem {
  id: number
  periode: string
  periode_kode: string
  bulan_absensi?: string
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
  penanda_harian?: Record<string, PenandaServer>
}

interface PengaduanTanggal {
  id: number
  tanggal_absensi?: string | null
  status: string
  status_diajukan_label?: string
  koreksi_diterapkan?: boolean
}

const PENGADUAN_SELESAI = ["Selesai", "Ditolak"]

export default function PresensiSayaPage() {
  const [items, setItems] = useState<PresensiSayaItem[]>([])
  const [pengaduan, setPengaduan] = useState<PengaduanTanggal[]>([])
  const [selectedKode, setSelectedKode] = useState<string>("")
  const [tanggalDipilih, setTanggalDipilih] = useState<string>("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      pegawaiService.getPresensiSaya().catch(() => ({ data: [] })),
      pegawaiService.getPengaduanList().catch(() => []),
    ])
      .then(([res, daftarPengaduan]) => {
        const list = Array.isArray(res?.data) ? (res.data as PresensiSayaItem[]) : []
        setItems(list)
        setPengaduan((Array.isArray(daftarPengaduan) ? daftarPengaduan : []) as unknown as PengaduanTanggal[])
        if (list.length > 0) setSelectedKode(list[0].periode_kode)
      })
      .finally(() => setLoading(false))
  }, [])

  const aktif = useMemo(
    () => items.find((x) => x.periode_kode === selectedKode) ?? items[0] ?? null,
    [items, selectedKode]
  )

  const isDosen = String(aktif?.jenis || "").toLowerCase() === "dosen"
  const adaHarian = !!aktif?.daily_cells && Object.keys(aktif.daily_cells).length > 0
  const bulanAbsensi = aktif?.bulan_absensi ?? ""

  const kalender = useMemo(
    () => (bulanAbsensi ? susunKalender(bulanAbsensi, aktif?.daily_cells) : []),
    [bulanAbsensi, aktif?.daily_cells]
  )

  const pengaduanPerTanggal = useMemo(() => {
    const peta = new Map<string, PengaduanTanggal>()
    pengaduan.forEach((p) => {
      if (p.tanggal_absensi && !peta.has(p.tanggal_absensi)) peta.set(p.tanggal_absensi, p)
    })
    return peta
  }, [pengaduan])

  const hariTerpilih = kalender.find((k) => k?.tanggal === tanggalDipilih) ?? null
  const pengaduanTerpilih = tanggalDipilih ? pengaduanPerTanggal.get(tanggalDipilih) : undefined
  const pengaduanMasihAktif = !!pengaduanTerpilih && !PENGADUAN_SELESAI.includes(pengaduanTerpilih.status)

  const ringkasan = aktif
    ? [
        { label: "Hari Kerja", nilai: aktif.hari_kerja, warna: "text-foreground" },
        { label: "Hadir", nilai: aktif.hadir, warna: "text-emerald-700 dark:text-emerald-300" },
        { label: "Dinas Luar (DL)", nilai: aktif.tugas_kedinasan, warna: "text-sky-700 dark:text-sky-300" },
        { label: "Cuti / Izin / Sakit", nilai: aktif.cuti_izin, warna: "text-violet-700 dark:text-violet-300" },
        { label: "Alpa", nilai: aktif.tidak_hadir, warna: "text-rose-700 dark:text-rose-300" },
        ...(!isDosen
          ? [
              { label: "Terlambat (TL)", nilai: aktif.tl_total, warna: "text-amber-700 dark:text-amber-300" },
              { label: "Pulang Cepat (PSW)", nilai: aktif.psw_total, warna: "text-amber-700 dark:text-amber-300" },
            ]
          : []),
      ]
    : []

  const statusBadge = (st: string) => {
    if (st === "disetujui") {
      return (
        <Badge variant="outline" className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200">
          Disetujui PJ Unit (Final)
        </Badge>
      )
    }
    if (st === "menunggu_approval" || st === "diajukan") {
      return (
        <Badge variant="outline" className="border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200">
          Menunggu ACC PJ Unit
        </Badge>
      )
    }
    if (st === "ditolak" || st === "dikembalikan") {
      return (
        <Badge variant="outline" className="border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200">
          Dikembalikan PJ Unit
        </Badge>
      )
    }
    return (
      <Badge variant="outline" className="border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200">
        Draft (Belum Diajukan ke PJ Unit)
      </Badge>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Rekap Absensi Saya"
        desc="Periksa kehadiran Anda per tanggal. Jika ada tanggal yang tidak sesuai (mis. dinas luar tercatat Alpa), pilih tanggalnya lalu ajukan pengaduan."
        action={
          items.length > 0 ? (
            <Select
              value={aktif?.periode_kode || ""}
              onValueChange={(v) => {
                setSelectedKode(v)
                setTanggalDipilih("")
              }}
            >
              <SelectTrigger className="w-52 text-xs">
                <SelectValue placeholder="Pilih periode" />
              </SelectTrigger>
              <SelectContent>
                {items.map((x) => (
                  <SelectItem key={x.periode_kode} value={x.periode_kode}>
                    Periode bayar {x.periode}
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
        <>
          <Panel className="space-y-4">
            <PanelTitle
              icon={CalendarCheck2}
              title={`Absensi ${bulanAbsensi ? labelBulanAbsensi(bulanAbsensi) : aktif.periode}`}
              desc={`Dasar perhitungan P1 periode bayar ${aktif.periode}`}
              right={statusBadge(aktif.status_approval)}
            />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {ringkasan.map((r) => (
                <div key={r.label} className="rounded-lg border bg-muted/20 px-3 py-2.5">
                  <p className="text-[11px] text-muted-foreground">{r.label}</p>
                  <p className={cn("mt-0.5 text-xl font-bold tabular-nums", r.warna)}>
                    {r.nilai}
                    <span className="ml-1 text-xs font-medium text-muted-foreground">
                      {r.label.startsWith("Terlambat") || r.label.startsWith("Pulang") ? "kali" : "hari"}
                    </span>
                  </p>
                </div>
              ))}
            </div>

            {aktif.dikoreksi && aktif.alasan_koreksi && (
              <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-xs">
                <Info className="mt-0.5 size-4 shrink-0 text-slate-500 dark:text-slate-400" />
                <p className="text-muted-foreground">
                  <span className="font-medium text-foreground">Catatan Koreksi Kepegawaian:</span> {aktif.alasan_koreksi}
                </p>
              </div>
            )}
          </Panel>

          {!adaHarian ? (
            <Panel className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <CalendarDays className="size-8 text-muted-foreground/50" />
              <p className="text-sm font-medium text-foreground">Rincian harian belum tersedia</p>
              <p className="max-w-md text-xs text-muted-foreground">
                Rekap periode ini hanya berisi ringkasan. Hubungi Bidang Kepegawaian unit Anda bila perlu memeriksa
                kehadiran per tanggal.
              </p>
            </Panel>
          ) : (
            <div className="grid gap-6 lg:grid-cols-3">
              <Panel className="space-y-4 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-semibold">
                    <CalendarDays className="size-4 text-primary" /> Kalender Kehadiran
                  </h2>
                  <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <MousePointerClick className="size-3.5" /> Klik tanggal untuk melihat rincian
                  </p>
                </div>

                <KalenderAbsensi
                  bulanAbsensi={bulanAbsensi}
                  cells={aktif.daily_cells}
                  tampilkanJam={!isDosen}
                  tanggalDipilih={tanggalDipilih}
                  onPilih={(h) => setTanggalDipilih(h.tanggal)}
                  penanda={(t) => penandaDariServer(aktif.penanda_harian?.[t])}
                />
              </Panel>

              <Panel className="space-y-4 lg:sticky lg:top-4 lg:self-start">
                {!hariTerpilih ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                    <MousePointerClick className="size-7 text-muted-foreground/50" />
                    <p className="text-sm font-medium">Pilih tanggal di kalender</p>
                    <p className="text-xs text-muted-foreground">
                      Rincian status, jam masuk/pulang, dan tombol pengaduan akan tampil di sini.
                    </p>
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="text-xs text-muted-foreground">Rincian tanggal</p>
                      <h3 className="font-semibold leading-snug">{labelTanggalPanjang(hariTerpilih.tanggal)}</h3>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-xs font-bold",
                          gayaStatus(hariTerpilih.kode).chip
                        )}
                      >
                        {hariTerpilih.kode || "—"}
                      </span>
                      <span className="text-sm font-medium">{labelStatusHarian(hariTerpilih.kode)}</span>
                    </div>

                    {!isDosen && hariTerpilih.kode !== "OFF" && (
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg border bg-muted/20 px-3 py-2">
                          <p className="flex items-center gap-1 text-muted-foreground">
                            <LogIn className="size-3.5" /> Masuk
                          </p>
                          <p className="mt-0.5 font-mono font-semibold">{jamTercatat(hariTerpilih.raw).masuk || "—"}</p>
                        </div>
                        <div className="rounded-lg border bg-muted/20 px-3 py-2">
                          <p className="flex items-center gap-1 text-muted-foreground">
                            <LogOut className="size-3.5" /> Pulang
                          </p>
                          <p className="mt-0.5 font-mono font-semibold">{jamTercatat(hariTerpilih.raw).pulang || "—"}</p>
                        </div>
                      </div>
                    )}

                    {hariTerpilih.raw && (
                      <div className="rounded-lg border border-dashed px-3 py-2 text-[11px] text-muted-foreground">
                        <p className="mb-0.5 flex items-center gap-1 font-medium text-foreground">
                          <Clock className="size-3.5" /> Data mesin absensi
                        </p>
                        <p className="whitespace-pre-line font-mono">{hariTerpilih.raw}</p>
                      </div>
                    )}

                    {pengaduanTerpilih && (
                      <Link
                        to={`/pegawai/pengaduan/${pengaduanTerpilih.id}`}
                        className="block rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs hover:bg-primary/10"
                      >
                        <p className="font-medium text-foreground">Pengaduan untuk tanggal ini: {pengaduanTerpilih.status}</p>
                        {pengaduanTerpilih.status_diajukan_label && (
                          <p className="text-muted-foreground">Diajukan menjadi: {pengaduanTerpilih.status_diajukan_label}</p>
                        )}
                        {PENGADUAN_SELESAI.includes(pengaduanTerpilih.status) && (
                          <p className={pengaduanTerpilih.koreksi_diterapkan ? "font-medium text-emerald-700 dark:text-emerald-400" : "font-medium text-amber-700 dark:text-amber-400"}>
                            {pengaduanTerpilih.koreksi_diterapkan
                              ? "Koreksi diterapkan: absensi tanggal ini sudah diperbaiki."
                              : "Absensi tidak diubah. Baca tanggapan Kepegawaian untuk alasannya."}
                          </p>
                        )}
                        <p className="mt-0.5 font-medium text-primary">Lihat pengaduan →</p>
                      </Link>
                    )}

                    {aktif.bisa_pengaduan ? (
                      hariTerpilih.akhirPekan ? (
                        <p className="text-xs text-muted-foreground">Hari libur akhir pekan tidak dapat diadukan.</p>
                      ) : pengaduanMasihAktif ? (
                        <p className="text-xs text-muted-foreground">
                          Pengaduan untuk tanggal ini masih diproses Kepegawaian.
                        </p>
                      ) : (
                        <Button asChild className="w-full gap-1.5">
                          <Link
                            to={`/pegawai/pengaduan/baru?periode=${encodeURIComponent(aktif.periode_kode)}&tanggal=${hariTerpilih.tanggal}`}
                          >
                            <MessageSquare className="size-4" /> Ajukan Pengaduan Tanggal Ini
                          </Link>
                        </Button>
                      )
                    ) : (
                      <p className="flex items-start gap-2 text-xs text-muted-foreground">
                        <Lock className="mt-0.5 size-3.5 shrink-0" />
                        Rekap periode ini sudah disetujui PJ Unit, pengaduan ditutup.
                      </p>
                    )}
                  </>
                )}
              </Panel>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border bg-muted/25 px-4 py-3 text-xs text-muted-foreground">
            {aktif.bisa_pengaduan ? (
              <>
                <Info className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Pengaduan dibuka selama rekap belum disetujui PJ Unit. Lampiran bukti (surat tugas, surat sakit, izin, atau
                  cuti) wajib untuk pengajuan status TD, S, I, dan C.
                </span>
              </>
            ) : (
              <>
                <Lock className="mt-0.5 size-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                <span>
                  Rekap absensi periode ini telah disetujui Penanggung Jawab Unit (Final), sehingga pengaduan perubahan
                  absensi sudah ditutup.
                </span>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
