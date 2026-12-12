import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { AlertCircle, ArrowLeft, ArrowRightLeft, CalendarCheck2, Check, Info, Search, Send, ShieldCheck, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AreaTeks, Bidang, Dropzone } from "@/components/kepegawaian/ui"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { JENIS_USULAN } from "@/types/kepegawaian"
import { kepegawaianService } from "@/services/kepegawaianService"
import { rupiah } from "@/lib/format"
import { aksiLunak } from "@/lib/aksi"

interface PegawaiItem {
  nip: string
  nama: string
  unit_id: number | null
  unit_nama: string
  jabatan_id: number | null
  jabatan_fungsional_id: number | null
  jabatan_fungsional_nama: string
  jabatan_struktural_id: number | null
  jabatan_struktural_nama: string
  jabatan: string
  gradeLabel: string
  nilai_grade: number
  aktif: boolean
}

interface MasterJabatanItem {
  id: number
  nama_jabatan: string
  kategori: string
  kode_grade: string
  grade: number | string
  nilai_grade: number
}

interface UnitItem {
  id: number
  nama: string
  jenis?: string
}

const cekPdf = (f: File) =>
  f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")
    ? "Berkas harus berformat PDF."
    : f.size > 5 * 1024 * 1024
      ? "Ukuran berkas maksimal 5 MB."
      : null

export default function BuatUsulanPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const editId = searchParams.get("edit")
  const [pegawai, setPegawai] = useState<PegawaiItem[]>([])
  const [masterJabatan, setMasterJabatan] = useState<MasterJabatanItem[]>([])
  const [unitList, setUnitList] = useState<UnitItem[]>([])
  const [persenP1, setPersenP1] = useState<number>(40)
  const [loadingData, setLoadingData] = useState(true)

  const [nip, setNip] = useState("")
  const [cariPegawai, setCariPegawai] = useState("")
  const [bukaDropdownPegawai, setBukaDropdownPegawai] = useState(false)
  const [jenis, setJenis] = useState<string>(JENIS_USULAN[0])
  const [mulai, setMulai] = useState("")
  const [jabatanId, setJabatanId] = useState("")
  const [cariJabatan, setCariJabatan] = useState("")
  const [bukaDropdownJabatan, setBukaDropdownJabatan] = useState(false)
  const [pindahUnit, setPindahUnit] = useState(false)
  const [unitBaruId, setUnitBaruId] = useState("")
  const [cariUnit, setCariUnit] = useState("")
  const [bukaDropdownUnit, setBukaDropdownUnit] = useState(false)
  const [alasan, setAlasan] = useState("")
  const [skFile, setSkFile] = useState<File | undefined>(undefined)
  const [spmtFile, setSpmtFile] = useState<File | undefined>(undefined)
  const [existingSkName, setExistingSkName] = useState<string | null>(null)
  const [existingSpmtName, setExistingSpmtName] = useState<string | null>(null)
  const [catatanPenolakan, setCatatanPenolakan] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [validasiModal, setValidasiModal] = useState<{
    open: boolean
    items: Array<{ label: string; ref: React.RefObject<HTMLDivElement | null> }>
  }>({ open: false, items: [] })

  const pegawaiSectionRef = useRef<HTMLDivElement | null>(null)
  const mulaiSectionRef = useRef<HTMLDivElement | null>(null)
  const jabatanSectionRef = useRef<HTMLDivElement | null>(null)
  const unitBaruSectionRef = useRef<HTMLDivElement | null>(null)
  const alasanSectionRef = useRef<HTMLDivElement | null>(null)
  const dokumenSectionRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setLoadingData(true)
    Promise.all([
      kepegawaianService.getPegawaiList(),
      kepegawaianService.getJabatanList(),
      editId ? kepegawaianService.getUsulanDetail(editId) : Promise.resolve(null),
    ])
      .then(([pegawaiRes, jabatanRes, editRes]) => {
        if (Array.isArray(pegawaiRes?.data)) {
          setPegawai(
            pegawaiRes.data.map((p: any) => {
              const gradeLabel = p.grade?.kode_grade || p.jabatan?.grade?.kode_grade || p.grade_kode || ""
              const jabatanNama =
                p.jabatan?.nama_jabatan || (typeof p.jabatan === "string" ? p.jabatan : "") || p.jabatan_nama || ""
              return {
                nip: p.NIP || p.nip,
                nama: p.nama,
                unit_id: p.unit_id ?? null,
                unit_nama: p.unit_nama || p.unitKerja?.nama || "-",
                jabatan_id: p.jabatan_id ?? p.jabatan?.id ?? null,
                jabatan_fungsional_id: p.jabatan_fungsional_id ?? p.jabatan_fungsional?.id ?? p.jabatan_id ?? null,
                jabatan_fungsional_nama: p.jabatan_fungsional?.nama_jabatan || "",
                jabatan_struktural_id: p.jabatan_struktural_id ?? p.jabatan_struktural?.id ?? null,
                jabatan_struktural_nama: p.jabatan_struktural?.nama_jabatan || "",
                jabatan: jabatanNama === "-" ? "" : jabatanNama,
                gradeLabel: gradeLabel === "-" ? "" : gradeLabel,
                nilai_grade: Number(p.grade?.nilai || p.jabatan?.grade?.nilai || p.grade_nilai || 0),
                aktif: Boolean(p.aktif),
              }
            })
          )
        }
        if (Array.isArray(jabatanRes?.data)) {
          setMasterJabatan(jabatanRes.data)
        }
        if (Array.isArray(jabatanRes?.units)) {
          setUnitList(jabatanRes.units)
        }
        if (typeof jabatanRes?.persen_p1 === "number" && jabatanRes.persen_p1 > 0) {
          setPersenP1(jabatanRes.persen_p1)
        }
        if (editRes) {
          const jenisMapBack: Record<string, string> = {
            kenaikan_grade: "Kenaikan Jabatan Fungsional",
            promosi: "Promosi / Tugas Tambahan",
            mutasi: "Mutasi Unit Kerja",
            selesai_tugas: "Selesai Tugas Tambahan",
          }
          const rawJ = String(editRes.jenis_perubahan || "").toLowerCase()
          setNip(editRes.NIP || editRes.nip || "")
          setJenis(jenisMapBack[rawJ] || JENIS_USULAN[0])
          setMulai(editRes.tanggal_berlaku || "")
          if (editRes.jabatan_baru?.id) {
            setJabatanId(String(editRes.jabatan_baru.id))
          }
          if (editRes.unit_baru_id) {
            setPindahUnit(true)
            setUnitBaruId(String(editRes.unit_baru_id))
          }
          setAlasan(editRes.alasan || "")
          setExistingSkName(editRes.dokumen?.nama_file || editRes.sk || null)
          setExistingSpmtName(editRes.dokumen_spmt?.nama_file || editRes.spmt || null)
          setCatatanPenolakan(editRes.catatan_verifikator || editRes.catatanKembali || null)
        }
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Gagal memuat data pegawai dan master jabatan dari database.")
      })
      .finally(() => setLoadingData(false))
  }, [editId])

  const p = pegawai.find((x) => x.nip === nip)
  const selectedJabatan = masterJabatan.find((j) => String(j.id) === jabatanId)

  const p1SaatIni = p && p.nilai_grade > 0 ? Math.round((p.nilai_grade * persenP1) / 100) : 0
  const p1Baru = selectedJabatan && selectedJabatan.nilai_grade > 0
    ? Math.round((selectedJabatan.nilai_grade * persenP1) / 100)
    : 0

  const isMutasiUnit = jenis === "Mutasi Unit Kerja"
  const isPromosiTugas = jenis === "Promosi / Tugas Tambahan"
  const isSelesaiTugas = jenis === "Selesai Tugas Tambahan"
  const tampilPindahUnit = isMutasiUnit || (isPromosiTugas && pindahUnit)

  const filteredJabatan = useMemo(() => {
    if (isPromosiTugas) {
      return masterJabatan.filter((j) =>
        ["pejabat_pengelola_dosen", "pejabat_pengelola_tendik"].includes(j.kategori)
      )
    }
    if (jenis === "Kenaikan Jabatan Fungsional") {
      const fungsional = masterJabatan.filter((j) =>
        ["dosen_fungsional", "tendik_fungsional_pelaksana", "dokter"].includes(j.kategori)
      )
      if (!p) return fungsional
      const currentGradeNum = Number(String(p.gradeLabel || "").replace(/\D/g, "")) || 0
      const currentNilai = Number(p.nilai_grade || 0)
      return fungsional.filter((j) => {
        const jGradeNum = Number(String(j.kode_grade || j.grade || "").replace(/\D/g, "")) || 0
        if (currentNilai > 0 && j.nilai_grade > 0) {
          return j.nilai_grade > currentNilai
        }
        return jGradeNum > currentGradeNum
      })
    }
    if (isSelesaiTugas) {
      return masterJabatan.filter((j) =>
        ["dosen_fungsional", "tendik_fungsional_pelaksana", "dokter"].includes(j.kategori)
      )
    }
    return masterJabatan
  }, [masterJabatan, jenis, isPromosiTugas, isSelesaiTugas, p])

  function handlePegawaiChange(nextNip: string) {
    setNip(nextNip)
    const target = pegawai.find((x) => x.nip === nextNip)
    setUnitBaruId("")
    setPindahUnit(isMutasiUnit)
    if (isMutasiUnit && target?.jabatan_id) {
      setJabatanId(String(target.jabatan_id))
    } else if (isSelesaiTugas && target?.jabatan_fungsional_id) {
      setJabatanId(String(target.jabatan_fungsional_id))
    } else {
      setJabatanId("")
    }
  }

  function handleJenisChange(nextJenis: string) {
    setJenis(nextJenis)
    setUnitBaruId("")
    if (nextJenis === "Mutasi Unit Kerja") {
      setPindahUnit(true)
      setJabatanId(p?.jabatan_id ? String(p.jabatan_id) : "")
    } else if (nextJenis === "Selesai Tugas Tambahan") {
      setPindahUnit(false)
      setJabatanId(p?.jabatan_fungsional_id ? String(p.jabatan_fungsional_id) : "")
    } else {
      setPindahUnit(false)
      setJabatanId("")
    }
  }

  // Validasi otomatis Pasal 16 ayat (4): tanggal 1-15 awal bulan -> bulan berjalan, 16-31 -> bulan berikutnya
  const infoPasal16 = useMemo(() => {
    if (!mulai) return null
    const day = Number(mulai.split("-")[2] || 0)
    if (!day) return null
    const efektifBerjalan = day <= 15
    const unitBaruObj = unitList.find((u) => String(u.id) === unitBaruId)
    return {
      efektifBerjalan,
      day,
      judul: efektifBerjalan
        ? "Berlaku efektif pada P1 bulan berjalan"
        : "Berlaku efektif pada P1 bulan berikutnya",
      detail: efektifBerjalan
        ? `Tanggal SPMT ${day} (1–15 awal bulan, Pasal 16 ayat 4).${tampilPindahUnit && unitBaruObj
          ? ` Pegawai langsung masuk daftar amprah ${unitBaruObj.nama} pada bulan berjalan.`
          : ""
        }`
        : `Tanggal SPMT ${day} (16–31 setelah batas 15 hari kalender awal bulan, Pasal 16 ayat 4).${tampilPindahUnit && p
          ? ` Pada bulan berjalan pegawai tetap berada di daftar amprah ${p.unit_nama}.`
          : ""
        }`,
    }
  }, [mulai, tampilPindahUnit, unitBaruId, unitList, p])

  const jabatanSamaTanpaPindah =
    !!p &&
    !!selectedJabatan &&
    !tampilPindahUnit &&
    p.jabatan_id !== null &&
    Number(selectedJabatan.id) === Number(p.jabatan_id)

  async function kirim() {
    const kurang: Array<{ label: string; ref: React.RefObject<HTMLDivElement | null> }> = []
    if (!p) kurang.push({ label: "Pegawai belum dipilih", ref: pegawaiSectionRef })
    if (!mulai) kurang.push({ label: "Tanggal SPMT wajib diisi", ref: mulaiSectionRef })
    if (!selectedJabatan) kurang.push({ label: "Jabatan baru wajib dipilih", ref: jabatanSectionRef })
    if (jabatanSamaTanpaPindah) {
      kurang.push({ label: "Jabatan yang dipilih sama dengan jabatan saat ini", ref: jabatanSectionRef })
    }
    if (tampilPindahUnit && !unitBaruId) {
      kurang.push({ label: "Unit kerja tujuan wajib dipilih", ref: unitBaruSectionRef })
    }
    if (alasan.trim().length < 10) {
      kurang.push({ label: "Alasan perubahan minimal 10 karakter", ref: alasanSectionRef })
    }
    const adaSk = !!skFile || (!!editId && !!existingSkName)
    const adaSpmt = !!spmtFile || (!!editId && !!existingSpmtName)
    if (!adaSk) kurang.push({ label: "Berkas SK jabatan/grade (PDF) wajib diunggah", ref: dokumenSectionRef })
    if (!adaSpmt) kurang.push({ label: "Berkas SPMT (PDF) wajib diunggah", ref: dokumenSectionRef })

    if (kurang.length > 0 || !adaSk || !adaSpmt || !selectedJabatan) {
      setValidasiModal({ open: true, items: kurang })
      return
    }

    setSaving(true)
    try {
      if (editId) {
        const res = await kepegawaianService.updateUsulan(editId, {
          jabatan_id: selectedJabatan.id,
          unit_baru_id: tampilPindahUnit && unitBaruId ? Number(unitBaruId) : undefined,
          jenis_perubahan: jenis,
          tanggal_berlaku: mulai,
          alasan: alasan.trim(),
          dokumen_sk: skFile,
          dokumen_spmt: spmtFile,
        })
        toast.success(res?.message || "Usulan berhasil diperbaiki dan diajukan ulang ke PJ Unit.")
        navigate(`/kepegawaian/usulan/${editId}`)
      } else {
        const res = await kepegawaianService.createUsulan({
          NIP: nip,
          jabatan_id: selectedJabatan.id,
          jabatan_baru: selectedJabatan.nama_jabatan,
          unit_baru_id: tampilPindahUnit && unitBaruId ? Number(unitBaruId) : undefined,
          jenis_perubahan: jenis,
          tanggal_berlaku: mulai,
          alasan: alasan.trim(),
          dokumen_sk: skFile!,
          dokumen_spmt: spmtFile!,
        })
        toast.success(res?.message || `Usulan ${res?.usulan?.kode_usulan || ""} berhasil diajukan dan menunggu persetujuan PJ Unit.`)
        navigate("/kepegawaian/usulan")
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message
      toast.error(msg || "Gagal mengajukan usulan jabatan ke server.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Link to={editId ? `/kepegawaian/usulan/${editId}` : "/kepegawaian/usulan"} className={aksiLunak("primary", "mb-3 text-xs")}>
        <ArrowLeft className="size-3" /> Kembali <span className="text-muted-foreground">Usulan Jabatan/Grade</span>
      </Link>
      <PageHeading
        title={editId ? "Perbaiki & Ajukan Ulang Usulan" : "Buat Usulan Jabatan/Grade"}
        desc="Sesuai Peraturan Rektor No. 2 Tahun 2026 (Pasal 16 ayat 4) menggunakan master data UPT Remunerasi."
      />

      {editId && catatanPenolakan && (
        <div className="mb-5 flex gap-2.5 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-900 dark:text-rose-200">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <p className="font-semibold">Catatan Perbaikan dari Penanggung Jawab Unit</p>
            <p className="mt-0.5">{catatanPenolakan}</p>
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 pb-8 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-5">
          {/* 1. Pilih Pegawai */}
          <div ref={pegawaiSectionRef}>
            <Panel className="space-y-4">
              <h2 className="text-sm font-semibold">1. Pilih Pegawai</h2>
              <div className="relative space-y-1.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={p ? `${p.nama} (${p.nip})` : cariPegawai}
                    disabled={loadingData}
                    placeholder={loadingData ? "Memuat data pegawai..." : "Cari nama atau NIP pegawai..."}
                    onFocus={() => setBukaDropdownPegawai(true)}
                    onChange={(e) => {
                      if (nip) setNip("")
                      setCariPegawai(e.target.value)
                      setBukaDropdownPegawai(true)
                    }}
                    className="pl-9 pr-9"
                  />
                  {(nip || cariPegawai) && (
                    <button
                      type="button"
                      aria-label="Reset pilihan pegawai"
                      onClick={() => {
                        setNip("")
                        setCariPegawai("")
                        setBukaDropdownPegawai(true)
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>

                {bukaDropdownPegawai && !loadingData && (
                  <div className="max-h-60 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-md">
                    {(() => {
                      const needle = cariPegawai.trim().toLowerCase()
                      const hasil = pegawai
                        .filter((x) => x.aktif)
                        .filter((x) => !needle || x.nama.toLowerCase().includes(needle) || x.nip.toLowerCase().includes(needle))
                        .slice(0, 30)
                      if (hasil.length === 0) {
                        return (
                          <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                            Tidak ada pegawai yang cocok dengan pencarian &ldquo;{cariPegawai}&rdquo;.
                          </p>
                        )
                      }
                      return hasil.map((x) => {
                        const selected = x.nip === nip
                        return (
                          <button
                            key={x.nip}
                            type="button"
                            onClick={() => {
                              handlePegawaiChange(x.nip)
                              setCariPegawai("")
                              setBukaDropdownPegawai(false)
                            }}
                            className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-muted"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-foreground truncate">{x.nama}</p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {x.nip} · {x.jabatan || "Belum ada jabatan"}
                              </p>
                            </div>
                            {selected && <Check className="size-4 shrink-0 text-primary" />}
                          </button>
                        )
                      })
                    })()}
                  </div>
                )}
              </div>

              {p && (
                <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] text-muted-foreground">Unit Saat Ini</p>
                    <p className="font-semibold">{p.unit_nama}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Jabatan Saat Ini</p>
                    <p className="font-semibold">{p.jabatan || "Belum ada"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Grade Saat Ini</p>
                    <p className="font-semibold">{p.gradeLabel || "-"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">P1 Dasar Saat Ini ({persenP1}%)</p>
                    <p className="font-semibold text-primary">{rupiah(p1SaatIni)}</p>
                  </div>
                </div>
              )}
            </Panel>
          </div>

          {/* 2. Jenis Perubahan & Detail */}
          <Panel className="space-y-4">
            <h2 className="text-sm font-semibold">2. Jenis Perubahan &amp; Detail Jabatan</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Bidang label="Jenis perubahan">
                <Select value={jenis} onValueChange={handleJenisChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {JENIS_USULAN.map((j) => (
                      <SelectItem key={j} value={j}>
                        {j}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Bidang>

              <div ref={mulaiSectionRef}>
                <Bidang label="Tanggal SPMT" hint="Menentukan bulan efektif P1 (Pasal 16 ayat 4)">
                  <Input type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} />
                </Bidang>
              </div>

              <div ref={jabatanSectionRef}>
                <Bidang
                  label={
                    jenis === "Promosi / Tugas Tambahan"
                      ? "Jabatan pejabat pengelola / baru"
                      : jenis === "Selesai Tugas Tambahan"
                        ? "Jabatan fungsional tujuan"
                        : isMutasiUnit
                          ? "Jabatan di unit tujuan (otomatis sama, bisa diubah)"
                          : "Jabatan fungsional baru (master UPT)"
                  }
                >
                  <div className="relative space-y-1.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        disabled={!p}
                        value={selectedJabatan ? `${selectedJabatan.nama_jabatan} (${selectedJabatan.kode_grade})` : cariJabatan}
                        placeholder={p ? "Cari nama jabatan atau grade..." : "Pilih pegawai terlebih dahulu"}
                        onFocus={() => p && setBukaDropdownJabatan(true)}
                        onChange={(e) => {
                          if (jabatanId) setJabatanId("")
                          setCariJabatan(e.target.value)
                          setBukaDropdownJabatan(true)
                        }}
                        className="pl-9 pr-9"
                      />
                      {(jabatanId || cariJabatan) && p && (
                        <button
                          type="button"
                          aria-label="Reset pilihan jabatan"
                          onClick={() => {
                            setJabatanId("")
                            setCariJabatan("")
                            setBukaDropdownJabatan(true)
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                    </div>
                    {bukaDropdownJabatan && p && (
                      <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-md">
                        {(() => {
                          const needle = cariJabatan.trim().toLowerCase()
                          const hasil = filteredJabatan.filter(
                            (j) =>
                              !needle ||
                              j.nama_jabatan.toLowerCase().includes(needle) ||
                              String(j.kode_grade || "").toLowerCase().includes(needle)
                          )
                          if (hasil.length === 0) {
                            return (
                              <p className="px-3 py-3 text-center text-xs text-muted-foreground">
                                Tidak ada jabatan yang cocok dengan &ldquo;{cariJabatan}&rdquo;.
                              </p>
                            )
                          }
                          return hasil.map((j) => {
                            const selected = String(j.id) === jabatanId
                            return (
                              <button
                                key={j.id}
                                type="button"
                                onClick={() => {
                                  setJabatanId(String(j.id))
                                  setCariJabatan("")
                                  setBukaDropdownJabatan(false)
                                }}
                                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-muted"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium text-foreground truncate">{j.nama_jabatan}</p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {j.kode_grade} · {j.kategori || "Umum"}
                                  </p>
                                </div>
                                {selected && <Check className="size-4 shrink-0 text-primary" />}
                              </button>
                            )
                          })
                        })()}
                      </div>
                    )}
                  </div>
                </Bidang>
              </div>

              <Bidang label="Grade baru (otomatis sistem)" hint="Ditetapkan otomatis dari master jabatan UPT">
                <div className="relative flex items-center">
                  <Input
                    disabled
                    value={selectedJabatan ? `${selectedJabatan.kode_grade}` : "Otomatis setelah pilih jabatan"}
                    className="pr-8 font-medium"
                  />
                  <ShieldCheck className="pointer-events-none absolute right-2.5 size-4 text-emerald-600 dark:text-emerald-400" />
                </div>
              </Bidang>
            </div>

            {jabatanSamaTanpaPindah && (
              <p className="text-xs font-medium text-destructive">
                Jabatan yang dipilih sama dengan jabatan pegawai saat ini. Pilih jabatan yang berbeda atau gunakan jenis Mutasi Unit Kerja.
              </p>
            )}

            {/* Mutasi Unit Kerja: Wajib pilih Unit Tujuan | Promosi/Tugas Tambahan: Opsional centang pindah unit */}
            {(isMutasiUnit || isPromosiTugas) && (
              <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="size-4 text-primary" />
                    <div>
                      <p className="text-xs font-semibold">
                        {isMutasiUnit ? "Unit Kerja Tujuan (Wajib)" : "Opsi Pindah Unit Kerja (Mutasi Unit)"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {isMutasiUnit
                          ? "Pilih unit kerja tujuan mutasi pegawai."
                          : "Centang jika promosi / tugas tambahan disertai perpindahan unit kerja."}
                      </p>
                    </div>
                  </div>
                  {isPromosiTugas && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={pindahUnit}
                        onChange={(e) => {
                          setPindahUnit(e.target.checked)
                          if (!e.target.checked) setUnitBaruId("")
                        }}
                        className="size-4 rounded border-border accent-primary"
                      />
                      Pindah Unit
                    </label>
                  )}
                </div>

                {tampilPindahUnit && (
                  <div ref={unitBaruSectionRef}>
                    <Bidang label="Unit Kerja Tujuan">
                      {(() => {
                        const unitTerpilih = unitList.find((u) => String(u.id) === unitBaruId)
                        return (
                          <div className="relative space-y-1.5">
                            <div className="relative">
                              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                              <Input
                                value={unitTerpilih ? unitTerpilih.nama : cariUnit}
                                placeholder="Cari unit kerja tujuan..."
                                onFocus={() => setBukaDropdownUnit(true)}
                                onChange={(e) => {
                                  if (unitBaruId) setUnitBaruId("")
                                  setCariUnit(e.target.value)
                                  setBukaDropdownUnit(true)
                                }}
                                className="bg-background pl-9 pr-9"
                              />
                              {(unitBaruId || cariUnit) && (
                                <button
                                  type="button"
                                  aria-label="Reset unit tujuan"
                                  onClick={() => {
                                    setUnitBaruId("")
                                    setCariUnit("")
                                    setBukaDropdownUnit(true)
                                  }}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                                >
                                  <X className="size-4" />
                                </button>
                              )}
                            </div>
                            {bukaDropdownUnit && (
                              <div className="max-h-52 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-md">
                                {(() => {
                                  const needle = cariUnit.trim().toLowerCase()
                                  const hasil = unitList
                                    .filter((u) => !p?.unit_id || Number(u.id) !== Number(p.unit_id))
                                    .filter((u) => !needle || u.nama.toLowerCase().includes(needle))
                                  if (hasil.length === 0) {
                                    return (
                                      <p className="px-3 py-3 text-center text-xs text-muted-foreground">
                                        Tidak ada unit kerja yang cocok.
                                      </p>
                                    )
                                  }
                                  return hasil.map((u) => {
                                    const selected = String(u.id) === unitBaruId
                                    return (
                                      <button
                                        key={u.id}
                                        type="button"
                                        onClick={() => {
                                          setUnitBaruId(String(u.id))
                                          setCariUnit("")
                                          setBukaDropdownUnit(false)
                                        }}
                                        className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-muted"
                                      >
                                        <span className="truncate font-medium text-foreground">{u.nama}</span>
                                        {selected && <Check className="size-4 shrink-0 text-primary" />}
                                      </button>
                                    )
                                  })
                                })()}
                              </div>
                            )}
                          </div>
                        )
                      })()}
                    </Bidang>
                  </div>
                )}
              </div>
            )}

            {/* Validasi Otomatis Pasal 16 ayat (4) */}
            {infoPasal16 && (
              <div
                className={`flex items-start gap-2.5 rounded-lg border p-3.5 text-xs ${infoPasal16.efektifBerjalan
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
                  : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
                  }`}
              >
                <CalendarCheck2 className="mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="font-semibold">{infoPasal16.judul}</p>
                  <p className="mt-0.5 text-[11px] opacity-90">{infoPasal16.detail}</p>
                </div>
              </div>
            )}

            <div ref={alasanSectionRef}>
              <Bidang label="Alasan perubahan" hint={`${alasan.length} karakter (minimal 10)`}>
                <AreaTeks
                  rows={3}
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  placeholder="Contoh: Kenaikan jabatan fungsional berdasarkan SK Rektor Nomor .../UN16.R/KP/2026"
                />
              </Bidang>
            </div>
          </Panel>

          {/* 3. Unggah Dokumen SK & SPMT */}
          <div ref={dokumenSectionRef}>
            <Panel className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold">3. Dokumen Pendukung (SK &amp; SPMT)</h2>
                <p className="text-[11px] text-muted-foreground">
                  Wajib mengunggah file PDF asli (maksimal 5 MB per berkas).
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Bidang label="SK jabatan/grade">
                  <Dropzone
                    nama={skFile?.name ?? (editId && existingSkName ? `${existingSkName} (tersimpan)` : null)}
                    onFile={(f) => setSkFile(f)}
                    onHapus={() => setSkFile(undefined)}
                    accept=".pdf"
                    cek={cekPdf}
                    petunjuk={editId ? "PDF • maks. 5 MB (kosongkan jika tidak diganti)" : "PDF • maks. 5 MB"}
                  />
                </Bidang>
                <Bidang label="SPMT (Surat Pernyataan Melaksanakan Tugas)">
                  <Dropzone
                    nama={spmtFile?.name ?? (editId && existingSpmtName ? `${existingSpmtName} (tersimpan)` : null)}
                    onFile={(f) => setSpmtFile(f)}
                    onHapus={() => setSpmtFile(undefined)}
                    accept=".pdf"
                    cek={cekPdf}
                    petunjuk={editId ? "PDF • maks. 5 MB (kosongkan jika tidak diganti)" : "PDF • maks. 5 MB"}
                  />
                </Bidang>
              </div>
            </Panel>
          </div>

          <div className="flex justify-end pt-2">
            <Button onClick={kirim} disabled={saving} className="gap-1.5">
              <Send className="size-4" />{" "}
              {saving ? "Mengajukan..." : editId ? "Simpan & Ajukan Ulang" : "Ajukan ke PJ Unit"}
            </Button>
          </div>
        </div>

        {/* Ringkasan */}
        <Panel className="space-y-3 lg:sticky lg:top-24">
          <h2 className="text-sm font-semibold">Ringkasan Usulan</h2>
          <div className="rounded-lg bg-muted/60 p-3 text-xs">
            <p className="text-[10px] text-muted-foreground">Saat ini</p>
            <p className="font-semibold">{p?.jabatan ? `${p.jabatan} • ${p.gradeLabel}` : "-"}</p>
            <p className="text-[10px] text-muted-foreground">Unit: {p?.unit_nama || "-"}</p>
            <p className="text-[10px] text-muted-foreground">P1 dasar: {rupiah(p1SaatIni)}</p>
          </div>
          <p className="text-center text-muted-foreground">↓</p>
          <div className="rounded-lg bg-primary/10 p-3 text-xs">
            <p className="text-[10px] text-muted-foreground">Diusulkan ({jenis})</p>
            <p className="font-semibold">
              {selectedJabatan ? `${selectedJabatan.nama_jabatan} • ${selectedJabatan.kode_grade}` : "-"}
            </p>
            <p className="text-[10px] text-muted-foreground">
              Unit:{" "}
              {tampilPindahUnit && unitBaruId
                ? unitList.find((u) => String(u.id) === unitBaruId)?.nama || "-"
                : p?.unit_nama || "-"}
            </p>
            <p className="text-[10px] text-muted-foreground">
              P1 dasar: {selectedJabatan ? rupiah(p1Baru) : "-"}
            </p>
          </div>
          <p className="flex gap-1.5 text-[10px] text-muted-foreground">
            <Info className="mt-0.5 size-3 shrink-0" /> Penentuan grade &amp; efektif P1 mengikuti Master Data UPT
            Remunerasi dan Pasal 16 ayat (4).
          </p>
        </Panel>
      </div>

      <Dialog open={validasiModal.open} onOpenChange={(o) => setValidasiModal((prev) => ({ ...prev, open: o }))}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="size-5 text-rose-600 dark:text-rose-400" />
              Lengkapi Data Usulan
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-xs text-muted-foreground">
            <p>Masih terdapat data wajib yang belum dilengkapi atau belum sesuai:</p>
            <ul className="list-disc space-y-1 pl-5 text-foreground">
              {validasiModal.items.map((item, idx) => (
                <li key={idx}>{item.label}</li>
              ))}
            </ul>
          </div>
          <DialogFooter>
            <Button
              size="sm"
              onClick={() => {
                const target = validasiModal.items[0]?.ref?.current
                setValidasiModal((prev) => ({ ...prev, open: false }))
                if (target) {
                  window.setTimeout(() => {
                    target.scrollIntoView({ behavior: "smooth", block: "center" })
                    const focusable = target.querySelector<HTMLElement>("input, textarea, button")
                    focusable?.focus()
                  }, 150)
                }
              }}
            >
              Arahkan ke Kolom
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
