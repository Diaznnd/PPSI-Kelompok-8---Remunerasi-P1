import { api } from "@/lib/api"
import type { Amprah } from "@/types/bendahara"

export const bendaharaService = {
  async getDashboard(periode: string = "2026-10") {
    const res = await api.get("/bendahara/dashboard", { params: { periode } })
    return res.data
  },

  async getKesiapan(periode: string = "2026-10") {
    const res = await api.get("/bendahara/kesiapan", { params: { periode } })
    return res.data
  },

  async hitung(periode: string = "2026-10") {
    const res = await api.post("/bendahara/hitung", { periode })
    return res.data
  },

  async getPratinjau(periode: string = "2026-10") {
    const res = await api.get("/bendahara/pratinjau", { params: { periode } })
    return res.data
  },

  async downloadRekapExcel(periode: string = "2026-10") {
    const res = await api.get("/bendahara/ekspor-excel", {
      params: { periode },
      responseType: "blob",
    })
    return res.data
  },

  async ajukan(payload: { periode: string; psk_nama?: string; psk_nip?: string; catatan?: string }) {
    const res = await api.post("/bendahara/ajukan", payload)
    return res.data
  },

  async getStatus() {
    const res = await api.get("/bendahara/status")
    return res.data
  },

  async getAmprahList() {
    const res = await api.get("/bendahara/amprah")
    return res.data.data as Amprah[]
  },

  async downloadAmprahExcel(id: string | number) {
    const res = await api.get(`/bendahara/amprah/${id}/excel`, { responseType: "blob" })
    return res.data as Blob
  },

  async getAmprahDetail(id: string) {
    const res = await api.get(`/bendahara/amprah/${id}`)
    return res.data
  },

  async getRekapitulasi(periode: string = "2026-10", pengajuanId?: string | number) {
    const res = await api.get("/bendahara/rekapitulasi", {
      params: { periode, ...(pengajuanId ? { pengajuan_id: pengajuanId } : {}) },
    })
    return res.data
  },

  async getLembarVerifikasi(id: string) {
    const res = await api.get(`/bendahara/lembar-verifikasi/${id}`)
    return res.data
  },

  async exportLembarVerifikasiPdf(id: string) {
    const res = await api.get(`/bendahara/lembar-verifikasi/${id}/pdf`, {
      responseType: "blob",
    })
    return res.data
  },
}
