import { api } from "@/lib/api"

export const pjUnitService = {
  // ==========================================
  // APPROVAL REKAP ABSENSI
  // ==========================================
  async getApprovalPresensiList(params?: { status_approval?: string; periode?: string }) {
    const res = await api.get("/pj-unit/approval-presensi", { params })
    return res.data
  },

  async getApprovalPresensiDetail(id: number | string) {
    const res = await api.get(`/pj-unit/approval-presensi/${id}`)
    return res.data
  },

  async approvePresensi(id: number | string, data: { catatan?: string }) {
    const res = await api.post(`/pj-unit/approval-presensi/${id}/approve`, data)
    return res.data
  },

  async rejectPresensi(id: number | string, data: { alasan: string }) {
    const res = await api.post(`/pj-unit/approval-presensi/${id}/reject`, data)
    return res.data
  },

  // ==========================================
  // DASHBOARD & READ-ONLY VIEWS
  // ==========================================
  async getDashboard() {
    const res = await api.get("/pj-unit/dashboard")
    return res.data
  },

  async getPegawai(params?: { q?: string }) {
    const res = await api.get("/pj-unit/pegawai", { params })
    return res.data
  },

  async getPegawaiList(params?: { q?: string }) {
    return this.getPegawai(params)
  },

  async getStatusPengajuan(params?: { periode?: string }) {
    const res = await api.get("/pj-unit/status", { params })
    return res.data
  },

  async getRekapitulasi(params?: { periode?: string; pengajuan_id?: string | number }) {
    const res = await api.get("/pj-unit/rekapitulasi", { params })
    return res.data
  },

  async exportRekapitulasi(periode: string) {
    const res = await api.get("/pj-unit/rekapitulasi/export", {
      params: { periode },
      responseType: "blob",
    })
    return res.data
  },

  async downloadRekapExcel(periode: string = "2026-10") {
    const res = await api.get("/pj-unit/ekspor-excel", {
      params: { periode },
      responseType: "blob",
    })
    return res.data
  },

  async getAmprahList() {
    const res = await api.get("/pj-unit/amprah")
    return res.data.data
  },

  async downloadAmprahExcel(id: string | number) {
    const res = await api.get(`/pj-unit/amprah/${id}/excel`, { responseType: "blob" })
    return res.data as Blob
  },

  async getAmprahDetail(id: string) {
    const res = await api.get(`/pj-unit/amprah/${id}`)
    return res.data
  },

  async getLembarVerifikasi(id: string) {
    const res = await api.get(`/pj-unit/lembar-verifikasi/${id}`)
    return res.data
  },

  async exportLembarVerifikasiPdf(id: string) {
    const res = await api.get(`/pj-unit/lembar-verifikasi/${id}/pdf`, {
      responseType: "blob",
    })
    return res.data
  },

  // ==========================================
  // APPROVAL USULAN JABATAN/GRADE
  // ==========================================
  async getUsulanJabatanList(params?: { status?: string; jenis?: string; q?: string }) {
    const res = await api.get("/pj-unit/usulan-jabatan", { params })
    return res.data
  },

  async getUsulanJabatanDetail(id: number | string) {
    const res = await api.get(`/pj-unit/usulan-jabatan/${id}`)
    return res.data
  },

  async approveUsulanJabatan(id: number | string, data: { catatan?: string }) {
    const res = await api.post(`/pj-unit/usulan-jabatan/${id}/setujui`, data)
    return res.data
  },

  async rejectUsulanJabatan(id: number | string, data: { alasan: string }) {
    const res = await api.post(`/pj-unit/usulan-jabatan/${id}/tolak`, data)
    return res.data
  },

  // ==========================================
  // PERSETUJUAN HUKUMAN DISIPLIN
  // ==========================================
  async getHukumanDisiplinList() {
    const res = await api.get("/pj-unit/hukuman-disiplin")
    return res.data
  },

  async getHukumanDisiplinDetail(id: number) {
    const res = await api.get(`/pj-unit/hukuman-disiplin/${id}`)
    return res.data
  },

  async setujuiHukumanDisiplin(id: number, data: { catatan?: string }) {
    const res = await api.post(`/pj-unit/hukuman-disiplin/${id}/setujui`, data)
    return res.data
  },

  async tolakHukumanDisiplin(id: number, data: { alasan: string }) {
    const res = await api.post(`/pj-unit/hukuman-disiplin/${id}/tolak`, data)
    return res.data
  },

  async unduhSkHukumanDisiplin(id: number) {
    const res = await api.get(`/pj-unit/hukuman-disiplin/${id}/sk`, { responseType: "blob" })
    return res.data as Blob
  },
}
