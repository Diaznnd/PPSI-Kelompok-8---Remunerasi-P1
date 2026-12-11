/**
 * Keterangan "siapa & kapan" untuk status persetujuan, dipakai kartu statistik dan badge status
 * agar setiap status menyebut peran pelakunya dan, bila tersedia, nama orang serta waktunya.
 */

/** Waktu ringkas Indonesia, mis. "10 Des 2026, 14.05". Teks yang sudah terformat dikembalikan apa adanya. */
export function waktuPelaku(raw?: string | null): string {
  if (!raw) return ""
  const iso = /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.replace(" ", "T") : ""
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return raw
  return d.toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

/** "oleh Nama · 10 Des 2026, 14.05" (bagian yang kosong dilewati). */
export function olehPelaku(nama?: string | null, waktu?: string | null): string {
  const bagian = [nama ? `oleh ${nama}` : "", waktuPelaku(waktu)].filter(Boolean)
  return bagian.join(" · ")
}

/**
 * Keterangan pelaku terakhir untuk kartu statistik, mis. "Terakhir oleh Nama · 10 Des 2026, 14.05".
 * Item diurutkan menurut waktu terbaru; mengembalikan string kosong bila tidak ada.
 */
export function terakhirOleh<T>(
  items: T[],
  pilih: (item: T) => { nama?: string | null; waktu?: string | null } | null | undefined,
): string {
  let terbaru: { nama?: string | null; waktu?: string | null } | null = null
  for (const item of items) {
    const p = pilih(item)
    if (!p || (!p.nama && !p.waktu)) continue
    if (!terbaru || String(p.waktu ?? "") > String(terbaru.waktu ?? "")) terbaru = p
  }
  return terbaru ? `Terakhir ${olehPelaku(terbaru.nama, terbaru.waktu)}` : ""
}
