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
  ikon?: keyof typeof IKON
  keterangan?: string
}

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
    <div role="radiogroup" aria-label={label} className={cn("inline-flex w-fit flex-wrap gap-0.5 rounded-lg border bg-muted/40 p-0.5", className)}>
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
              "inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              aktif
                ? "bg-background text-primary shadow-xs ring-1 ring-border/70 font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {Ikon && <Ikon className="size-3.5 shrink-0" aria-hidden />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
