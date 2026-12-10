import { api } from "@/lib/api"

export const verifikatorService = {
  /**
   * Ringkasan Dashboard & Antrean Verifikator
   */
  async getDashboard() {
    const res = await api.get("/verifikator/dashboard")
    return res.data
  },

  /**
   * FR-23: Mengambil daftar pengajuan P1 untuk diperiksa
   */
  async getPengajuanList(params?: { periode?: string; unit?: string; status?: string }) {
    const res = await api.get("/verifikator/pengajuan", { params })
    return res.data
  },

  /**
   * FR-23: Mengambil detail pengajuan P1, ringkasan validasi, dan rincian per-pegawai
   */
  async getPengajuanDetail(id: string | number) {
    const res = await api.get(`/verifikator/pengajuan/${id}`)
    return res.data.data
  },

  /** Berkas SK hukuman disiplin sebagai bukti verifikasi potongan hukdis. */
  async unduhSkHukumanDisiplin(id: number) {
    const res = await api.get(`/verifikator/hukuman-disiplin/${id}/sk`, { responseType: "blob" })
    return res.data as Blob
  },

  /**
   * FR-23: Menyetujui pengajuan P1 dan meneruskannya ke UPT Remunerasi
   */
  async setujuiPengajuan(id: string | number, payload?: { catatan?: string }) {
    const res = await api.post(`/verifikator/pengajuan/${id}/setujui`, payload ?? {})
    return res.data
  },

  /**
   * FR-23: Mengembalikan pengajuan P1 kepada Bendahara dengan catatan alasan wajib
   */
  async kembalikanPengajuan(id: string | number, payload: { alasan: string }) {
    const res = await api.post(`/verifikator/pengajuan/${id}/kembalikan`, payload)
    return res.data
  },

  /**
   * FR-24: Mengambil daftar usulan perubahan jabatan/grade
   */
  async getUsulanList(params?: { unit?: string; jenis?: string; status?: string }) {
    const res = await api.get("/verifikator/jabatan", { params })
    return res.data
  },

  /**
   * FR-24: Mengambil detail usulan perubahan jabatan/grade dan dokumen pendukung
   */
  async getUsulanDetail(id: string | number) {
    const res = await api.get(`/verifikator/jabatan/${id}`)
    return res.data.data
  },

  /**
   * Mengambil data pemantauan status dan linimasa pengajuan
   */
  async getPantauStatus() {
    const res = await api.get("/verifikator/status")
    return res.data
  },

  /**
   * Dokumen Amprah P1 (Bruto) — read-only, format sama dengan Bendahara/UPT
   */
  async getAmprahDetail(id: string | number) {
    const res = await api.get(`/verifikator/amprah/${id}`)
    return res.data
  },

  async downloadAmprahExcel(id: string | number) {
    const res = await api.get(`/verifikator/amprah/${id}/excel`, { responseType: "blob" })
    return res.data as Blob
  },

  /**
   * Mengambil log audit verifikasi
   */
  async getAuditLog(params?: { cari?: string; periode?: string }) {
    const res = await api.get("/verifikator/audit", { params })
    return res.data
  },
}
