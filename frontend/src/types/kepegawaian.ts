export type JenisPegawai = "Dosen" | "Tenaga Kependidikan"
export type StatusPegawai = "PNS" | "PT" | "CPNS" | "CPT" | "CPT-PTNBH" | "PTT"
export const JENIS_PEGAWAI: JenisPegawai[] = ["Dosen", "Tenaga Kependidikan"]
export const STATUS_PEGAWAI: [StatusPegawai, number][] = [
  ["PNS", 100],
  ["PT", 100],
  ["CPNS", 80],
  ["CPT", 80],
  ["CPT-PTNBH", 80],
  ["PTT", 0],
]
export const pengaliDari = (s: StatusPegawai) =>
  STATUS_PEGAWAI.find(([k]) => k === s)?.[1] ?? 100
export const GOLONGAN = [
  "I/a", "I/b", "I/c", "I/d",
  "II/a", "II/b", "II/c", "II/d",
  "III/a", "III/b", "III/c", "III/d",
  "IV/a", "IV/b", "IV/c", "IV/d", "IV/e",
]

export const PANGKAT_BY_GOLONGAN: Record<string, string> = {
  "I/a": "Juru Muda",
  "I/b": "Juru Muda Tk. I",
  "I/c": "Juru",
  "I/d": "Juru Tk. I",
  "II/a": "Pengatur Muda",
  "II/b": "Pengatur Muda Tk. I",
  "II/c": "Pengatur",
  "II/d": "Pengatur Tk. I",
  "III/a": "Penata Muda",
  "III/b": "Penata Muda Tk. I",
  "III/c": "Penata",
  "III/d": "Penata Tk. I",
  "IV/a": "Pembina",
  "IV/b": "Pembina Tk. I",
  "IV/c": "Pembina Utama Muda",
  "IV/d": "Pembina Utama Madya",
  "IV/e": "Pembina Utama",
}

export function normalisasiGolongan(val?: string | null): string {
  if (!val) return "III/a"
  const match = val.match(/\b(IV|III|II|I)\s*[/.]\s*([a-e])\b/i)
  if (match) {
    const kode = `${match[1].toUpperCase()}/${match[2].toLowerCase()}`
    if (GOLONGAN.includes(kode)) return kode
  }
  return GOLONGAN.includes(val.trim()) ? val.trim() : "III/a"
}
export const JABATAN_MASTER = [
  "Asisten Ahli",
  "Lektor",
  "Lektor Kepala",
  "Guru Besar",
  "Pranata Komputer",
  "Pengelola Data dan Informasi",
  "Analis Kepegawaian Ahli Muda",
  "Teknisi Laboratorium",
]
export const JENIS_USULAN = [
  "Kenaikan Jabatan Fungsional",
  "Promosi / Tugas Tambahan",
  "Mutasi Unit Kerja",
  "Selesai Tugas Tambahan",
] as const
export const KATEGORI_ADU = [
  "Hasil perhitungan",
  "Presensi",
  "Potongan",
  "Jabatan/grade",
  "Lainnya",
]
export const TINGKAT_HUKUMAN = { Ringan: 0, Sedang: 25, Berat: 100 } as const
export type TingkatHukuman = keyof typeof TINGKAT_HUKUMAN

export type OpsiJenisHukuman = {
  label: string
  durasiBulan: number | null
  permanen?: boolean
}

export const JENIS_HUKUMAN_BY_TINGKAT: Record<TingkatHukuman, OpsiJenisHukuman[]> = {
  Ringan: [
    { label: "Teguran lisan", durasiBulan: null },
    { label: "Teguran tertulis", durasiBulan: null },
    { label: "Pernyataan tidak puas secara tertulis", durasiBulan: null },
  ],
  Sedang: [
    { label: "Pemotongan tunjangan kinerja/P1 sebesar 25% selama 6 bulan", durasiBulan: 6 },
    { label: "Pemotongan tunjangan kinerja/P1 sebesar 25% selama 9 bulan", durasiBulan: 9 },
    { label: "Pemotongan tunjangan kinerja/P1 sebesar 25% selama 12 bulan", durasiBulan: 12 },
  ],
  Berat: [
    { label: "Penurunan jabatan setingkat lebih rendah selama 12 bulan", durasiBulan: 12 },
    { label: "Pembebasan dari jabatannya menjadi jabatan pelaksana selama 12 bulan", durasiBulan: 12 },
    { label: "Pemberhentian dengan hormat tidak atas permintaan sendiri sebagai PNS", durasiBulan: null, permanen: true },
  ],
}

export const JENIS_HUKUMAN = [
  ...JENIS_HUKUMAN_BY_TINGKAT.Ringan.map((x) => x.label),
  ...JENIS_HUKUMAN_BY_TINGKAT.Sedang.map((x) => x.label),
  ...JENIS_HUKUMAN_BY_TINGKAT.Berat.map((x) => x.label),
]

export const inisial = (nama: string) =>
  nama
    .split(" ")
    .filter((w) => !w.includes("."))
    .map((w) => w.replace(/,/g, ""))
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase()

const iso = (y: number, m: number, d: number) => new Date(y, m - 1, d)
export const tglID = (isoStr: string) => {
  if (!isoStr) return "-"
  const [y, m, d] = isoStr.split("-").map(Number)
  if (!y || !m || !d) return isoStr
  return iso(y, m, d).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

export const hariInklusif = (a: string, b: string) => {
  if (!a || !b) return 0
  const [y1, m1, d1] = a.split("-").map(Number)
  const [y2, m2, d2] = b.split("-").map(Number)
  return (
    Math.round((iso(y2, m2, d2).getTime() - iso(y1, m1, d1).getTime()) / 86400000) + 1
  )
}

export type PegawaiKep = {
  id?: number
  nip: string
  nama: string
  email: string
  jenis: JenisPegawai
  status: StatusPegawai
  golongan: string
  jabatan: string
  grade: number | string
  tmt: string
  aktif: boolean
  alasanNonaktif?: string
  status_tugas_belajar?: "aktif" | "tugas_belajar"
  sk_tugas_belajar?: string
  tgl_mulai_tubel?: string
  tgl_selesai_tubel?: string
}

export type StatusUsulan =
  | "Diajukan"
  | "Menunggu PJ Unit"
  | "Disetujui PJ Unit"
  | "Ditolak PJ Unit"
  | "Dikembalikan"
  | "Disetujui Verifikator"
  | "Ditetapkan"
export type JejakUsulan = {
  label: string
  waktu: string
  oleh: string
  catatan?: string
}

export type UsulanKep = {
  id: string
  nip: string
  nama: string
  lama: { jabatan: string; grade: number | string }
  baru: { jabatan: string; grade: number | string }
  jenis: string
  mulai: string
  alasan: string
  status: StatusUsulan
  sk?: string
  spmt?: string
  jejak: JejakUsulan[]
  catatanKembali?: string
  rawId?: number | string
}

export type BarisPresensi = {
  nip: string
  nama: string
  hariKerja: number
  hadir: number
  tidakHadir: number
  cuti: number
  persenPotongan?: number
}

export type StatusHukuman = "Aktif" | "Akan berlaku" | "Berakhir" | "Selesai" | "Menunggu persetujuan" | "Ditolak" | "Dibatalkan"
export type StatusPersetujuanHukuman = "menunggu_persetujuan" | "disetujui" | "ditolak" | "dibatalkan"
export type Hukuman = {
  id: string
  nip: string
  nama: string
  jenis: string
  tingkat: TingkatHukuman
  sk?: string
  nomor_sk?: string
  nomorSK?: string
  tglSK?: string
  mulai?: string
  berakhir?: string
  tglMulai?: string
  tglSelesai?: string
  alasan?: string
  uraian?: string
  potongan?: number
  status?: StatusHukuman
  raw_id?: number
  potongan_p1?: number
  perubahan_jabatan?: boolean
  status_persetujuan?: StatusPersetujuanHukuman
  bisa_diubah?: boolean
  bisa_dibatalkan?: boolean
  ada_sk?: boolean
  sk_nama?: string | null
  diputuskan_at?: string | null
  /** Nama PJ Unit yang menyetujui/menolak. */
  diputuskan_oleh_nama?: string | null
  catatan_keputusan?: string | null
  dibatalkan_at?: string | null
  alasan_pembatalan?: string | null
  jabatan_asal?: JabatanRingkas | null
  jabatan_tujuan?: JabatanRingkas | null
  jabatan_tujuan_id?: number | null
  perlu_tinjau_pemulihan?: boolean
  pemulihan_ditinjau_at?: string | null
  catatan_pemulihan?: string | null
}

export type JabatanRingkas = { id: number; nama: string; grade?: string | null; nilai?: number }

/** Kategori jabatan non-pengelola: tujuan "pembebasan dari jabatan" (selaras HukumanDisiplin::KATEGORI_PELAKSANA). */
export const KATEGORI_PELAKSANA = ["dosen_fungsional", "tendik_fungsional_pelaksana", "dokter"]

const LABEL_PERSETUJUAN: Partial<Record<StatusPersetujuanHukuman, StatusHukuman>> = {
  menunggu_persetujuan: "Menunggu persetujuan",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
}

/** Status hukuman: hanya yang disetujui PJ Unit yang bisa Aktif/Akan berlaku/Berakhir. */
export const statusHukuman = (hOrMulai: any, tglSelesai?: string): StatusHukuman => {
  const persetujuan = typeof hOrMulai === "object" ? (hOrMulai?.status_persetujuan as StatusPersetujuanHukuman | undefined) : undefined
  if (persetujuan && LABEL_PERSETUJUAN[persetujuan]) return LABEL_PERSETUJUAN[persetujuan]!
  const mulai = typeof hOrMulai === "string" ? hOrMulai : (hOrMulai?.mulai || hOrMulai?.tglMulai || "")
  const berakhir = typeof hOrMulai === "string" ? (tglSelesai || "") : (hOrMulai?.berakhir || hOrMulai?.tglSelesai || "")
  const now = new Date().toISOString().split("T")[0]
  if (!mulai) return "Berakhir"
  if (now < mulai) return "Akan berlaku"
  if (!berakhir) return "Aktif"
  if (now > berakhir) return "Berakhir"
  return "Aktif"
}

export const progresHukuman = (hOrMulai: any, tglSelesai?: string) => {
  const mulai = typeof hOrMulai === "string" ? hOrMulai : (hOrMulai?.mulai || hOrMulai?.tglMulai || "")
  const berakhir = typeof hOrMulai === "string" ? (tglSelesai || "") : (hOrMulai?.berakhir || hOrMulai?.tglSelesai || "")
  if (!mulai) return 0
  const now = new Date().toISOString().split("T")[0]
  if (now < mulai) return 0
  if (!berakhir) return 1
  const total = hariInklusif(mulai, berakhir)
  if (now > berakhir) return 1
  const berlalu = hariInklusif(mulai, now)
  return Math.min(1, Math.max(0, berlalu / (total || 1)))
}

export type StatusAduan = "Menunggu" | "Ditanggapi" | "Selesai" | "Diajukan" | "Diteruskan"
export type AduanKep = {
  id: string
  raw_id?: number
  nip: string
  nama: string
  kategori: string
  deskripsi?: string
  isi?: string
  masuk?: string
  periode?: string
  pengajuan?: string
  tglDiajukan?: string
  status: StatusAduan
  tingkat?: string
  penanganan?: string
  tanggapan?: string
  tglTanggapan?: string
  oleh?: string
  tanggal_absensi?: string | null
  koreksi_diterapkan?: boolean
}

export type RiwayatImpor = {
  periode: string
  file: string
  pegawai: number
  error: number
  oleh: string
  durasi: string
  status: string
}

export type StatusImpor = {
  periode: string
  pegawai: number
  error: number
  waktu: string
}

export const REKAP_CUTI: {
  nip: string
  nama: string
  jenis: string
  mulai: string
  selesai: string
  durasi: string
}[] = []

export const hitungPresensi = (
  rOrHadir: BarisPresensi | any | number,
  hukumanOrTidakHadir?: Set<string> | number,
  hariKerjaArg?: number
) => {
  let hadir = 0
  let tidakHadir = 0
  let hariKerja = 22
  let nip = ""

  if (typeof rOrHadir === "object" && rOrHadir !== null) {
    hadir = Number(rOrHadir.hadir || 0)
    tidakHadir = Number(rOrHadir.tidakHadir || 0)
    hariKerja = Number(rOrHadir.hariKerja || 22)
    nip = rOrHadir.nip || ""
  } else {
    hadir = Number(rOrHadir || 0)
    tidakHadir = Number(hukumanOrTidakHadir || 0)
    hariKerja = Number(hariKerjaArg || 22)
  }

  const isHukdisAktif =
    hukumanOrTidakHadir instanceof Set ? hukumanOrTidakHadir.has(nip) : false

  const persenFisik = hariKerja > 0 ? (tidakHadir / hariKerja) * 100 : 0
  const remNol = persenFisik > 50
  const pot = remNol ? 100 : (rOrHadir as any)?.persenPotongan ?? (rOrHadir as any)?.pot ?? tidakHadir * 1.5
  const persenPotongan = pot

  let status = "Valid"
  if (remNol) status = "Kehadiran < 50%"
  else if (isHukdisAktif) status = "Hukdis Aktif"
  else if (pot > 0) status = "Ada Potongan"

  return {
    pot,
    status,
    persenFisik,
    remNol,
    persenPotongan,
    r: typeof rOrHadir === "object" ? rOrHadir : { hadir, tidakHadir, hariKerja, nip },
  }
}
