import { cn } from "@/lib/utils"

const WARNA_AKSI = {
  primary: "border-primary/25 bg-primary/10 text-primary hover:border-primary/50 hover:bg-primary/20 dark:bg-primary/15 dark:hover:bg-primary/25",
  danger: "border-destructive/25 bg-destructive/10 text-destructive hover:border-destructive/50 hover:bg-destructive/20",
  warning:
    "border-amber-300 bg-amber-50 text-amber-800 hover:border-amber-400 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50",
  success:
    "border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50",
  netral: "border-border bg-muted/60 text-foreground hover:bg-muted",
} as const

export type WarnaAksi = keyof typeof WARNA_AKSI

/**
 * Kelas tombol aksi "lunak" untuk aksi yang sebelumnya hanya berupa teks (Lihat, Kembali, Ubah, dst.):
 * berlatar, berbingkai, dan berubah warna saat disorot agar jelas dapat diklik.
 */
export function aksiLunak(warna: WarnaAksi = "primary", className?: string) {
  return cn(
    "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:shrink-0",
    WARNA_AKSI[warna],
    className
  )
}
