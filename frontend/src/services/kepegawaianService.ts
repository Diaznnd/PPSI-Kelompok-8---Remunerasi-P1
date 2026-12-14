import { api } from "@/lib/api"

export interface PegawaiTubelPayload {
  status_tugas_belajar: "aktif" | "tugas_belajar"
  sk_tugas_belajar?: string
  tgl_mulai_tubel?: string
  tgl_selesai_tubel?: string
}

export interface PegawaiCreateUpdatePayload {
  NIP?: string
  nip?: string
  nama: string
  email?: string
  jenis: "Dosen" | "Tenaga Kependidikan" | "Tendik"
  status_kepegawaian?: string
  status?: string
  pangkat_golongan?: string
  golongan?: string
  tmt?: string
  tmt_status?: string
  npwp?: string
  no_rekening?: string
}

export interface HukumanDisiplinPayload {
  NIP?: string
  nip?: string
  tingkat: "Ringan" | "Sedang" | "Berat" | string
  jenis?: string
  nomor_sk?: string
  sk?: string
  tanggal_mulai?: string
  mulai?: string
  tanggal_berakhir?: string
  berakhir?: string
  uraian?: string
  berkas_sk?: File | null
  jabatan_tujuan_id?: number | string | null
}

function formHukuman(payload: Partial<HukumanDisiplinPayload>, method?: "PUT") {
  const fd = new FormData()
  Object.entries(payload).forEach(([k, v]) => {
    if (k === "berkas_sk") {
      if (v instanceof File) fd.append("sk", v)
    } else if (k === "sk") {
      if (v != null) fd.append("nomor_sk", String(v))
    } else if (v != null) {
      fd.append(k, String(v))
    }
  })
  if (method) fd.append("_method", method)
  return fd
}

export interface UsulanJabatanPayload {
  NIP: string
  jabatan_id?: number
  jabatan_baru?: string
  grade_baru?: number | string
  unit_baru_id?: number | string
  jenis_perubahan: string
  tanggal_berlaku: string
  alasan?: string
  dokumen_sk?: File
  dokumen_spmt?: File
  sk?: string
  spmt?: string
}

export const kepegawaianService = {
  async getDashboard() {
    const res = await api.get("/kepegawaian/dashboard")
    return res.data
  },

  async getAcuanUjiP1() {
    const res = await api.get("/kepegawaian/acuan-uji-p1")
    return res.data
  },

  async getPegawaiList(params?: { q?: string; jenis?: string; status?: string; aktif?: string; status_tugas_belajar?: string }) {
    const res = await api.get("/kepegawaian/pegawai", { params })
    return res.data
  },

  async exportPegawaiExcel(params?: { q?: string; jenis?: string; status?: string; aktif?: string; status_tugas_belajar?: string }) {
    return api.get("/kepegawaian/pegawai/export", {
      params,
      responseType: "blob",
    })
  },

  async createPegawai(payload: PegawaiCreateUpdatePayload) {
    const res = await api.post("/kepegawaian/pegawai", payload)
    return res.data
  },

  async updatePegawai(nip: string, payload: Partial<PegawaiCreateUpdatePayload>) {
    const res = await api.put(`/kepegawaian/pegawai/${nip}`, payload)
    return res.data
  },

  async nonaktifkanPegawai(nip: string, payload: { alasan: string; keterangan?: string }) {
    const res = await api.patch(`/kepegawaian/pegawai/${nip}/nonaktifkan`, payload)
    return res.data
  },

  async aktifkanPegawai(nip: string) {
    const res = await api.patch(`/kepegawaian/pegawai/${nip}/aktifkan`)
    return res.data
  },

  async updateStatusTugasBelajar(nip: string, payload: PegawaiTubelPayload) {
    const res = await api.put(`/kepegawaian/pegawai/${nip}/tugas-belajar`, payload)
    return res.data
  },

  async getHukumanList(params?: { q?: string; status?: string; tingkat?: string }) {
    const res = await api.get("/kepegawaian/hukuman", { params })
    return res.data
  },

  async createHukuman(payload: HukumanDisiplinPayload) {
    const res = await api.post("/kepegawaian/hukuman", formHukuman(payload), {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  async updateHukuman(id: string | number, payload: Partial<HukumanDisiplinPayload>) {
    const res = await api.post(`/kepegawaian/hukuman/${id}`, formHukuman(payload, "PUT"), {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  async batalkanHukuman(id: string | number, alasan: string) {
    const res = await api.post(`/kepegawaian/hukuman/${id}/batalkan`, { alasan })
    return res.data
  },

  async tinjauPemulihanHukuman(id: string | number, catatan?: string) {
    const res = await api.post(`/kepegawaian/hukuman/${id}/tinjau-pemulihan`, catatan ? { catatan } : {})
    return res.data
  },

  async generateHukumanUji() {
    const res = await api.post("/kepegawaian/hukuman-uji/generate")
    return res.data as {
      message: string
      dibuat: { id: number; pegawai: string; skenario: string }[]
      dilewati: string[]
    }
  },

  async hapusHukumanUji() {
    const res = await api.delete("/kepegawaian/hukuman-uji")
    return res.data as { message: string }
  },

  async unduhSkHukuman(id: string | number) {
    const res = await api.get(`/kepegawaian/hukuman/${id}/sk`, { responseType: "blob" })
    return res.data as Blob
  },

  async getPresensi(params?: { periode?: string; q?: string; status?: string }) {
    const res = await api.get("/kepegawaian/presensi", { params })
    return res.data
  },

  async getArsipPresensi() {
    const res = await api.get("/kepegawaian/presensi/arsip")
    return res.data
  },

  async getPresensiList(params?: { periode?: string; q?: string; status?: string }) {
    return this.getPresensi(params)
  },

  async exportPresensiExcel(params?: { periode?: string; q?: string; status?: string }) {
    return api.get("/kepegawaian/presensi/export-excel", {
      params,
      responseType: "blob",
    })
  },

  async cetakPresensiPdf(params?: { periode?: string; q?: string; status?: string }) {
    return api.get("/kepegawaian/presensi/cetak-pdf", {
      params,
      responseType: "blob",
    })
  },

  async tambahHukuman(payload: any) {
    return this.createHukuman(payload)
  },

  async buatUsulan(payload: any) {
    if (payload instanceof FormData) {
      const res = await api.post("/kepegawaian/usulan", payload, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      return res.data
    }
    return this.createUsulan(payload)
  },

  async ajukanUlangUsulan(id: string | number, payload: any) {
    if (payload instanceof FormData) {
      const res = await api.post(`/kepegawaian/usulan/${id}`, payload, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      return res.data
    }
    return this.updateUsulan(id, payload)
  },

  async previewImportPresensi(payload: { periode: string; file: File; jenis?: "dosen" | "tendik" }) {
    const formData = new FormData()
    formData.append("periode", payload.periode)
    formData.append("file", payload.file)
    if (payload.jenis) {
      formData.append("jenis", payload.jenis)
    }

    const res = await api.post("/kepegawaian/presensi/preview", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  async importPresensi(payload: { periode: string; file?: File; nama_file?: string; jenis?: "dosen" | "tendik"; rows?: any[] }) {
    const formData = new FormData()
    formData.append("periode", payload.periode)
    if (payload.jenis) {
      formData.append("jenis", payload.jenis)
    }
    if (payload.file) {
      formData.append("file", payload.file)
    }
    if (payload.nama_file) {
      formData.append("nama_file", payload.nama_file)
    }
    if (payload.rows) {
      return (await api.post("/kepegawaian/presensi/import", payload)).data
    }

    const res = await api.post("/kepegawaian/presensi/import", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  async ajukanApprovalPresensi(periode: string) {
    const res = await api.post("/kepegawaian/presensi/ajukan-approval", { periode })
    return res.data
  },

  async batalkanApprovalPresensi(periode: string) {
    const res = await api.post("/kepegawaian/presensi/batalkan-pengajuan", { periode })
    return res.data
  },

  async downloadTemplateExcel(jenisPegawai: "dosen" | "tendik", periode?: string) {
    const res = await api.get("/kepegawaian/presensi/template-excel", {
      params: { jenis: jenisPegawai, periode },
      responseType: "blob",
    })
    return res
  },

  async koreksiBarisGagal(
    reportId: number,
    barisIndex: number,
    payload: { NIP: string; hari_kerja: number; hadir: number; tidak_hadir: number; cuti: number; alasan?: string }
  ) {
    const res = await api.put(`/kepegawaian/presensi/baris-gagal/${reportId}/${barisIndex}`, payload)
    return res.data
  },

  async koreksiPresensi(
    nip: string,
    payload: {
      periode?: string
      hariKerja: number
      hadir: number
      tidakHadir: number
      cuti: number
      jam_masuk?: string | null
      jam_pulang?: string | null
      cuti_sakit?: number
      cuti_bersalin_1_2?: number
      cuti_bersalin_3?: number
      cuti_bersalin_4_plus?: number
      cuti_alasan_penting?: number
      cuti_besar?: number
      alfa?: number
      tl?: number[]
      psw?: number[]
      alasan: string
    }
  ) {
    const res = await api.put(`/kepegawaian/presensi/${nip}`, payload)
    return res.data
  },

  async getUsulanList(params?: { status?: string; q?: string; jenis?: string }) {
    const res = await api.get("/kepegawaian/usulan", { params })
    return res.data
  },

  async getUsulanDetail(id: number | string) {
    const res = await api.get(`/kepegawaian/usulan/${id}`)
    return res.data
  },

  async createUsulan(payload: UsulanJabatanPayload) {
    const formData = new FormData()
    formData.append("NIP", payload.NIP)
    if (payload.jabatan_id) {
      formData.append("jabatan_id", payload.jabatan_id.toString())
    }
    if (payload.jabatan_baru) {
      formData.append("jabatan_baru", payload.jabatan_baru)
    }
    if (payload.grade_baru !== undefined) {
      formData.append("grade_baru", String(payload.grade_baru))
    }
    if (payload.unit_baru_id) {
      formData.append("unit_baru_id", String(payload.unit_baru_id))
    }
    formData.append("jenis_perubahan", payload.jenis_perubahan)
    formData.append("tanggal_berlaku", payload.tanggal_berlaku)
    if (payload.alasan) {
      formData.append("alasan", payload.alasan)
    }
    if (payload.dokumen_sk) {
      formData.append("dokumen_sk", payload.dokumen_sk)
    } else if (payload.sk) {
      formData.append("sk", payload.sk)
    }
    if (payload.dokumen_spmt) {
      formData.append("dokumen_spmt", payload.dokumen_spmt)
    } else if (payload.spmt) {
      formData.append("spmt", payload.spmt)
    }

    const res = await api.post("/kepegawaian/usulan", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  async updateUsulan(id: number | string, payload: Partial<UsulanJabatanPayload> & { catatan?: string }) {
    const formData = new FormData()

    if (payload.jabatan_id) {
      formData.append("jabatan_id", payload.jabatan_id.toString())
    }
    if (payload.unit_baru_id) {
      formData.append("unit_baru_id", payload.unit_baru_id.toString())
    }
    if (payload.jenis_perubahan) {
      formData.append("jenis_perubahan", payload.jenis_perubahan)
    }
    if (payload.tanggal_berlaku) {
      formData.append("tanggal_berlaku", payload.tanggal_berlaku)
    }
    if (payload.alasan) {
      formData.append("alasan", payload.alasan)
    }
    if (payload.catatan) {
      formData.append("catatan", payload.catatan)
    }
    if (payload.dokumen_sk) {
      formData.append("dokumen_sk", payload.dokumen_sk)
    }
    if (payload.dokumen_spmt) {
      formData.append("dokumen_spmt", payload.dokumen_spmt)
    }

    const res = await api.post(`/kepegawaian/usulan/${id}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  async uploadDokumenUsulan(id: number | string, file: File, jenis: "SK" | "SPMT" = "SK") {
    const formData = new FormData()
    formData.append("file", file)
    formData.append("jenis", jenis)
    const res = await api.post(`/kepegawaian/usulan/${id}/dokumen`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return res.data
  },

  async deleteUsulan(id: number | string) {
    const res = await api.delete(`/kepegawaian/usulan/${id}`)
    return res.data
  },

  async terimaMutasiUsulan(id: number | string) {
    const res = await api.post(`/kepegawaian/usulan/${id}/terima-mutasi`)
    return res.data
  },

  async tolakMutasiUsulan(id: number | string, alasan: string) {
    const res = await api.post(`/kepegawaian/usulan/${id}/tolak-mutasi`, { alasan })
    return res.data
  },

  async getJabatanList() {
    const res = await api.get("/kepegawaian/jabatan/list")
    return res.data
  },

  async getPengaduanList(params?: { status?: string; kategori?: string; q?: string }) {
    const res = await api.get("/kepegawaian/pengaduan", { params })
    return res.data
  },

  async getPengaduanDetail(id: string | number) {
    const res = await api.get(`/kepegawaian/pengaduan/${id}`)
    return res.data
  },

  async tanggapiPengaduan(
    id: string | number,
    payload: {
      tindakan: "selesai" | "teruskan"
      tanggapan: string
      terapkan_koreksi?: boolean
      status_koreksi?: string
      jam_masuk?: string
      jam_pulang?: string
    }
  ) {
    const res = await api.post(`/kepegawaian/pengaduan/${id}/tanggapi`, payload)
    return res.data
  },

  async koreksiHarian(
    presensiBulananId: number | string,
    payload: { tanggal: string; status: string; jam_masuk?: string; jam_pulang?: string; alasan: string }
  ) {
    const res = await api.put(`/kepegawaian/presensi-bulanan/${presensiBulananId}/harian`, payload)
    return res.data
  },
}
