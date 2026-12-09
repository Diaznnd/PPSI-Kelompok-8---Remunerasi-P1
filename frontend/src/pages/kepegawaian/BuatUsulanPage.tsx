import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowLeft, ArrowRightLeft, CalendarCheck2, Info, Send, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AreaTeks, Bidang, Dropzone } from "@/components/kepegawaian/ui"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { JENIS_USULAN } from "@/types/kepegawaian"
import { kepegawaianService } from "@/services/kepegawaianService"
import { rupiah } from "@/lib/format"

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
  const [pegawai, setPegawai] = useState<PegawaiItem[]>([])
  const [masterJabatan, setMasterJabatan] = useState<MasterJabatanItem[]>([])
  const [unitList, setUnitList] = useState<UnitItem[]>([])
  const [persenP1, setPersenP1] = useState<number>(40)
  const [loadingData, setLoadingData] = useState(true)

  const [nip, setNip] = useState("")
  const [jenis, setJenis] = useState<string>(JENIS_USULAN[0])
  const [mulai, setMulai] = useState("")
  const [jabatanId, setJabatanId] = useState("")
  const [pindahUnit, setPindahUnit] = useState(false)
  const [unitBaruId, setUnitBaruId] = useState("")
  const [alasan, setAlasan] = useState("")
  const [skFile, setSkFile] = useState<File | undefined>(undefined)
  const [spmtFile, setSpmtFile] = useState<File | undefined>(undefined)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setLoadingData(true)
    Promise.all([kepegawaianService.getPegawaiList(), kepegawaianService.getJabatanList()])
      .then(([pegawaiRes, jabatanRes]) => {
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
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Gagal memuat data pegawai dan master jabatan dari database.")
      })
      .finally(() => setLoadingData(false))
  }, [])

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
    if (jenis === "Kenaikan Jabatan Fungsional" || isSelesaiTugas) {
      return masterJabatan.filter((j) =>
        ["dosen_fungsional", "tendik_fungsional_pelaksana", "dokter"].includes(j.kategori)
      )
    }
    return masterJabatan
  }, [masterJabatan, jenis, isPromosiTugas, isSelesaiTugas])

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
        ? `Tanggal SPMT ${day} (1–15 awal bulan, Pasal 16 ayat 4).${
            tampilPindahUnit && unitBaruObj
              ? ` Pegawai langsung masuk daftar amprah ${unitBaruObj.nama} pada bulan berjalan.`
              : ""
          }`
        : `Tanggal SPMT ${day} (16–31 setelah batas 15 hari kalender awal bulan, Pasal 16 ayat 4).${
            tampilPindahUnit && p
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

  const valid =
    !!p &&
    !!mulai &&
    !!selectedJabatan &&
    !jabatanSamaTanpaPindah &&
    (!tampilPindahUnit || !!unitBaruId) &&
    alasan.trim().length >= 10 &&
    !!skFile &&
    !!spmtFile

  async function kirim() {
    if (!valid || !skFile || !spmtFile || !selectedJabatan) return
    setSaving(true)
    try {
      const res = await kepegawaianService.createUsulan({
        NIP: nip,
        jabatan_id: selectedJabatan.id,
        jabatan_baru: selectedJabatan.nama_jabatan,
        unit_baru_id: tampilPindahUnit && unitBaruId ? Number(unitBaruId) : undefined,
        jenis_perubahan: jenis,
        tanggal_berlaku: mulai,
        alasan: alasan.trim(),
        dokumen_sk: skFile,
        dokumen_spmt: spmtFile,
      })
      toast.success(res?.message || `Usulan ${res?.usulan?.kode_usulan || ""} berhasil diajukan dan menunggu persetujuan PJ Unit.`)
      navigate("/kepegawaian/usulan")
    } catch (err: any) {
      const msg = err?.response?.data?.message
      toast.error(msg || "Gagal mengajukan usulan jabatan ke server.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Link to="/kepegawaian/usulan" className="mb-3 inline-flex items-center gap-1 text-xs text-primary hover:underline">
        <ArrowLeft className="size-3" /> Kembali <span className="text-muted-foreground">Usulan Jabatan/Grade</span>
      </Link>
      <PageHeading
        title="Buat Usulan Jabatan/Grade"
        desc="Sesuai Peraturan Rektor No. 2 Tahun 2026 (Pasal 16 ayat 4) menggunakan master data UPT Remunerasi."
      />

      <div className="grid items-start gap-6 pb-20 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-5">
          {/* 1. Pilih Pegawai */}
          <Panel className="space-y-4">
            <h2 className="text-sm font-semibold">1. Pilih Pegawai</h2>
            <Bidang label="Pegawai aktif unit">
              <Select value={nip} onValueChange={handlePegawaiChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={loadingData ? "Memuat pegawai dari database..." : "Pilih pegawai aktif"} />
                </SelectTrigger>
                <SelectContent>
                  {pegawai
                    .filter((x) => x.aktif)
                    .map((x) => (
                      <SelectItem key={x.nip} value={x.nip}>
                        {x.nama} ({x.nip})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Bidang>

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

              <Bidang label="Tanggal SPMT" hint="Menentukan bulan efektif P1 (Pasal 16 ayat 4)">
                <Input type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} />
              </Bidang>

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
                <Select value={jabatanId} onValueChange={setJabatanId} disabled={!p}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={p ? "Pilih jabatan dari master UPT" : "Pilih pegawai terlebih dahulu"} />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredJabatan.map((j) => (
                      <SelectItem key={j.id} value={String(j.id)}>
                        {j.nama_jabatan} ({j.kode_grade})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Bidang>

              <Bidang label="Grade baru (otomatis sistem)" hint="Ditetapkan otomatis dari master jabatan UPT">
                <div className="relative flex items-center">
                  <Input
                    disabled
                    value={selectedJabatan ? `${selectedJabatan.kode_grade}` : "Otomatis setelah pilih jabatan"}
                    className="pr-8 font-medium"
                  />
                  <ShieldCheck className="pointer-events-none absolute right-2.5 size-4 text-emerald-600" />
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
                  <Bidang label="Unit Kerja Tujuan">
                    <Select value={unitBaruId} onValueChange={setUnitBaruId}>
                      <SelectTrigger className="w-full bg-background">
                        <SelectValue placeholder="Pilih unit kerja tujuan" />
                      </SelectTrigger>
                      <SelectContent>
                        {unitList
                          .filter((u) => !p?.unit_id || Number(u.id) !== Number(p.unit_id))
                          .map((u) => (
                            <SelectItem key={u.id} value={String(u.id)}>
                              {u.nama}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </Bidang>
                )}
              </div>
            )}

            {/* Validasi Otomatis Pasal 16 ayat (4) */}
            {infoPasal16 && (
              <div
                className={`flex items-start gap-2.5 rounded-lg border p-3.5 text-xs ${
                  infoPasal16.efektifBerjalan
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

            <Bidang label="Alasan perubahan" hint={`${alasan.length} karakter (minimal 10)`}>
              <AreaTeks
                rows={3}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: Kenaikan jabatan fungsional berdasarkan SK Rektor Nomor .../UN16.R/KP/2026"
              />
            </Bidang>
          </Panel>

          {/* 3. Unggah Dokumen SK & SPMT */}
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
                  nama={skFile?.name ?? null}
                  onFile={(f) => setSkFile(f)}
                  onHapus={() => setSkFile(undefined)}
                  accept=".pdf"
                  cek={cekPdf}
                  petunjuk="PDF • maks. 5 MB"
                />
              </Bidang>
              <Bidang label="SPMT (Surat Pernyataan Melaksanakan Tugas)">
                <Dropzone
                  nama={spmtFile?.name ?? null}
                  onFile={(f) => setSpmtFile(f)}
                  onHapus={() => setSpmtFile(undefined)}
                  accept=".pdf"
                  cek={cekPdf}
                  petunjuk="PDF • maks. 5 MB"
                />
              </Bidang>
            </div>
          </Panel>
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

      <div className="sticky bottom-0 -mx-4 flex justify-between border-t bg-card px-4 py-3 md:-mx-8 md:px-8">
        <Button asChild variant="outline">
          <Link to="/kepegawaian/usulan">Batal</Link>
        </Button>
        <Button onClick={kirim} disabled={!valid || saving}>
          <Send /> {saving ? "Mengajukan..." : "Ajukan ke PJ Unit"}
        </Button>
      </div>
    </>
  )
}
