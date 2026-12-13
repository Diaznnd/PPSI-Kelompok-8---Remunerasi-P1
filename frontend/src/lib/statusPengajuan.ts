export type StatusPengajuanResmi = "draft" | "diajukan" | "diverifikasi" | "amprah_tersedia" | "dikembalikan"

export const OPSI_STATUS_PENGAJUAN: { value: StatusPengajuanResmi; label: string }[] = [
  { value: "diajukan", label: "Diajukan" },
  { value: "diverifikasi", label: "Diverifikasi" },
  { value: "amprah_tersedia", label: "Amprah Tersedia" },
  { value: "dikembalikan", label: "Dikembalikan" },
]

const ALIAS: Record<string, StatusPengajuanResmi> = {
  terverifikasi: "diverifikasi",
  netto_ditetapkan: "amprah_tersedia",
  disahkan: "amprah_tersedia",
  disetujui: "amprah_tersedia",
  selesai: "amprah_tersedia",
}

export function normalisasiStatusPengajuan(status?: string | null): string {
  const st = String(status ?? "").toLowerCase()
  return ALIAS[st] ?? st
}

export function cocokFilterStatus(status: string | null | undefined, filter: string): boolean {
  return filter === "semua" || normalisasiStatusPengajuan(status) === filter
}
