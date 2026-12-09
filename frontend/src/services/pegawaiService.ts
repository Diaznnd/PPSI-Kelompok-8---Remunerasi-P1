import { api } from "@/lib/api"
import type { Slip, Pengaduan, ProfilPegawai } from "@/types/pegawai"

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
  async getSlips(): Promise<Slip[]> {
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
  async getPengaduanList(): Promise<Pengaduan[]> {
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
   * Mengunduh slip P1 format PDF
   */
  async downloadSlipPdf(id: string) {
    const res = await api.get(`/pegawai/slip/${id}/pdf?download=1`, { responseType: "blob" })
    return res.data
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
    kategori?: string
    judul: string
    deskripsi?: string
    uraian?: string
    periode?: string
    lampiran?: File | null
    berkas?: File | null
  }) {
    const formData = new FormData()
    if (payload.kategori) {
      formData.append("kategori", payload.kategori)
    }
    formData.append("judul", payload.judul)
    formData.append("uraian", payload.uraian || payload.deskripsi || "")
    if (payload.periode) {
      formData.append("periode", payload.periode)
    }
    const file = payload.berkas || payload.lampiran
    if (file) {
      formData.append("berkas", file)
    }

    const res = await api.post("/pegawai/pengaduan", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  /**
   * Mengirimkan pesan/tanggapan lanjutan pada percakapan pengaduan
   */
  async kirimPesanPengaduan(id: string, payload: { pesan: string; lampiran?: File } | string) {
    const formData = new FormData()
    const pesan = typeof payload === "string" ? payload : payload.pesan
    formData.append("pesan", pesan)
    if (typeof payload === "object" && payload?.lampiran) {
      formData.append("lampiran", payload.lampiran)
    }

    const res = await api.post(`/pegawai/pengaduan/${id}/tanggapan`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  /**
   * Alias untuk tanggapi pengaduan
   */
  async tanggapiPengaduan(id: string, payload: { pesan: string; lampiran?: File } | string) {
    return this.kirimPesanPengaduan(id, payload)
  },

  /**
   * Mengirim pesan balasan pada tiket pengaduan (/api/pegawai/pengaduan/{id}/pesan)
   */
  async kirimPesanPengaduan(pengaduanId: string | number, pesan: string, berkas?: File | null) {
    const formData = new FormData()
    formData.append("pesan", pesan)
    formData.append("teks", pesan)
    if (berkas) {
      formData.append("berkas", berkas)
    }

    const res = await api.post(`/pegawai/pengaduan/${pengaduanId}/pesan`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data.data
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
