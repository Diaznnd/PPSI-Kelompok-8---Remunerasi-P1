import type { StatusAduan, StatusUsulan } from "@/types/kepegawaian"

export const warnaUsulan: Record<StatusUsulan, string> = {
  Diajukan: "border-sky-200 dark:border-sky-800/60 bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200",
  "Menunggu PJ Unit": "border-amber-200 dark:border-amber-800/60 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200",
  "Disetujui PJ Unit": "border-purple-200 dark:border-purple-800/60 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200",
  "Ditolak PJ Unit": "border-red-200 dark:border-red-800/60 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200",
  Dikembalikan: "border-red-200 dark:border-red-800/60 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200",
  "Disetujui Verifikator": "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200",
  Ditetapkan: "border-primary/30 bg-primary/10 text-primary",
}

export const warnaAduan: Record<StatusAduan, string> = {
  Diajukan: "border-sky-200 dark:border-sky-800/60 bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200",
  Menunggu: "border-sky-200 dark:border-sky-800/60 bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200",
  Ditanggapi: "border-amber-200 dark:border-amber-800/60 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200",
  Diteruskan: "border-purple-200 dark:border-purple-800/60 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200",
  Selesai: "border-emerald-200/70 bg-emerald-50/70 text-emerald-700/80 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300/70",
}
