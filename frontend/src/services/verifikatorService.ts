import { api } from "@/lib/api"

export const verifikatorService = {
  async getDashboard() {
    const res = await api.get("/verifikator/dashboard")
    return res.data
  },

  async getPengajuanList(params?: { periode?: string; unit?: string; status?: string }) {
    const res = await api.get("/verifikator/pengajuan", { params })
    return res.data
  },

  async getPengajuanDetail(id: string | number) {
    const res = await api.get(`/verifikator/pengajuan/${id}`)
    return res.data.data
  },

  async unduhSkHukumanDisiplin(id: number) {
    const res = await api.get(`/verifikator/hukuman-disiplin/${id}/sk`, { responseType: "blob" })
    return res.data as Blob
  },

  async setujuiPengajuan(id: string | number, payload?: { catatan?: string }) {
    const res = await api.post(`/verifikator/pengajuan/${id}/setujui`, payload ?? {})
    return res.data
  },

  async kembalikanPengajuan(id: string | number, payload: { alasan: string }) {
    const res = await api.post(`/verifikator/pengajuan/${id}/kembalikan`, payload)
    return res.data
  },

  async getUsulanList(params?: { unit?: string; jenis?: string; status?: string }) {
    const res = await api.get("/verifikator/jabatan", { params })
    return res.data
  },

  async getUsulanDetail(id: string | number) {
    const res = await api.get(`/verifikator/jabatan/${id}`)
    return res.data.data
  },

  async getPantauStatus() {
    const res = await api.get("/verifikator/status")
    return res.data
  },

  async getAmprahDetail(id: string | number) {
    const res = await api.get(`/verifikator/amprah/${id}`)
    return res.data
  },

  async downloadAmprahExcel(id: string | number) {
    const res = await api.get(`/verifikator/amprah/${id}/excel`, { responseType: "blob" })
    return res.data as Blob
  },

  async getAuditLog(params?: { cari?: string; periode?: string }) {
    const res = await api.get("/verifikator/audit", { params })
    return res.data
  },
}
