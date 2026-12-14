import { api } from "@/lib/api"

export type RolePengaduanGrade =
  | "pegawai"
  | "kepegawaian"
  | "bendahara"
  | "verifikator"
  | "pj-unit"
  | "upt-remunerasi"

export interface GradeOpsi {
  id: number
  kode_grade: string
  nilai: number
}

export interface JabatanOpsi {
  id: number
  nama_jabatan: string
  jenis: string
  kelompok?: "fungsional" | "pengelola"
  untuk_jenis?: "Dosen" | "Tendik" | "Semua"
  grade_id: number
  kode_grade: string
  nilai: number
}

export interface ProfilJabatanItem {
  id: number
  nama_jabatan: string
  grade_id: number
  kode_grade: string
  nilai: number
}

export interface ProfilJabatanInfo {
  jenis_pegawai: "Dosen" | "Tendik"
  jabatan_fungsional: ProfilJabatanItem | null
  jabatan_pengelola: ProfilJabatanItem | null
  punya_dua_grade: boolean
}

export interface SlipOpsi {
  id: number
  periode: string
  periode_label: string
  nomor_slip: string
  grade_id?: number | null
  grade_kode: string | null
  nilai_jabatan: number
  p1_gross: number
  potongan_rp: number
  p1_bruto: number
  slip_terbit_at: string | null
}

export interface CurrentGradeInfo {
  id: number
  kode_grade: string
  nilai: number
  jabatan_id?: number | null
  jabatan?: string | null
}

export interface SimulasiGradeResult {
  grade_baru_id: number
  grade_baru_kode: string
  nilai_jabatan_baru: number
  p1_gross_baru: number
  potongan_baru: number
  p1_bruto_baru: number
  p1_gross_lama: number
  potongan_lama: number
  p1_bruto_lama: number
  selisih_p1: number
  jenis_selisih: "kurang_bayar" | "lebih_bayar" | "nihil"
  rincian?: Record<string, any>
}

export interface PengaduanGradeItem {
  id: number
  nomor_pengaduan: string
  NIP: string
  nama_pegawai: string
  jenis_pegawai?: "Dosen" | "Tendik"
  unit_id: number
  unit_nama: string
  hasil_perhitungan_id: number | null
  periode: string
  periode_label: string
  jenis_perubahan?: string
  target_grade?: "fungsional" | "pengelola"
  nomor_slip_awal: string | null
  grade_lama_id: number | null
  grade_lama_kode: string | null
  nilai_jabatan_lama: number
  jabatan_lama_nama: string | null
  p1_gross_lama: number
  potongan_lama: number
  p1_bruto_lama: number
  grade_usulan_id: number | null
  grade_usulan_kode: string | null
  jabatan_usulan_id?: number | null
  jabatan_usulan_nama?: string | null
  uraian: string
  nomor_sk?: string | null
  tanggal_berlaku?: string | null
  nomor_pak?: string | null
  lampiran_nama: string | null
  ada_lampiran: boolean
  status: string
  status_label: string
  grade_baru_id: number | null
  grade_baru_kode: string | null
  jabatan_baru_id?: number | null
  nilai_jabatan_baru: number | null
  jabatan_baru_nama: string | null
  catatan_kepegawaian: string | null
  diverifikasi_kepegawaian_oleh_nama: string | null
  diverifikasi_kepegawaian_at: string | null
  p1_gross_baru: number | null
  potongan_baru: number | null
  p1_bruto_baru: number | null
  selisih_p1: number | null
  jenis_selisih: "kurang_bayar" | "lebih_bayar" | "nihil" | null
  rincian_perhitungan_baru: Record<string, any> | null
  catatan_bendahara: string | null
  dihitung_bendahara_oleh_nama: string | null
  dihitung_bendahara_at: string | null
  catatan_verifikator: string | null
  diverifikasi_verifikator_oleh_nama: string | null
  verifikator_nip?: string | null
  diverifikasi_verifikator_at: string | null
  nomor_slip_perbaikan: string | null
  slip_perbaikan_terbit_at: string | null
  created_at: string | null
}

export interface ListPengaduanGradeResponse {
  status: string
  data: PengaduanGradeItem[]
  read_only: boolean
  slips?: SlipOpsi[]
  grades?: GradeOpsi[]
  jabatans?: JabatanOpsi[]
  profil_jabatan?: ProfilJabatanInfo | null
  current_grade?: CurrentGradeInfo | null
}

export const pengaduanGradeService = {
  async list(role: RolePengaduanGrade, status = "semua"): Promise<ListPengaduanGradeResponse> {
    const res = await api.get<ListPengaduanGradeResponse>(`/${role}/pengaduan-grade`, {
      params: status !== "semua" ? { status } : undefined,
    })
    return res.data
  },

  async openLampiran(role: RolePengaduanGrade, id: number): Promise<void> {
    const res = await api.get(`/${role}/pengaduan-grade/${id}/lampiran`, { responseType: "blob" })
    const url = window.URL.createObjectURL(res.data)
    window.open(url, "_blank", "noopener,noreferrer")
    setTimeout(() => window.URL.revokeObjectURL(url), 30000)
  },

  async ajukanPegawai(payload: {
    hasil_perhitungan_id: number
    jenis_perubahan?: string
    target_grade?: "fungsional" | "pengelola"
    jabatan_usulan_id?: number
    grade_usulan_id?: number
    nomor_sk?: string
    tanggal_berlaku?: string
    nomor_pak?: string
    uraian: string
    berkas: File
  }) {
    const fd = new FormData()
    fd.append("hasil_perhitungan_id", String(payload.hasil_perhitungan_id))
    if (payload.jenis_perubahan) fd.append("jenis_perubahan", payload.jenis_perubahan)
    if (payload.target_grade) fd.append("target_grade", payload.target_grade)
    if (payload.jabatan_usulan_id) fd.append("jabatan_usulan_id", String(payload.jabatan_usulan_id))
    if (payload.grade_usulan_id) fd.append("grade_usulan_id", String(payload.grade_usulan_id))
    if (payload.nomor_sk) fd.append("nomor_sk", payload.nomor_sk)
    if (payload.tanggal_berlaku) fd.append("tanggal_berlaku", payload.tanggal_berlaku)
    if (payload.nomor_pak) fd.append("nomor_pak", payload.nomor_pak)
    fd.append("uraian", payload.uraian)
    fd.append("berkas", payload.berkas)
    const res = await api.post("/pegawai/pengaduan-grade", fd)
    return res.data
  },

  async verifikasiKepegawaian(
    id: number,
    payload: { jabatan_baru_id?: number; grade_baru_id?: number; jabatan_baru_nama?: string; catatan?: string }
  ) {
    const res = await api.post(`/kepegawaian/pengaduan-grade/${id}/verifikasi`, payload)
    return res.data
  },

  async tolakKepegawaian(id: number, catatan: string) {
    const res = await api.post(`/kepegawaian/pengaduan-grade/${id}/tolak`, { catatan })
    return res.data
  },

  async simulasiBendahara(id: number): Promise<SimulasiGradeResult> {
    const res = await api.get<{ status: string; data: SimulasiGradeResult }>(`/bendahara/pengaduan-grade/${id}/simulasi`)
    return res.data.data
  },

  async hitungDanTeruskanBendahara(id: number, catatan?: string) {
    const res = await api.post(`/bendahara/pengaduan-grade/${id}/hitung`, { catatan })
    return res.data
  },

  async verifikasiVerifikator(id: number, catatan?: string) {
    const res = await api.post(`/verifikator/pengaduan-grade/${id}/verifikasi`, { catatan })
    return res.data
  },

  async kembalikanVerifikator(id: number, catatan: string) {
    const res = await api.post(`/verifikator/pengaduan-grade/${id}/kembalikan`, { catatan })
    return res.data
  },
}
