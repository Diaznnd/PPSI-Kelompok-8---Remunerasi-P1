import { parseStatusSel, selPadaTanggal } from "@/lib/absensiHarian"

export interface HariKalender {
  tanggal: string
  hari: number
  akhirPekan: boolean
  /** Isi sel mentah dari mesin absensi. */
  raw: string
  /** Kode status (H, DL, TD, TL, C, I, S, A, OFF) atau "" bila tidak tercatat. */
  kode: string
}

/** Warna sel kalender & chip per kode status harian. */
export const GAYA_STATUS: Record<string, { sel: string; chip: string }> = {
  H: {
    sel: "border-emerald-200 bg-emerald-50/60 dark:border-emerald-800/60 dark:bg-emerald-950/30",
    chip: "bg-emerald-600 text-white dark:bg-emerald-500",
  },
  DL: {
    sel: "border-sky-200 bg-sky-50/60 dark:border-sky-800/60 dark:bg-sky-950/30",
    chip: "bg-sky-600 text-white dark:bg-sky-500",
  },
  TL: {
    sel: "border-amber-200 bg-amber-50/60 dark:border-amber-800/60 dark:bg-amber-950/30",
    chip: "bg-amber-500 text-white",
  },
  C: {
    sel: "border-violet-200 bg-violet-50/60 dark:border-violet-800/60 dark:bg-violet-950/30",
    chip: "bg-violet-600 text-white dark:bg-violet-500",
  },
  I: {
    sel: "border-violet-200 bg-violet-50/60 dark:border-violet-800/60 dark:bg-violet-950/30",
    chip: "bg-violet-600 text-white dark:bg-violet-500",
  },
  S: {
    sel: "border-orange-200 bg-orange-50/60 dark:border-orange-800/60 dark:bg-orange-950/30",
    chip: "bg-orange-500 text-white",
  },
  TD: {
    sel: "border-rose-200 bg-rose-50/70 dark:border-rose-800/60 dark:bg-rose-950/30",
    chip: "bg-rose-600 text-white dark:bg-rose-500",
  },
  A: {
    sel: "border-rose-200 bg-rose-50/70 dark:border-rose-800/60 dark:bg-rose-950/30",
    chip: "bg-rose-600 text-white dark:bg-rose-500",
  },
  OFF: { sel: "border-border/60 bg-muted/40", chip: "bg-muted text-muted-foreground" },
  "": { sel: "border-dashed border-border bg-card", chip: "bg-muted text-muted-foreground" },
}

export const gayaStatus = (kode: string) => GAYA_STATUS[kode] ?? GAYA_STATUS[""]

/** Susun hari-hari kalender bulan absensi (null = padding awal pekan, Senin sebagai hari pertama). */
export function susunKalender(
  bulanAbsensi: string,
  cells: Record<string, string> | null | undefined
): (HariKalender | null)[] {
  const [th, bl] = bulanAbsensi.split("-").map(Number)
  if (!th || !bl) return []
  const jumlahHari = new Date(th, bl, 0).getDate()
  const offset = (new Date(th, bl - 1, 1).getDay() + 6) % 7
  const hasil: (HariKalender | null)[] = Array.from({ length: offset }, () => null)
  for (let d = 1; d <= jumlahHari; d++) {
    const tanggal = `${bulanAbsensi}-${String(d).padStart(2, "0")}`
    const hariPekan = new Date(th, bl - 1, d).getDay()
    const akhirPekan = hariPekan === 0 || hariPekan === 6
    const raw = selPadaTanggal(cells, tanggal)
    hasil.push({ tanggal, hari: d, akhirPekan, raw, kode: parseStatusSel(raw) || (akhirPekan ? "OFF" : "") })
  }
  return hasil
}

/** Data penanda per tanggal dari server (`penanda_harian`). */
export interface PenandaServer {
  pengaduan?: string
  pengaduan_id?: number
  dikoreksi?: boolean
  /** Sel tendik "IN hh:mm" tanpa "OUT hh:mm" — perlu tindakan Kepegawaian (tanpa potongan PSW). */
  tanpa_jam_pulang?: boolean
}

export type JenisPenanda = "tanpa_jam_pulang" | "pengaduan" | "pengaduan_selesai" | "koreksi"

export interface PenandaHari {
  jenis: JenisPenanda
  label: string
}

/** Warna titik & teks legenda per jenis penanda kalender. */
export const GAYA_PENANDA: Record<JenisPenanda, { titik: string; legenda: string }> = {
  tanpa_jam_pulang: { titik: "bg-rose-600 dark:bg-rose-400", legenda: "Jam pulang (OUT) belum ada" },
  pengaduan: { titik: "bg-amber-500", legenda: "Pengaduan diproses" },
  pengaduan_selesai: { titik: "bg-emerald-600 dark:bg-emerald-400", legenda: "Pengaduan selesai" },
  koreksi: { titik: "bg-primary", legenda: "Dikoreksi Kepegawaian" },
}

const STATUS_PENGADUAN_SELESAI = ["selesai", "ditolak"]

/** Ubah penanda server satu tanggal menjadi daftar titik kalender. */
export function penandaDariServer(p: PenandaServer | undefined): PenandaHari[] {
  if (!p) return []
  const hasil: PenandaHari[] = []
  if (p.tanpa_jam_pulang) {
    hasil.push({ jenis: "tanpa_jam_pulang", label: "Jam pulang (OUT) belum ada — perlu tindakan" })
  }
  if (p.pengaduan) {
    const selesai = STATUS_PENGADUAN_SELESAI.includes(p.pengaduan.toLowerCase())
    hasil.push({
      jenis: selesai ? "pengaduan_selesai" : "pengaduan",
      label: `Pengaduan ${p.pengaduan_id ? `#${p.pengaduan_id} ` : ""}${selesai ? "selesai" : "masih diproses"}`,
    })
  }
  if (p.dikoreksi) hasil.push({ jenis: "koreksi", label: "Dikoreksi oleh Kepegawaian" })
  return hasil
}

/** Jenis penanda yang muncul dalam sebulan (untuk titik di daftar pegawai). */
export function jenisPenandaBulan(penanda: Record<string, PenandaServer> | null | undefined): PenandaHari[] {
  const peta = new Map<JenisPenanda, PenandaHari>()
  Object.values(penanda ?? {}).forEach((p) =>
    penandaDariServer(p).forEach((h) => {
      if (!peta.has(h.jenis)) peta.set(h.jenis, { jenis: h.jenis, label: GAYA_PENANDA[h.jenis].legenda })
    })
  )
  return (Object.keys(GAYA_PENANDA) as JenisPenanda[]).filter((j) => peta.has(j)).map((j) => peta.get(j)!)
}
