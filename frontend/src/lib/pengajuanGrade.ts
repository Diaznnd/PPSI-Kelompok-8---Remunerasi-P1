import { api } from "@/lib/api"

export type JenisPengajuan = "kenaikan_jabatan_fungsional" | "pengangkatan_pengelola" | "berakhir_pengelola"

export const LABEL_JENIS: Record<JenisPengajuan, string> = {
  kenaikan_jabatan_fungsional: "Kenaikan Jabatan Fungsional",
  pengangkatan_pengelola: "Pengangkatan Jabatan Pengelola (Struktural/Tugas Tambahan)",
  berakhir_pengelola: "Berakhirnya Jabatan Pengelola (Struktural/Tugas Tambahan)",
}

type Berkas = { id: number; nama_file: string; ukuran_kb: number } | null

/** Pengajuan perubahan jabatan oleh pegawai (selaras PengajuanGradeService::format). */
export type PengajuanGrade = {
  id: number
  nip: string
  nama: string
  jenis_pegawai: "Dosen" | "Tendik" | null
  jabatan_lama: string | null
  grade_lama: string | null
  jabatan_baru: string | null
  grade_baru: string | null
  nilai_lama: number
  nilai_baru: number
  jenis: string | null
  jenis_label: string
  berlaku_p1: string | null
  nomor_sk: string | null
  nomor_pak: string | null
  dicocokkan_sumber: string | null
  sumber_resmi: "SISTER" | "SIASN" | null
  tanggal_berlaku: string | null
  alasan: string | null
  status: string
  status_label: string
  catatan_kepegawaian: string | null
  catatan_pj: string | null
  pelaku: string | null
  pelaku_at: string | null
  diajukan_at: string | null
  dokumen_sk: Berkas
  dokumen_spmt: Berkas
  dokumen_pak: Berkas
  jejak: { label: string; waktu: string; oleh: string }[]
}

export const WARNA_STATUS_GRADE: Record<string, string> = {
  diajukan_pegawai: "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200",
  menunggu_pj: "border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200",
  disetujui_pj: "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200",
  ditetapkan: "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200",
  ditolak_kepegawaian: "border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200",
  ditolak_pj: "border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200",
  dibatalkan: "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-600 dark:text-slate-300",
}

/** Buka berkas (butuh token) di tab baru lewat blob URL. */
export async function bukaBerkas(url: string): Promise<void> {
  const res = await api.get(url, { responseType: "blob" })
  const objek = URL.createObjectURL(res.data as Blob)
  window.open(objek, "_blank", "noopener")
  window.setTimeout(() => URL.revokeObjectURL(objek), 60_000)
}

/** Pesan galat validasi pertama dari respons Laravel. */
export function pesanGalat(error: unknown, bawaan: string): string {
  const data = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data
  const pertama = data?.errors ? Object.values(data.errors)[0]?.[0] : undefined
  return pertama || data?.message || bawaan
}

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]

/**
 * Perkiraan bulan P1 (Pasal 16 ayat 4), batas tanggal yang sama untuk mulai dan berakhir:
 * - jabatan baru: SPMT tanggal 1 s.d. batas → dihitung bulan itu, setelahnya → bulan berikutnya;
 * - jabatan pengelola berakhir: TMT tanggal 1 s.d. batas → bulan itu sudah tidak dihitung,
 *   setelahnya → bulan itu masih dihitung, berhenti bulan berikutnya.
 */
export function perkiraanBerlakuP1(jenis: JenisPengajuan, tanggal: string, batas: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal)
  if (!m) return null
  let tahun = Number(m[1])
  let bulan = Number(m[2]) - 1
  if (Number(m[3]) > batas) {
    bulan += 1
    if (bulan > 11) {
      bulan = 0
      tahun += 1
    }
  }
  return jenis === "berakhir_pengelola" ? `Tidak dihitung lagi mulai P1 ${BULAN[bulan]} ${tahun}` : `Dihitung mulai P1 ${BULAN[bulan]} ${tahun}`
}
