import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { CalendarClock, CalendarX2, Check, ChevronDown, FileText, FlaskConical, Gavel, Hourglass, Info, Paperclip, Plus, Search, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AreaTeks, Avatar, Bidang } from "@/components/kepegawaian/ui"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { JENIS_HUKUMAN_BY_TINGKAT, KATEGORI_PELAKSANA, TINGKAT_HUKUMAN, hariInklusif, progresHukuman, statusHukuman, tglID, type Hukuman, type StatusHukuman, type TingkatHukuman } from "@/types/kepegawaian"
import { kepegawaianService } from "@/services/kepegawaianService"
import { cn } from "@/lib/utils"

const TINGKAT = Object.keys(TINGKAT_HUKUMAN) as TingkatHukuman[]
const MAKS_SK = 5 * 1024 * 1024
const TIPE_SK = ["application/pdf", "image/jpeg", "image/png"]
const KET_TINGKAT: Record<TingkatHukuman, string> = {
  Ringan: "Potongan P1 0%",
  Sedang: "Potongan P1 25%",
  Berat: "Pemberhentian 100%; turun/bebas jabatan sesuai jabatan baru",
}

/** Jenis hukuman berat yang P1-nya dibayar sesuai jabatan baru (bukan dipotong persentase). */
const isPerubahanJabatan = (tingkat: TingkatHukuman, jenis: string) =>
  tingkat === "Berat" && /penurunan jabatan|pembebasan dari jabatan/i.test(jenis) && !/pemberhentian/i.test(jenis)

const isPembebasanJabatan = (tingkat: TingkatHukuman, jenis: string) =>
  isPerubahanJabatan(tingkat, jenis) && /pembebasan dari jabatan/i.test(jenis)

type MasterJabatan = { id: number; nama_jabatan: string; kategori: string; kode_grade: string; nilai_grade: number }

const labelJabatan = (j?: { nama: string; grade?: string | null } | null) => (j ? `${j.nama}${j.grade ? ` (${j.grade})` : ""}` : "-")

const keteranganPotongan = (h: Hukuman) =>
  h.perubahan_jabatan ? "P1 sesuai jabatan baru" : `Potongan P1 ${h.potongan_p1 ?? TINGKAT_HUKUMAN[h.tingkat]}%`

const warnaStatus: Partial<Record<StatusHukuman, string>> = {
  Aktif: "border-red-200 dark:border-red-800/60 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200",
  "Menunggu persetujuan": "border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200",
  Ditolak: "border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200",
}

async function bukaSk(h: Hukuman) {
  try {
    const blob = await kepegawaianService.unduhSkHukuman(h.raw_id ?? h.id)
    window.open(URL.createObjectURL(blob), "_blank", "noopener,noreferrer")
  } catch {
    toast.error("Gagal membuka berkas SK.")
  }
}

const pesanGalat = (err: unknown, cadangan: string) => {
  const data = (err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data
  return (data?.errors && Object.values(data.errors)[0]?.[0]) || data?.message || cadangan
}
const warnaTingkat: Record<TingkatHukuman, string> = { Ringan: "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200", Sedang: "border-amber-200 dark:border-amber-800/60 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200", Berat: "border-red-200 dark:border-red-800/60 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200" }

function tambahBulanIso(mulaiIso: string, bulan: number): string {
  if (!mulaiIso) return ""
  const [y, m, d] = mulaiIso.split("-").map(Number)
  if (!y || !m || !d) return ""
  const dt = new Date(y, m - 1 + bulan, d)
  const yy = dt.getFullYear()
  const mm = String(dt.getMonth() + 1).padStart(2, "0")
  const dd = String(dt.getDate()).padStart(2, "0")
  return `${yy}-${mm}-${dd}`
}

function FormHukuman({ hukuman, daftarPegawai, masterJabatan, onClose, onSuccess }: { hukuman?: Hukuman; daftarPegawai: any[]; masterJabatan: MasterJabatan[]; onClose: () => void; onSuccess?: () => void }) {
  const ubah = !!hukuman
  const todayIso = new Date().toLocaleDateString("en-CA")
  const initialTingkat: TingkatHukuman = hukuman?.tingkat ?? "Ringan"
  const initialJenis = hukuman?.jenis ?? JENIS_HUKUMAN_BY_TINGKAT[initialTingkat][0].label

  const [nip, setNip] = useState(hukuman?.nip ?? "")
  const [cariPegawai, setCariPegawai] = useState("")
  const [dropdownPegawaiOpen, setDropdownPegawaiOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const [tingkat, setTingkat] = useState<TingkatHukuman>(initialTingkat)
  const [jenis, setJenis] = useState(initialJenis)
  const [sk, setSk] = useState(hukuman?.sk ?? "")
  const [mulai, setMulai] = useState(hukuman?.mulai ?? "")
  const [akhir, setAkhir] = useState(hukuman?.berakhir ?? "")
  const [uraian, setUraian] = useState(hukuman?.uraian ?? "")
  const [berkasSk, setBerkasSk] = useState<File | null>(null)
  const [jabatanTujuanId, setJabatanTujuanId] = useState(hukuman?.jabatan_tujuan_id ? String(hukuman.jabatan_tujuan_id) : "")
  const inputSk = useRef<HTMLInputElement>(null)
  const [galat, setGalat] = useState("")
  const [saving, setSaving] = useState(false)

  const opsiJenis = JENIS_HUKUMAN_BY_TINGKAT[tingkat]
  const opsiTerpilih = opsiJenis.find((o) => o.label === jenis) ?? opsiJenis[0]
  const isPermanen = Boolean(opsiTerpilih?.permanen)
  const isRingan = tingkat === "Ringan"
  const butuhTanggalBerakhir = !isPermanen && !isRingan
  const durasi = mulai && akhir && akhir > mulai ? hariInklusif(mulai, akhir) : null
  const skWajib = !hukuman?.ada_sk
  const perubahanJabatan = isPerubahanJabatan(tingkat, jenis)
  const pembebasan = isPembebasanJabatan(tingkat, jenis)

  function pilihSk(f?: File) {
    if (!f) return
    if (!TIPE_SK.includes(f.type)) return void toast.error("Berkas SK harus PDF, JPG, atau PNG.")
    if (f.size > MAKS_SK) return void toast.error("Ukuran berkas SK maksimal 5 MB.")
    setBerkasSk(f)
  }

  const pegawaiAktifList = useMemo(
    () => daftarPegawai.filter((p) => p.aktif || p.nip === nip),
    [daftarPegawai, nip]
  )
  const pegawaiTerfilter = useMemo(() => {
    const q = cariPegawai.trim().toLowerCase()
    if (!q) return pegawaiAktifList
    return pegawaiAktifList.filter((p) => `${p.nama} ${p.nip}`.toLowerCase().includes(q))
  }, [pegawaiAktifList, cariPegawai])
  const pegawaiTerpilih = pegawaiAktifList.find((p) => p.nip === nip)
  const nilaiSaatIni = Number(pegawaiTerpilih?.nilai_grade || 0)
  const opsiJabatanTujuan = useMemo(
    () =>
      masterJabatan
        .filter((j) => !pembebasan || KATEGORI_PELAKSANA.includes(j.kategori))
        .filter((j) => !nilaiSaatIni || (j.nilai_grade > 0 && j.nilai_grade < nilaiSaatIni))
        .sort((a, b) => b.nilai_grade - a.nilai_grade),
    [masterJabatan, pembebasan, nilaiSaatIni]
  )

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownPegawaiOpen(false)
      }
    }
    document.addEventListener("mousedown", handleOutside)
    return () => document.removeEventListener("mousedown", handleOutside)
  }, [])

  function hitungAkhirOtomatis(tglMulai: string, t: TingkatHukuman, jLabel: string): string {
    const opsi = JENIS_HUKUMAN_BY_TINGKAT[t].find((o) => o.label === jLabel)
    if (!tglMulai || !opsi) return ""
    if (opsi.permanen || !opsi.durasiBulan) return ""
    return tambahBulanIso(tglMulai, opsi.durasiBulan)
  }

  function handleUbahTingkat(t: TingkatHukuman) {
    setTingkat(t)
    const jBaru = JENIS_HUKUMAN_BY_TINGKAT[t][0].label
    setJenis(jBaru)
    setAkhir(hitungAkhirOtomatis(mulai, t, jBaru))
  }

  function handleUbahJenis(jLabel: string) {
    setJenis(jLabel)
    setAkhir(hitungAkhirOtomatis(mulai, tingkat, jLabel))
  }

  function handleUbahMulai(val: string) {
    setMulai(val)
    const otomatis = hitungAkhirOtomatis(val, tingkat, jenis)
    if (otomatis || isPermanen) {
      setAkhir(otomatis)
    }
  }

  async function simpan() {
    const p = daftarPegawai.find((x) => x.nip === nip)
    if (!p) return setGalat("Pilih pegawai terlebih dahulu.")
    if (!sk.trim()) return setGalat("Nomor SK hukuman wajib diisi.")
    if (!mulai) return setGalat("Tanggal mulai (TMT Hukuman) wajib diisi.")
    if (!ubah && mulai < todayIso) return setGalat("Tanggal mulai (TMT Hukuman) tidak boleh tanggal yang sudah lampau.")
    if (butuhTanggalBerakhir && !akhir) return setGalat("Tanggal berakhir wajib diisi untuk hukuman berjangka waktu.")
    if (akhir && akhir <= mulai) return setGalat("Rentang tanggal tidak logis: Tanggal berakhir harus setelah tanggal mulai (tidak boleh di tanggal yang sama atau sebelumnya).")
    if (uraian.trim().length < 10) return setGalat("Uraian pelanggaran minimal 10 karakter.")
    if (skWajib && !berkasSk) return setGalat("Berkas SK hukuman disiplin wajib diunggah.")
    if (perubahanJabatan && !jabatanTujuanId) return setGalat("Pilih jabatan pegawai selama masa hukuman.")
    const isi = {
      tingkat,
      jenis,
      sk: sk.trim(),
      mulai,
      berakhir: isPermanen ? "" : akhir,
      uraian: uraian.trim(),
      berkas_sk: berkasSk,
      ...(perubahanJabatan ? { jabatan_tujuan_id: jabatanTujuanId } : {}),
    }
    setSaving(true)
    try {
      if (hukuman) {
        await kepegawaianService.updateHukuman(hukuman.raw_id ?? hukuman.id, isi)
        toast.success("Perubahan disimpan dan diajukan kembali ke PJ Unit.")
      } else {
        await kepegawaianService.createHukuman({ NIP: p.nip, ...isi })
        toast.success("Hukuman disiplin dicatat dan diajukan ke PJ Unit untuk persetujuan.")
      }
      onSuccess?.()
      onClose()
    } catch (err: any) {
      const msg = pesanGalat(err, "Gagal menyimpan hukuman disiplin.")
      setGalat(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl!">
        <DialogHeader><DialogTitle>{ubah ? `Ubah Hukuman Disiplin ${hukuman.id}` : "Catat Hukuman Disiplin"}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          {hukuman?.status_persetujuan === "ditolak" && hukuman.catatan_keputusan && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
              <p className="font-semibold">Ditolak PJ Unit{hukuman.diputuskan_oleh_nama ? ` oleh ${hukuman.diputuskan_oleh_nama}` : ""}{hukuman.diputuskan_at ? ` · ${hukuman.diputuskan_at}` : ""}</p>
              <p className="mt-0.5">{hukuman.catatan_keputusan}</p>
            </div>
          )}
          <Bidang label="Pegawai">
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                disabled={ubah}
                onClick={() => !ubah && setDropdownPegawaiOpen((o) => !o)}
                className={cn(
                  "flex h-9 w-full items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-xs transition-colors",
                  ubah ? "cursor-not-allowed opacity-60" : "hover:bg-accent/40"
                )}
              >
                <span className={pegawaiTerpilih ? "text-foreground truncate" : "text-muted-foreground"}>
                  {pegawaiTerpilih ? `${pegawaiTerpilih.nama} • ${pegawaiTerpilih.nip}` : "Cari & pilih pegawai aktif"}
                </span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
              </button>

              {dropdownPegawaiOpen && !ubah && (
                <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover p-2 shadow-md">
                  <div className="relative mb-2">
                    <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      autoFocus
                      value={cariPegawai}
                      onChange={(e) => setCariPegawai(e.target.value)}
                      placeholder="Cari nama atau NIP pegawai..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {pegawaiTerfilter.length === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">Pegawai tidak ditemukan.</p>
                    ) : (
                      pegawaiTerfilter.map((p) => (
                        <button
                          key={p.nip}
                          type="button"
                          onClick={() => {
                            setNip(p.nip)
                            setDropdownPegawaiOpen(false)
                            setCariPegawai("")
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs hover:bg-accent",
                            p.nip === nip && "bg-primary/10 font-semibold text-primary"
                          )}
                        >
                          <span className="truncate">{p.nama} • {p.nip}</span>
                          {p.nip === nip && <Check className="size-3.5 shrink-0" />}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </Bidang>

          <Bidang label="Tingkat hukuman">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {TINGKAT.map((t) => (
                <button key={t} type="button" role="radio" aria-checked={tingkat === t} onClick={() => handleUbahTingkat(t)} className={cn("rounded-lg border p-3 text-left", tingkat === t ? "border-primary bg-primary/10" : "hover:bg-muted")}>
                  <p className="text-xs font-semibold">{t}</p><p className="text-[10px] text-muted-foreground">{KET_TINGKAT[t]}</p>
                </button>
              ))}
            </div>
          </Bidang>

          <div className="grid gap-4 sm:grid-cols-2">
            <Bidang label="Jenis hukuman">
              <Select value={jenis} onValueChange={handleUbahJenis}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {opsiJenis.map((j) => (
                    <SelectItem key={j.label} value={j.label}>{j.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Bidang>
            <Bidang label="Nomor SK hukuman"><Input value={sk} onChange={(e) => setSk(e.target.value)} placeholder="0731/UN16.R/KP/2026" /></Bidang>
            <Bidang label="Tanggal mulai (TMT Hukuman)" hint={!ubah ? "Minimal hari ini" : undefined}>
              <Input type="date" value={mulai} min={!ubah ? todayIso : undefined} onChange={(e) => handleUbahMulai(e.target.value)} />
            </Bidang>
            <Bidang
              label={isPermanen ? "Tanggal berakhir (Permanen)" : isRingan ? "Tanggal berakhir (Opsional)" : "Tanggal berakhir"}
              hint={
                isPermanen
                  ? "Status kepegawaian berakhir"
                  : durasi
                  ? `Durasi ${durasi} hari${opsiTerpilih?.durasiBulan ? ` (${opsiTerpilih.durasiBulan} bulan)` : ""}`
                  : opsiTerpilih?.durasiBulan
                  ? `Otomatis +${opsiTerpilih.durasiBulan} bulan`
                  : isRingan
                  ? "0% potongan P1"
                  : undefined
              }
            >
              <Input
                type="date"
                value={isPermanen ? "" : akhir}
                disabled={isPermanen}
                min={mulai || (!ubah ? todayIso : undefined)}
                onChange={(e) => setAkhir(e.target.value)}
              />
            </Bidang>
          </div>
          {perubahanJabatan && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-800/60 dark:bg-amber-950/30">
              <Bidang
                label={pembebasan ? "Jabatan pelaksana selama masa hukuman" : "Jabatan selama masa hukuman"}
                hint={pegawaiTerpilih ? `Jabatan saat ini: ${pegawaiTerpilih.jabatan || "-"}${pegawaiTerpilih.gradeLabel ? ` (${pegawaiTerpilih.gradeLabel})` : ""}` : "Pilih pegawai terlebih dahulu"}
              >
                <Select value={jabatanTujuanId} onValueChange={setJabatanTujuanId} disabled={!pegawaiTerpilih}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Pilih jabatan dengan grade lebih rendah" /></SelectTrigger>
                  <SelectContent>
                    {opsiJabatanTujuan.length === 0 ? (
                      <p className="px-2 py-3 text-xs text-muted-foreground">Tidak ada jabatan dengan grade lebih rendah.</p>
                    ) : (
                      opsiJabatanTujuan.map((j) => (
                        <SelectItem key={j.id} value={String(j.id)}>{j.nama_jabatan} — {j.kode_grade}</SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </Bidang>
              <p className="flex gap-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Tidak ada potongan persentase. Selama masa hukuman, P1 dihitung dari jabatan ini. Data master jabatan pegawai tidak diubah;
                setelah hukuman berakhir P1 kembali ke jabatan master dan sistem mengingatkan Kepegawaian untuk meninjau jabatan pegawai.
              </p>
            </div>
          )}
          <Bidang label="Berkas SK hukuman" hint={skWajib ? "Wajib · PDF, JPG, PNG · maks. 5 MB" : "Kosongkan bila tidak mengganti SK"}>
            <input ref={inputSk} type="file" accept=".pdf,.jpg,.jpeg,.png" hidden onChange={(e) => pilihSk(e.target.files?.[0])} />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => inputSk.current?.click()}>
                <Paperclip className="size-3.5" /> {berkasSk ? "Ganti berkas" : "Pilih berkas SK"}
              </Button>
              {berkasSk ? (
                <span className="flex items-center gap-1 text-xs font-medium">
                  {berkasSk.name}
                  <button type="button" aria-label="Hapus berkas" onClick={() => setBerkasSk(null)} className="rounded p-0.5 hover:bg-muted">
                    <X className="size-3.5" />
                  </button>
                </span>
              ) : hukuman?.ada_sk ? (
                <button type="button" className="flex items-center gap-1 text-xs text-primary hover:underline" onClick={() => bukaSk(hukuman)}>
                  <FileText className="size-3.5" /> {hukuman.sk_nama || "SK saat ini"}
                </button>
              ) : null}
            </div>
          </Bidang>
          <Bidang label="Uraian pelanggaran"><AreaTeks rows={3} value={uraian} onChange={(e) => setUraian(e.target.value)} placeholder="Contoh: Tidak masuk kerja tanpa alasan sah secara kumulatif 12 hari dalam satu tahun." /></Bidang>
          <div className="flex gap-2 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 p-3 text-xs text-sky-900 dark:text-sky-200">
            <Info className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Ketentuan PP No. 94 Tahun 2021 &amp; Perhitungan P1:</p>
              <p className="mt-0.5">Keputusan hukuman disiplin mulai berlaku pada hari ke-15 sejak diterima pegawai (jika tidak ada keberatan) atau sesuai tanggal keputusan upaya administratif. Tanggal berakhir dihitung otomatis sesuai durasi jenis hukuman dan tetap dapat disesuaikan dengan SK.</p>
              <p className="mt-1">Setelah disimpan, hukuman <strong>menunggu persetujuan PJ Unit</strong> dan baru memotong P1 setelah disetujui. Potongan berlaku untuk periode P1 (bulan absensi) yang tanggal 1-nya masih dalam masa hukuman.</p>
            </div>
          </div>
          {galat && <p className="text-xs text-destructive">{galat}</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button><Button onClick={simpan} disabled={saving}>{saving ? "Menyimpan..." : ubah ? "Simpan & Ajukan Ulang" : "Simpan & Ajukan ke PJ Unit"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DialogBatalkan({ hukuman, onClose, onSuccess }: { hukuman: Hukuman; onClose: () => void; onSuccess: () => void }) {
  const [alasan, setAlasan] = useState("")
  const [saving, setSaving] = useState(false)

  async function kirim() {
    setSaving(true)
    try {
      await kepegawaianService.batalkanHukuman(hukuman.raw_id ?? hukuman.id, alasan.trim())
      toast.success("Hukuman disiplin dibatalkan. Riwayat tetap tersimpan.")
      onSuccess()
      onClose()
    } catch (err) {
      toast.error(pesanGalat(err, "Gagal membatalkan hukuman."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Batalkan Hukuman {hukuman.id}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-xs">
          <p className="text-muted-foreground">
            {hukuman.nama} · SK {hukuman.sk}. Pembatalan tidak menghapus data dan tidak mengubah P1 yang sudah dihitung; hukuman tidak lagi dipakai pada perhitungan berikutnya.
          </p>
          <Bidang label="Alasan pembatalan">
            <AreaTeks rows={3} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: Salah input pegawai; SK dicabut melalui keputusan upaya administratif." />
          </Bidang>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Tutup</Button>
          <Button variant="destructive" onClick={kirim} disabled={saving || alasan.trim().length < 10}>{saving ? "Membatalkan..." : "Batalkan Hukuman"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DialogTinjauJabatan({ hukuman, onClose, onSuccess }: { hukuman: Hukuman; onClose: () => void; onSuccess: () => void }) {
  const [catatan, setCatatan] = useState("")
  const [saving, setSaving] = useState(false)

  async function kirim() {
    setSaving(true)
    try {
      await kepegawaianService.tinjauPemulihanHukuman(hukuman.raw_id ?? hukuman.id, catatan.trim() || undefined)
      toast.success("Peninjauan jabatan pasca hukuman dicatat.")
      onSuccess()
      onClose()
    } catch (err) {
      toast.error(pesanGalat(err, "Gagal mencatat peninjauan."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Tinjau Jabatan Pasca Hukuman</DialogTitle></DialogHeader>
        <div className="space-y-3 text-xs">
          <p>
            Masa hukuman <strong>{hukuman.nama}</strong> berakhir {hukuman.berakhir ? tglID(hukuman.berakhir) : "-"}. Mulai periode berikutnya P1 kembali dihitung dari jabatan di data master.
          </p>
          <div className="rounded-lg border bg-muted/40 p-3">
            <p>Jabatan sebelum hukuman: <strong>{labelJabatan(hukuman.jabatan_asal)}</strong></p>
            <p>Jabatan selama hukuman: <strong>{labelJabatan(hukuman.jabatan_tujuan)}</strong></p>
          </div>
          <p className="text-muted-foreground">
            Bila jabatan pegawai setelah hukuman berbeda dari data master (sesuai keputusan pejabat berwenang),{" "}
            <Link to="/kepegawaian/usulan/baru" className="font-semibold text-primary hover:underline">ajukan usulan perubahan jabatan</Link> terlebih dahulu.
          </p>
          <Bidang label="Catatan peninjauan (opsional)">
            <AreaTeks rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: Dikembalikan ke jabatan semula sesuai SK pemulihan." />
          </Bidang>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Tutup</Button>
          <Button onClick={kirim} disabled={saving}>{saving ? "Menyimpan..." : "Tandai Sudah Ditinjau"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type HasilUji = { dibuat: { id: number; pegawai: string; skenario: string }[]; dilewati: string[] }

/** KHUSUS LOKAL (npm run dev): tombol membuat & menghapus data uji alur hukuman disiplin. */
function PanelDataUji({ onSelesai }: { onSelesai: () => void }) {
  const [proses, setProses] = useState<"generate" | "hapus" | null>(null)
  const [hasil, setHasil] = useState<HasilUji | null>(null)

  async function generate() {
    setProses("generate")
    try {
      const res = await kepegawaianService.generateHukumanUji()
      setHasil({ dibuat: res.dibuat, dilewati: res.dilewati })
      toast.success(res.message)
      onSelesai()
    } catch (err) {
      toast.error(pesanGalat(err, "Gagal membuat data uji."))
    } finally {
      setProses(null)
    }
  }

  async function hapus() {
    setProses("hapus")
    try {
      const res = await kepegawaianService.hapusHukumanUji()
      setHasil(null)
      toast.success(res.message)
      onSelesai()
    } catch (err) {
      toast.error(pesanGalat(err, "Gagal menghapus data uji."))
    } finally {
      setProses(null)
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-violet-300 bg-violet-50/60 p-4 text-xs dark:border-violet-800/60 dark:bg-violet-950/20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-violet-600 dark:text-violet-300" />
          <div>
            <p className="font-semibold text-violet-900 dark:text-violet-100">Data uji hukuman disiplin (hanya lokal)</p>
            <p className="text-violet-800/80 dark:text-violet-200/80">
              Membuat 5 skenario pada pegawai di unit Anda: menunggu PJ, turun jabatan, aktif, pembebasan yang sudah berakhir (memicu pengingat), dan ditolak PJ.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={hapus} disabled={proses !== null}>
            <Trash2 className="size-3.5" /> {proses === "hapus" ? "Menghapus..." : "Hapus Data Uji"}
          </Button>
          <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700" onClick={generate} disabled={proses !== null}>
            <FlaskConical className="size-3.5" /> {proses === "generate" ? "Membuat..." : "Generate Data Uji"}
          </Button>
        </div>
      </div>
      {hasil && (
        <div className="space-y-1.5 border-t border-violet-200 pt-3 dark:border-violet-800/60">
          {hasil.dibuat.map((d) => (
            <p key={d.id} className="flex gap-1.5">
              <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
              <span><strong>{d.pegawai}</strong> — {d.skenario}</span>
            </p>
          ))}
          {hasil.dilewati.map((d) => (
            <p key={d} className="flex gap-1.5 text-amber-800 dark:text-amber-300">
              <X className="mt-0.5 size-3.5 shrink-0" /> Dilewati: {d}
            </p>
          ))}
          <p className="pt-1 text-violet-800/80 dark:text-violet-200/80">
            Langkah uji: login sebagai PJ Unit → menu <strong>Approval Hukuman Disiplin</strong> untuk menyetujui/menolak. Skenario yang sudah berakhir langsung muncul sebagai <strong>Tinjau jabatan</strong> di sini.
          </p>
        </div>
      )}
    </div>
  )
}

export default function HukumanDisiplinPage() {
  const [hukuman, setHukuman] = useState<Hukuman[]>([])
  const [daftarPegawai, setDaftarPegawai] = useState<any[]>([])
  const [batal, setBatal] = useState<Hukuman | null>(null)
  const [tinjau, setTinjau] = useState<Hukuman | null>(null)
  const [masterJabatan, setMasterJabatan] = useState<MasterJabatan[]>([])
  const [q, setQ] = useState("")
  const [status, setStatus] = useState("semua")
  const [tingkat, setTingkat] = useState("semua")
  const [form, setForm] = useState<"baru" | Hukuman | null>(null)

  const fetchData = async () => {
    try {
      const [resHukuman, resPegawai, resJabatan] = await Promise.all([
        kepegawaianService.getHukumanList(),
        kepegawaianService.getPegawaiList(),
        kepegawaianService.getJabatanList().catch(() => null),
      ])
      if (resHukuman?.data) setHukuman(resHukuman.data)
      if (Array.isArray(resJabatan?.data)) setMasterJabatan(resJabatan.data)
      if (resPegawai?.data) {
        setDaftarPegawai(resPegawai.data.map((p: any) => ({
          nip: p.NIP || p.nip,
          nama: p.nama,
          aktif: p.aktif,
          jabatan: p.jabatan?.nama_jabatan || (typeof p.jabatan === "string" ? p.jabatan : "") || p.jabatan_nama || "",
          gradeLabel: p.grade?.kode_grade || p.jabatan?.grade?.kode_grade || p.grade_kode || "",
          nilai_grade: Number(p.grade?.nilai || p.jabatan?.grade?.nilai || p.grade_nilai || 0),
        })))
      }
    } catch {
      setHukuman([])
      setDaftarPegawai([])
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const rows = useMemo(() => hukuman.filter((h) => (h.nama + h.nip + h.sk).toLowerCase().includes(q.toLowerCase())).filter((h) => status === "semua" || statusHukuman(h) === status).filter((h) => tingkat === "semua" || h.tingkat === tingkat), [hukuman, q, status, tingkat])
  const hitung = (s: StatusHukuman) => hukuman.filter((h) => statusHukuman(h) === s).length
  const perluTinjau = hukuman.filter((h) => h.perlu_tinjau_pemulihan)
  const kartu = [[hitung("Menunggu persetujuan"), "Menunggu persetujuan PJ Unit", Hourglass], [hitung("Aktif"), "Aktif memengaruhi P1", Gavel], [hitung("Akan berlaku"), "Akan berlaku", CalendarClock], [hitung("Berakhir"), "Sudah berakhir", CalendarX2]] as const

  return (
    <>
      <PageHeading title="Hukuman Disiplin" desc="Catat hukuman disiplin pegawai beserta SK-nya. Hukuman berlaku dan memotong P1 setelah disetujui PJ Unit." action={<Button onClick={() => setForm("baru")}><Plus /> Catat Hukuman</Button>} />
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {kartu.map(([n, l, Icon]) => (
            <Panel key={l} className="flex items-center gap-3 p-4"><span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span><div><p className="text-xl font-bold leading-none">{n}</p><p className="mt-1 text-[10px] text-muted-foreground">{l}</p></div></Panel>
          ))}
        </div>
        {import.meta.env.DEV && <PanelDataUji onSelesai={fetchData} />}
        {perluTinjau.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/80 p-4 text-xs dark:border-amber-900/60 dark:bg-amber-950/30">
            <p className="text-amber-950 dark:text-amber-100">
              <strong>{perluTinjau.length} pegawai</strong> telah selesai menjalani hukuman penurunan/pembebasan jabatan. Tinjau jabatannya agar data master sesuai.
            </p>
            <Button size="sm" variant="outline" onClick={() => setTinjau(perluTinjau[0])}>Tinjau sekarang</Button>
          </div>
        )}
        <Panel className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Cari pegawai, NIP, atau nomor SK" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="semua">Semua status</SelectItem><SelectItem value="Menunggu persetujuan">Menunggu persetujuan</SelectItem><SelectItem value="Ditolak">Ditolak PJ</SelectItem><SelectItem value="Dibatalkan">Dibatalkan</SelectItem><SelectItem value="Aktif">Aktif</SelectItem><SelectItem value="Akan berlaku">Akan berlaku</SelectItem><SelectItem value="Berakhir">Berakhir</SelectItem></SelectContent></Select>
            <Select value={tingkat} onValueChange={setTingkat}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="semua">Semua tingkat</SelectItem>{TINGKAT.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[56rem] text-xs">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground"><tr>{["Pegawai", "Tingkat", "Jenis hukuman", "Masa berlaku", "Status", "Aksi"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">Tidak ada data hukuman yang cocok.</td></tr>}
                {rows.map((h) => {
                  const st = statusHukuman(h)
                  return (
                    <tr key={h.id} className="border-t odd:bg-muted/20">
                      <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar nama={h.nama} /><div><p className="font-semibold">{h.nama}</p><p className="text-[10px] text-muted-foreground">{h.nip}</p></div></div></td>
                      <td className="px-4 py-3"><Badge variant="outline" className={warnaTingkat[h.tingkat]}>{h.tingkat}</Badge><p className="mt-1 text-[10px] text-muted-foreground">{keteranganPotongan(h)}</p></td>
                      <td className="max-w-64 px-4 py-3"><p>{h.jenis}</p>{h.jabatan_tujuan && <p className="mt-0.5 text-[10px] text-amber-800 dark:text-amber-300">{labelJabatan(h.jabatan_asal)} → {labelJabatan(h.jabatan_tujuan)}</p>}<p className="text-[10px] text-muted-foreground">SK {h.sk}</p>{h.ada_sk && <button className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-primary hover:underline" onClick={() => bukaSk(h)}><FileText className="size-3" /> Lihat SK</button>}</td>
                      <td className="px-4 py-3"><p>{tglID(h.mulai)} – {h.berakhir ? tglID(h.berakhir) : (h.tingkat === "Berat" ? "Permanen" : "Tidak ada masa potongan")}</p><div className="mt-1.5 h-1 w-40 rounded-full bg-muted"><div className={cn("h-1 rounded-full", st === "Aktif" ? "bg-red-500" : "bg-slate-400")} style={{ width: `${Math.round(progresHukuman(h) * 100)}%` }} /></div></td>
                      <td className="max-w-56 px-4 py-3">
                        <Badge variant={warnaStatus[st] ? "outline" : "secondary"} className={warnaStatus[st]}>{st}</Badge>
                        {h.diputuskan_oleh_nama && st !== "Menunggu persetujuan" && st !== "Dibatalkan" && (
                          <p className="mt-1 text-[10px] text-muted-foreground">{st === "Ditolak" ? "Ditolak" : "Disetujui"} PJ Unit oleh {h.diputuskan_oleh_nama}{h.diputuskan_at ? ` · ${h.diputuskan_at}` : ""}</p>
                        )}
                        {st === "Ditolak" && h.catatan_keputusan && <p className="mt-1 text-[10px] text-rose-700 dark:text-rose-300">{h.catatan_keputusan}</p>}
                        {st === "Dibatalkan" && h.alasan_pembatalan && <p className="mt-1 text-[10px] text-muted-foreground">{h.alasan_pembatalan}</p>}
                        {h.perlu_tinjau_pemulihan && <Badge variant="outline" className="mt-1 border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">Tinjau jabatan</Badge>}
                        {h.pemulihan_ditinjau_at && <p className="mt-1 text-[10px] text-muted-foreground">Jabatan ditinjau {h.pemulihan_ditinjau_at}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          {h.bisa_diubah && <button className="font-semibold text-primary hover:underline" onClick={() => setForm(h)}>{st === "Ditolak" ? "Revisi" : "Ubah"}</button>}
                          {h.bisa_dibatalkan && <button className="font-semibold text-destructive hover:underline" onClick={() => setBatal(h)}>Batalkan</button>}
                          {h.perlu_tinjau_pemulihan && <button className="font-semibold text-amber-700 hover:underline dark:text-amber-300" onClick={() => setTinjau(h)}>Tinjau jabatan</button>}
                          {!h.bisa_diubah && !h.bisa_dibatalkan && !h.perlu_tinjau_pemulihan && <span className="text-muted-foreground">—</span>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground">Menampilkan {rows.length} dari {hukuman.length} data</p>
        </Panel>
      </div>
      {tinjau && <DialogTinjauJabatan hukuman={tinjau} onClose={() => setTinjau(null)} onSuccess={fetchData} />}
      {batal && <DialogBatalkan hukuman={batal} onClose={() => setBatal(null)} onSuccess={fetchData} />}
      {form && <FormHukuman hukuman={form === "baru" ? undefined : form} daftarPegawai={daftarPegawai} masterJabatan={masterJabatan} onClose={() => setForm(null)} onSuccess={fetchData} />}
    </>
  )
}
