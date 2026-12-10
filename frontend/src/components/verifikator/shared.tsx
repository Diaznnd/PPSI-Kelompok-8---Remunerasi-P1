import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { StatusVerif } from "@/types/verifikator"

const WARNA_STATUS: Record<StatusVerif, string> = {
  Diajukan: "border-sky-200 dark:border-sky-800/60 bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200",
  Dikembalikan: "border-orange-200 dark:border-orange-800/60 bg-orange-100 dark:bg-orange-900/40 text-orange-800 dark:text-orange-200",
  Diverifikasi: "border-purple-200 dark:border-purple-800/60 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200",
  "Amprah Bruto Terbit": "border-teal-200 dark:border-teal-800/60 bg-teal-100 dark:bg-teal-900/40 text-teal-800 dark:text-teal-200",
  Diteruskan: "border-purple-200 dark:border-purple-800/60 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200",
  Disetujui: "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200",
  Ditetapkan: "border-emerald-200 dark:border-emerald-800/60 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200",
}

export const StatusVerifBadge = ({ status }: { status: StatusVerif | (string & {}) }) => (
  <Badge
    variant="outline"
    className={cn("font-medium", WARNA_STATUS[status as StatusVerif] ?? "border-slate-200 dark:border-border bg-slate-100 dark:bg-muted text-slate-700 dark:text-slate-200")}
  >
    {status}
  </Badge>
)

export const Tag = ({ children, warna = "orange" }: { children: ReactNode; warna?: "orange" | "red" | "sky" | "purple" }) => (
  <Badge
    variant="outline"
    className={cn(
      "text-[10px]",
      warna === "orange" && "border-orange-200 dark:border-orange-800/60 bg-orange-100 dark:bg-orange-900/40 text-orange-800 dark:text-orange-200",
      warna === "red" && "border-red-200 dark:border-red-800/60 bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300",
      warna === "sky" && "border-sky-200 dark:border-sky-800/60 bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200",
      warna === "purple" && "border-purple-200 dark:border-purple-800/60 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200"
    )}
  >
    {children}
  </Badge>
)

// Filter dropdown berlabel (dipakai di semua halaman daftar)
export function FilterSelect({ label, value, onChange, semua, opsi, lebar = "w-48" }: {
  label: string; value: string; onChange: (v: string) => void; semua: string; opsi: string[]; lebar?: string
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className={lebar}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="semua">{semua}</SelectItem>
          {opsi.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

export const TH = ({ children }: { children: ReactNode }) => <th className="px-4 py-3 font-medium">{children}</th>

export const TextArea = ({ className, ...p }: React.ComponentProps<"textarea">) => (
  <textarea
    className={cn("min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50", className)}
    {...p}
  />
)

// Bilah aksi menempel di bawah layar (halaman pemeriksaan & detail)
export const BilahAksi = ({ children }: { children: ReactNode }) => (
  <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex flex-wrap items-center justify-between gap-3 border-t bg-card/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">{children}</div>
)
