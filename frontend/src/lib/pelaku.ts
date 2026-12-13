
export function waktuPelaku(raw?: string | null): string {
  if (!raw) return ""
  const iso = /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.replace(" ", "T") : ""
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return raw
  return d.toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

export function olehPelaku(nama?: string | null, waktu?: string | null): string {
  const bagian = [nama ? `oleh ${nama}` : "", waktuPelaku(waktu)].filter(Boolean)
  return bagian.join(" · ")
}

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
