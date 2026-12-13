export type PegawaiUnit = {
  no?: number
  nip: string
  nama: string
  pangkat: string
  jabatan: string
  grade: string | number
  status: string
  sejak?: string
  aktif?: boolean
  gajiPokok?: number
  potongan?: number
}

export type RiwayatUnit = {
  periode: string
  status: "Draft" | "Diverifikasi" | "Disetujui" | "Amprah Bruto Terbit" | "Diajukan" | "Dikembalikan"
  diajukan: string
  keputusan: string
  kembali: number
  catatan: string
  terkini: string
  status_pelaku?: string
  pelaku?: string | null
}

export type StatusPengajuanUnit = {
  periode: string
  status: "Draft" | "Diajukan" | "Diverifikasi" | "Disetujui" | "Dikembalikan"
  totalPegawai: number
  totalBruto: number
  tanggalPengajuan?: string
  catatan?: string
}
