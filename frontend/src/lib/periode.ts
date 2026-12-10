const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const

/**
 * Periode P1 = bulan absensi yang diolah. Perhitungan baru bisa dilakukan setelah absensi
 * satu bulan lengkap, jadi periode yang sedang diolah adalah bulan lalu; pencairannya bulan ini.
 */
export function getPeriodeSekarang(): { kode: string; label: string } {
  const sekarang = new Date()
  const d = new Date(sekarang.getFullYear(), sekarang.getMonth() - 1, 1)
  const bulanIdx = d.getMonth()
  return {
    kode: `${d.getFullYear()}-${String(bulanIdx + 1).padStart(2, "0")}`,
    label: `${NAMA_BULAN[bulanIdx]} ${d.getFullYear()}`,
  }
}

/** Label bulan pencairan P1 untuk sebuah periode (bulan absensi + 1), mis. "2026-11" → "Desember 2026". */
export function labelPencairan(periode: string): string {
  const [th, bl] = labelKeKodePeriode(periode).split("-").map(Number)
  if (!th || !bl) return ""
  const d = new Date(th, bl, 1)
  return `${NAMA_BULAN[d.getMonth()]} ${d.getFullYear()}`
}

export function buatDaftarPeriode(jumlahBulan = 6): string[] {
  const sekarang = new Date()
  const hasil: string[] = []
  for (let i = 1; i <= jumlahBulan; i++) {
    const d = new Date(sekarang.getFullYear(), sekarang.getMonth() - i, 1)
    hasil.push(`${NAMA_BULAN[d.getMonth()]} ${d.getFullYear()}`)
  }
  return hasil
}

export function labelKeKodePeriode(input: string): string {
  const trimmed = input.trim()
  if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed

  const lower = trimmed.toLowerCase()
  const idx = NAMA_BULAN.findIndex((b) => lower.includes(b.toLowerCase()))
  const tahunMatch = trimmed.match(/(\d{4})/)
  const sekarang = new Date()
  const tahun = tahunMatch ? tahunMatch[1] : String(sekarang.getFullYear())

  if (idx >= 0) {
    return `${tahun}-${String(idx + 1).padStart(2, "0")}`
  }

  return getPeriodeSekarang().kode
}

export function kodeKeLabelPeriode(kode: string): string {
  const m = kode.trim().match(/^(\d{4})-(\d{2})$/)
  if (!m) return kode || getPeriodeSekarang().label
  const bulanIdx = Number(m[2]) - 1
  const namaBulan = NAMA_BULAN[bulanIdx] ?? NAMA_BULAN[new Date().getMonth()]
  return `${namaBulan} ${m[1]}`
}
