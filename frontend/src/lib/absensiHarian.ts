
export const STATUS_HARIAN: { kode: string; label: string }[] = [
  { kode: "H", label: "Hadir" },
  { kode: "DL", label: "Dinas Luar / Tugas Dinas" },
  { kode: "TL", label: "Terlambat" },
  { kode: "C", label: "Cuti" },
  { kode: "I", label: "Izin" },
  { kode: "S", label: "Sakit" },
  { kode: "A", label: "Alpa (Tanpa Keterangan)" },
  { kode: "OFF", label: "Libur" },
]

export const WAJIB_LAMPIRAN = ["H", "TL", "DL", "S", "C", "I"]

export const WAJIB_JAM_TENDIK = ["H", "TL"]

export function buktiPengaduan(kode: string, isDosen: boolean): string {
  switch (kode) {
    case "H":
    case "TL":
      return isDosen
        ? "foto kegiatan/mengajar pada tanggal tersebut, daftar hadir kuliah, atau bukti kehadiran lain"
        : "tangkapan layar/log mesin presensi, daftar hadir, atau surat keterangan atasan langsung yang menunjukkan jam masuk & pulang"
    case "DL":
      return "surat tugas / SPPD dinas luar"
    case "S":
      return "surat keterangan sakit"
    case "C":
      return "surat/keputusan cuti"
    case "I":
      return "surat izin yang disetujui atasan"
    default:
      return "bukti pendukung"
  }
}

export const labelStatusHarian = (kode: string) =>
  STATUS_HARIAN.find((s) => s.kode === (kode === "TD" ? "A" : kode))?.label ?? (kode ? kode : "Tidak tercatat")

export const tampilSel = (raw?: string | null): string => String(raw ?? "").replace(/\bTD\b/g, "A")

const BULAN = ["jan", "feb", "mar", "apr", "mei", "jun", "jul", "agu", "sep", "okt", "nov", "des"]

export function parseStatusSel(raw?: string | null): string {
  const v = String(raw ?? "").trim()
  if (!v || v === "-") return ""
  if (/^OFF\b/i.test(v)) return "OFF"
  const kurung = v.match(/^([HACIS])\(/i)
  if (kurung) return kurung[1].toUpperCase()
  if (/^\d{1,2}:\d{2}$/.test(v)) return "H"
  const upper = v.replace(/\s+/g, " ").toUpperCase()
  if (upper.startsWith("WFH H") || upper.startsWith("WFO H")) return "H"
  if (upper === "TD") return "A"
  if (["H", "A", "C", "I", "S", "OFF", "DL", "TL", "LIBUR"].includes(upper)) return upper === "LIBUR" ? "OFF" : upper
  const awal = upper.match(/^(H|TL|TD|DL|A|C|I|S)\s+(IN|OUT)\b/)
  if (!awal) return ""
  return awal[1] === "TD" ? "A" : awal[1]
}

export function jamSel(raw?: string | null): { masuk: string; pulang: string } {
  const v = String(raw ?? "")
  const masuk = v.match(/IN\s+(\d{1,2}:\d{2})/i)?.[1] ?? (v.trim().match(/^(\d{1,2}:\d{2})$/)?.[1] ?? "")
  const pulang = v.match(/OUT\s+(\d{1,2}:\d{2})/i)?.[1] ?? ""
  return { masuk: masuk.padStart(5, "0"), pulang: pulang ? pulang.padStart(5, "0") : "" }
}

export function selPadaTanggal(cells: Record<string, string> | null | undefined, tanggal: string): string {
  if (!cells) return ""
  const hari = tanggal.slice(8, 10)
  const kunci = Object.keys(cells).find((k) => k.startsWith(`${hari} `))
  return kunci ? cells[kunci] : ""
}

export function tanggalDariKunci(kunci: string, bulanAbsensi: string): string {
  return `${bulanAbsensi}-${kunci.slice(0, 2)}`
}

export function hariKerjaBulan(bulanAbsensi: string): { tanggal: string; label: string }[] {
  const [th, bl] = bulanAbsensi.split("-").map(Number)
  if (!th || !bl) return []
  const hasil: { tanggal: string; label: string }[] = []
  const jumlah = new Date(th, bl, 0).getDate()
  for (let d = 1; d <= jumlah; d++) {
    const dt = new Date(th, bl - 1, d)
    if (dt.getDay() === 0 || dt.getDay() === 6) continue
    hasil.push({
      tanggal: `${bulanAbsensi}-${String(d).padStart(2, "0")}`,
      label: dt.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    })
  }
  return hasil
}

export function bulanDariKunci(kunci: string, periodeKode: string): string {
  const idx = BULAN.indexOf(kunci.slice(3, 6).toLowerCase())
  const [th, bl] = periodeKode.split("-").map(Number)
  if (idx < 0 || !th) return ""
  const tahun = idx + 1 > (bl || 12) ? th - 1 : th
  return `${tahun}-${String(idx + 1).padStart(2, "0")}`
}

export function jamTercatat(raw?: string | null): { masuk: string; pulang: string } {
  const { masuk, pulang } = jamSel(raw)
  const bersih = (j: string) => (/^\d{2}:\d{2}$/.test(j) ? j : "")
  return { masuk: bersih(masuk), pulang: bersih(pulang) }
}

export function labelTanggalPanjang(tanggal: string): string {
  const [th, bl, tg] = tanggal.split("-").map(Number)
  if (!th || !bl || !tg) return tanggal
  return new Date(th, bl - 1, tg).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
}

export function labelBulanAbsensi(bulanAbsensi: string): string {
  const [th, bl] = bulanAbsensi.split("-").map(Number)
  if (!th || !bl) return bulanAbsensi
  return new Date(th, bl - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" })
}

export const KOLOM_REKAP_HARIAN = ["H", "DL", "TL", "C", "I", "S", "A", "Libur"] as const
export type KolomRekapHarian = (typeof KOLOM_REKAP_HARIAN)[number]
export type RekapHarian = Record<KolomRekapHarian, number>

const menit = (jam: string) => {
  const [h, m] = jam.split(":").map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null
}

function terlambatTendik(raw: string): boolean {
  const { masuk, pulang } = jamTercatat(raw)
  const mIn = masuk ? menit(masuk) : null
  if (mIn === null) return false
  const telat = mIn - (7 * 60 + 30)
  if (telat <= 0) return false
  const mOut = pulang ? menit(pulang) : null
  return !(telat <= 60 && mOut !== null && mOut >= 16 * 60 + telat)
}

export function hitungRekapHarian(
  cells: Record<string, string> | null | undefined,
  bulanAbsensi: string,
  isTendik: boolean,
): RekapHarian {
  const rekap: RekapHarian = { H: 0, DL: 0, TL: 0, C: 0, I: 0, S: 0, A: 0, Libur: 0 }
  const [th, bl] = bulanAbsensi.split("-").map(Number)
  for (const [kunci, raw] of Object.entries(cells ?? {})) {
    const tgl = Number(kunci.slice(0, 2))
    const kode = parseStatusSel(raw)
    const akhirPekan = th && bl && tgl ? [0, 6].includes(new Date(th, bl - 1, tgl).getDay()) : false
    if (kode === "OFF" || (akhirPekan && !["H", "TL", "DL"].includes(kode))) {
      rekap.Libur++
      continue
    }
    if (akhirPekan) continue
    switch (kode) {
      case "H":
        if (isTendik && terlambatTendik(raw)) rekap.TL++
        else rekap.H++
        break
      case "TL":
      case "DL":
      case "C":
      case "I":
      case "S":
      case "A":
        rekap[kode]++
        break
      case "TD":
        rekap.A++
        break
    }
  }
  return rekap
}

export function simbolSel(raw: string | null | undefined, isTendik: boolean): string {
  const kode = parseStatusSel(raw)
  if (kode === "OFF") return "Libur"
  if (kode === "TD") return "A"
  if (kode === "H" && isTendik && terlambatTendik(String(raw ?? ""))) return "TL"
  return kode || "-"
}
