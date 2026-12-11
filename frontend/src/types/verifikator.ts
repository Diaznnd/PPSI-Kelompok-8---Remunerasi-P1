export type StatusVerif =
  | "Diajukan"
  | "Dikembalikan"
  | "Diverifikasi"
  | "Amprah Bruto Terbit"
  | "Disetujui"
  | "Diteruskan"
  | "Ditetapkan"

export type PenandaPegawai =
  | "Jabatan berubah"
  | "Tidak layak bayar"
  | "Hukdis aktif"
export type KategoriValidasi =
  | "kehadiran"
  | "hukdis"
  | "jabatan"
  | "syarat"
  | "tidakWajar"

export type PotonganRincian = { label: string; nominal: number }

export type PegawaiPengajuan = {
  nip: string
  nama: string
  gol?: string
  jabatan: string
  grade: number | string
  status: string
  hariKerja: number
  hadir?: number
  tidakHadir: number
  potKehadiran: string
  potHukdis: string
  gross: number
  totalPotonganRp?: number
  remGrade?: number
  p1?: number
  penguranganHadirRp?: number
  cpnsRp?: number
  cptRp?: number
  tubelRp?: number
  skpCapaian?: number
  presensi?: {
    hariKerja?: number
    tl?: number[]
    psw?: number[]
    sakit?: number
    bersalin12?: number
    bersalin3?: number
    bersalin4?: number
    penting?: number
    besar?: number
    alfa?: number
  }
  setelahPotongan: number
  penanda?: PenandaPegawai
  kategori: KategoriValidasi[]
  nilaiJabatan: number
  pir: number
  porsi: number
  pengali: number
  potongan: PotonganRincian[]
  presensiDetail?: {
    hari_kerja: number
    hadir: number
    tidak_hadir: number
    cuti_izin: number
    cuti_sakit: number
    cuti_tahunan: number
    izin: number
    alfa: number
    tugas_kedinasan: number
    tl: number
    psw: number
    alasan_koreksi?: string | null
  }
  riwayatJabatan?: { judul: string; ket: string }
  catatanBendahara?: string
  /** Hukuman disiplin yang dipakai dalam perhitungan P1 pegawai ini. */
  hukdis_info?: {
    id: number
    tingkat: string
    jenis: string
    nomor_sk: string
    mulai?: string | null
    berakhir?: string | null
    ada_sk: boolean
    keterangan?: string | null
  } | null
}

export type RiwayatKejadian = {
  ke: number
  judul: string
  waktu: string
  oleh: string
  catatan?: string
  selesai?: boolean
}

export type PengajuanP1 = {
  id: string
  unit: string
  periode: string
  jumlahPegawai: number
  totalGross: number
  totalPotongan: number
  totalSetelah: number
  tanggalDiajukan: string
  waktuDiajukan: string
  bendahara: string
  status: StatusVerif
  ke: number
  tertahanHari?: number
  diperbarui: string
  riwayat: RiwayatKejadian[]
  pegawai?: PegawaiPengajuan[]
  sudah_diverifikasi?: boolean
  bisa_memutuskan?: boolean
  /** ID dokumen amprah bila P1 sudah disahkan UPT */
  amprah_id?: number | null
}

export type UsulanJabatan = {
  id: string
  nip: string
  nama: string
  unit: string
  statusKepegawaian?: string
  jenis: string
  jabatanLama: string
  gradeLama: number | string
  nilaiLama?: number
  jabatanBaru: string
  gradeBaru: number | string
  nilaiBaru?: number
  tmt?: string
  berlakuLama?: string
  berlakuBaru?: string
  alasan: string
  dokumen?: any
  status: "Diajukan" | "Disetujui" | "Dikembalikan" | "Diverifikasi" | string
  catatan?: string
  diajukanPada?: string
  diajukan?: string
  diajukanOleh?: string
  dasar?: string
  penanda?: string
  dampak?: any
  diperbarui?: string
  riwayat?: any[]
  mulai?: string
}

export type AuditPerubahan = {
  field: string
  label: string
  sebelum: string
  sesudah: string
  berubah: boolean
}

export type Audit = {
  id: string
  tanggal?: string
  waktu: string
  pelaku?: string
  aktor?: string
  peran: string
  aksi?: string
  tindakan?: string
  objek: string
  judul?: string
  sebelum?: { judul: string; ket: string } | null
  sesudah?: { judul: string; ket: string } | null
  /** Rincian nilai_sebelum → nilai_sesudah asli dari jejak audit */
  perubahan?: AuditPerubahan[]
  peran_kode?: string
  nip_pelaku?: string | null
  alasan?: string
  detail?: string
  status?: "Berhasil" | "Peringatan" | "Gagal"
}

export const RINGKASAN_VALIDASI: { key: KategoriValidasi; label: string; jumlah: number }[] = [
  { key: "kehadiran", label: "Kehadiran < 50%", jumlah: 0 },
  { key: "hukdis", label: "Hukuman disiplin aktif", jumlah: 0 },
  { key: "jabatan", label: "Jabatan/grade berubah", jumlah: 0 },
  { key: "syarat", label: "Tidak memenuhi syarat", jumlah: 0 },
  { key: "tidakWajar", label: "Baris tidak wajar", jumlah: 0 },
]

export const DAFTAR_PERIKSA = [
  { id: "presensi", label: "Presensi lengkap", awal: true },
  { id: "jabatan", label: "Jabatan dan grade sesuai riwayat resmi", awal: true },
  { id: "status", label: "Status dan pengali sesuai", awal: true },
  { id: "potongan", label: "Potongan sesuai tabel pedoman", awal: false },
  { id: "nol", label: "Pegawai tidak layak bayar bernilai Rp 0", awal: true },
]
