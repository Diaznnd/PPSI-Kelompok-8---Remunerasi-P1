import { api } from "@/lib/api"
import type { Slip, ProfilPegawai, SlipListItem, PengaduanListItem } from "@/types/pegawai"

export const pegawaiService = {
  /**
   * Mengambil identitas & profil lengkap pegawai dari database
   */
  async getProfil(): Promise<ProfilPegawai> {
    const res = await api.get("/pegawai/profil")
    return res.data.pegawai
  },

  /**
   * Mengambil data ringkasan beranda pegawai dari database
   */
  async getBeranda() {
    const res = await api.get("/pegawai/beranda")
    return res.data
  },

  async getPresensiSaya() {
    const res = await api.get("/pegawai/presensi")
    return res.data
  },

  /**
   * Mengambil daftar seluruh slip P1 milik pegawai dari database
   */
  async getSlips(): Promise<SlipListItem[]> {
    const res = await api.get("/pegawai/slip")
    return res.data.data
  },

  /**
   * Mengambil detail satu slip P1 dari database
   */
  async getSlipDetail(id: string): Promise<Slip | undefined> {
    const res = await api.get(`/pegawai/slip/${id}`)
    return res.data.data
  },

  /**
   * Mengambil daftar riwayat pengaduan pegawai dari database
   */
  async getPengaduanList(): Promise<PengaduanListItem[]> {
    const res = await api.get("/pegawai/pengaduan")
    return res.data.data
  },

  /**
   * Mengambil detail pengaduan, linimasa progres, dan riwayat pesan dari database
   */
  async getPengaduanDetail(id: string) {
    const res = await api.get(`/pegawai/pengaduan/${id}`)
    return res.data.data
  },

  /**
   * Mengunduh laporan absensi resmi format PDF
   */
  async downloadAbsensiPdf(id: string) {
    const res = await api.get(`/pegawai/slip/${id}/absensi-pdf`, { responseType: "blob" })
    return res.data
  },

  /**
   * Mengirimkan pengaduan baru ke database
   */
  async kirimPengaduan(payload: {
    periode: string
    tanggal_absensi: string
    status_diajukan: string
    uraian: string
    berkas?: File | null
    jam_masuk?: string
    jam_pulang?: string
  }) {
    const formData = new FormData()
    formData.append("periode", payload.periode)
    formData.append("tanggal_absensi", payload.tanggal_absensi)
    formData.append("status_diajukan", payload.status_diajukan)
    formData.append("uraian", payload.uraian)
    if (payload.berkas) formData.append("berkas", payload.berkas)
    if (payload.jam_masuk) formData.append("jam_masuk", payload.jam_masuk)
    if (payload.jam_pulang) formData.append("jam_pulang", payload.jam_pulang)

    const res = await api.post("/pegawai/pengaduan", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  /**
   * Mengirimkan pesan/tanggapan lanjutan pada percakapan pengaduan
   * (/api/pegawai/pengaduan/{id}/pesan). Menerima payload objek atau teks pesan.
   */
  async kirimPesanPengaduan(
    pengaduanId: string | number,
    payload: { pesan: string; lampiran?: File | null } | string,
    berkas?: File | null
  ) {
    const formData = new FormData()
    const pesan = typeof payload === "string" ? payload : payload.pesan
    formData.append("pesan", pesan)
    formData.append("teks", pesan)
    const file = berkas ?? (typeof payload === "object" ? payload.lampiran : null)
    if (file) {
      formData.append("berkas", file)
    }

    const res = await api.post(`/pegawai/pengaduan/${pengaduanId}/pesan`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data.data
  },

  /**
   * Alias untuk tanggapi pengaduan
   */
  async tanggapiPengaduan(id: string | number, payload: { pesan: string; lampiran?: File | null } | string) {
    return this.kirimPesanPengaduan(id, payload)
  },

  /**
   * Mengunduh file PDF slip P1 langsung dari backend (/api/pegawai/slip/{id}/pdf)
   */
  async downloadSlipPdf(id: string | number): Promise<Blob> {
    const res = await api.get(`/pegawai/slip/${id}/pdf`, {
      headers: { Accept: "application/pdf" },
      responseType: "blob",
    })
    return res.data
  },
}
