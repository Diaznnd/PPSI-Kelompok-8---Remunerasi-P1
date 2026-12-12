import { useRef, type KeyboardEvent } from "react"
import { BellDot, CalendarDays, ClipboardList, Inbox, Table2, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const IKON: Record<string, LucideIcon> = {
  ringkasan: ClipboardList,
  harian: Table2,
  kalender: CalendarDays,
  semua: Inbox,
  belum: BellDot,
}

export type OpsiTampilan<T extends string> = {
  nilai: T
  label: string
  /** Kunci ikon: ringkasan, harian, kalender, semua, belum. */
  ikon?: keyof typeof IKON
  /** Penjelasan singkat, tampil sebagai tooltip. */
  keterangan?: string
}

/**
 * Pengalih tampilan (segmented control) untuk rekap absensi dan daftar.
 * Setiap pilihan tampil sebagai tombol berbingkai dengan ikon; pilihan aktif berwarna penuh,
 * sehingga jelas mana yang sedang dipilih dan mana yang bisa diklik.
 * Mendukung keyboard: panah kiri/kanan (atau atas/bawah), Home, End.
 */
export function PilihanTampilan<T extends string>({
  opsi,
  nilai,
  onChange,
  label = "Pilih tampilan",
  className,
}: {
  opsi: OpsiTampilan<NoInfer<T>>[]
  nilai: T
  onChange: (nilai: NoInfer<T>) => void
  label?: string
  className?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const pindah = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const akhir = opsi.length - 1
    const tujuan =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? idx === akhir ? 0 : idx + 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? idx === 0 ? akhir : idx - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? akhir
              : null
    if (tujuan === null) return
    e.preventDefault()
    onChange(opsi[tujuan].nilai)
    refs.current[tujuan]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex flex-wrap gap-1 rounded-xl border bg-muted/50 p-1", className)}>
      {opsi.map((o, idx) => {
        const aktif = o.nilai === nilai
        const Ikon = o.ikon ? IKON[o.ikon] : null
        return (
          <button
            key={o.nilai}
            ref={(el) => {
              refs.current[idx] = el
            }}
            type="button"
            role="radio"
            aria-checked={aktif}
            tabIndex={aktif ? 0 : -1}
            title={o.keterangan}
            onClick={() => onChange(o.nilai)}
            onKeyDown={(e) => pindah(e, idx)}
            className={cn(
              "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 sm:text-[13px]",
              aktif
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "border-border bg-card text-foreground/80 hover:border-primary/40 hover:bg-primary/10 hover:text-primary active:scale-[0.98]"
            )}
          >
            {Ikon && <Ikon className="size-4 shrink-0" aria-hidden />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
