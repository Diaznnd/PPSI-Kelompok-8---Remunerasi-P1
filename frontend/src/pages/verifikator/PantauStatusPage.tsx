import { useMemo, useState } from "react"
import { Check, RotateCcw, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { FilterSelect, StatusVerifBadge, Tag, TH } from "@/components/verifikator/shared"
import type { RiwayatKejadian, StatusVerif } from "@/types/verifikator"
import { usePengajuan, useUsulan } from "@/data/store-verifikator"
import { cn } from "@/lib/utils"

type Baris = { id: string; unit: string; periode: string; status: StatusVerif; diperbarui: string; tertahan?: number; riwayat: RiwayatKejadian[]; sub: string }
const unik = (a: string[]) => [...new Set(a)]
// Pengajuan yang sudah diteruskan tampil sebagai "Diteruskan" di halaman pantau
const tampilStatus = (s: StatusVerif): StatusVerif => (s === "Diverifikasi" ? "Diteruskan" : s)

export default function PantauStatusPage() {
  const [tab, setTab] = useState<"p1" | "jbg">("p1")
  const pengajuan = usePengajuan()
  const usulan = useUsulan()
  const [periode, setPeriode] = useState("semua")
  const [unit, setUnit] = useState("semua")
  const [status, setStatus] = useState("semua")
  const [pilih, setPilih] = useState<Baris | null>(null)

  const semua: Baris[] = useMemo(
    () => tab === "p1"
      ? pengajuan.map((p) => ({ id: p.id, unit: p.unit, periode: p.periode, status: tampilStatus(p.status), diperbarui: p.diperbarui ?? "-", tertahan: p.tertahanHari, riwayat: p.riwayat ?? [], sub: p.ke > 1 ? `Pengajuan Ulang ke-${p.ke}` : "Pengajuan ke-1" }))
      : usulan.map((u) => ({ id: u.id, unit: u.unit, periode: "Oktober 2026", status: tampilStatus(u.status as StatusVerif), diperbarui: u.diperbarui ?? "-", riwayat: u.riwayat ?? [], sub: u.nama })),
    [tab, pengajuan, usulan]
  )
  const rows = semua.filter((r) => (periode === "semua" || r.periode === periode) && (unit === "semua" || r.unit === unit) && (status === "semua" || r.status === status))

  const ganti = (t: "p1" | "jbg") => { setTab(t); setPeriode("semua"); setUnit("semua"); setStatus("semua") }
  const ke = pilih ? [...new Set(pilih.riwayat.map((r) => r.ke))] : []

  return (
    <>
      <PageHeading title="Pantau Status Pengajuan" desc="Pantau perkembangan pengajuan tanpa mengubah data." />
      <div className="mb-4 flex gap-6 border-b text-sm">
        {([["p1", "Pengajuan P1"], ["jbg", "Perubahan Jabatan/Grade"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => ganti(k)} className={cn("-mb-px border-b-2 px-1 pb-2 font-medium", tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{l}</button>
        ))}
      </div>

      <Panel className="space-y-4 p-4">
        <div className="flex flex-wrap items-end gap-4">
          <FilterSelect label="Periode" value={periode} onChange={setPeriode} semua="Semua periode" opsi={unik(semua.map((r) => r.periode))} lebar="w-44" />
          <FilterSelect label="Unit" value={unit} onChange={setUnit} semua="Semua unit" opsi={unik(semua.map((r) => r.unit))} lebar="w-60" />
          <FilterSelect label="Status" value={status} onChange={setStatus} semua="Semua status" opsi={["Diajukan", "Dikembalikan", "Diteruskan", "Ditetapkan"]} lebar="w-44" />
        </div>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[48rem] text-xs">
            <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground"><tr><TH>Unit</TH><TH>Periode</TH><TH>Jenis</TH><TH>Status</TH><TH>Terakhir Diperbarui</TH><TH>Aksi</TH></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">Tidak ada data yang cocok dengan filter ini.</td></tr>}
              {rows.map((r) => (
                <tr key={r.id} className="border-t odd:bg-muted/20">
                  <td className="px-4 py-4"><p className="font-bold">{r.unit}</p>{r.tertahan && <div className="mt-1"><Tag warna="red">Tertahan {r.tertahan} hari</Tag></div>}</td>
                  <td className="px-4 py-4">{r.periode}</td>
                  <td className="px-4 py-4">{tab === "p1" ? "Pengajuan P1" : "Perubahan Jabatan"}</td>
                  <td className="px-4 py-4"><StatusVerifBadge status={r.status} /></td>
                  <td className="px-4 py-4">{r.diperbarui}</td>
                  <td className="px-4 py-4"><button onClick={() => setPilih(r)} className="font-semibold text-primary hover:underline">Lihat Riwayat</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Modal Popup Riwayat */}
      <Dialog open={!!pilih} onOpenChange={(o) => !o && setPilih(null)}>
        <DialogContent 
          className="max-h-[85vh] p-0 gap-0" 
          style={{ maxWidth: '48rem' }}
          showCloseButton={false}
        >
          {pilih && (
            <>
              {/* Close Button - Fixed di luar scroll area */}
              <button
                onClick={() => setPilih(null)}
                className="absolute top-4 right-4 z-50 rounded-md p-2 bg-background/80 backdrop-blur-sm border shadow-sm text-muted-foreground hover:bg-muted hover:text-foreground hover:border-primary/50 transition-all duration-200"
                aria-label="Tutup"
              >
                <X className="size-4" />
              </button>

              {/* Scrollable Content */}
              <div className="overflow-y-auto max-h-[85vh] px-6 py-6">
                <DialogHeader className="space-y-4 pr-10">
                  {/* Header dengan Status Badge */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-semibold tracking-wide text-primary mb-2">RIWAYAT PENGAJUAN</p>
                      <DialogTitle className="text-xl font-bold break-words">{pilih.id}</DialogTitle>
                      <DialogDescription className="mt-1.5">{pilih.sub}</DialogDescription>
                    </div>
                    
                    {/* Status Badge - Posisi kanan atas */}
                    <div className="flex-shrink-0 pt-6">
                      <StatusVerifBadge status={pilih.status} />
                    </div>
                  </div>
                  
                  {/* Info Ringkas dengan Icon */}
                  <div className="grid grid-cols-2 gap-4 pt-3 border-t">
                    <div className="flex items-start gap-2">
                      <div className="rounded-md bg-primary/10 p-2 text-primary">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                          <polyline points="9 22 9 12 15 12 15 22" />
                        </svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] text-muted-foreground font-medium">Unit Kerja</p>
                        <p className="text-sm font-semibold text-foreground mt-0.5 truncate">{pilih.unit}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <div className="rounded-md bg-primary/10 p-2 text-primary">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                          <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                          <line x1="16" x2="16" y1="2" y2="6" />
                          <line x1="8" x2="8" y1="2" y2="6" />
                          <line x1="3" x2="21" y1="10" y2="10" />
                        </svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] text-muted-foreground font-medium">Periode</p>
                        <p className="text-sm font-semibold text-foreground mt-0.5 truncate">{pilih.periode}</p>
                      </div>
                    </div>
                  </div>
                </DialogHeader>

              {/* Timeline Riwayat */}
              <div className="space-y-6 py-2">
                {ke.map((k) => (
                  <div key={k}>
                    <div className="flex items-center gap-2 mb-4">
                      <Tag warna="purple">Pengajuan ke-{k}</Tag>
                      <div className="flex-1 h-px bg-border" />
                    </div>
                    <ol className="space-y-6 border-l-2 border-border/60 pl-0 ml-4">
                      {pilih.riwayat.filter((r) => r.ke === k).map((r, i) => (
                        <li key={i} className="relative flex gap-4 pl-7">
                          {/* Icon Status dengan Shadow */}
                          <span className={cn(
                            "absolute -left-4 flex size-8 items-center justify-center rounded-full text-white shadow-md border-2 border-background",
                            r.selesai 
                              ? "bg-gradient-to-br from-emerald-500 to-emerald-600" 
                              : "bg-gradient-to-br from-amber-500 to-amber-600"
                          )}>
                            {r.selesai ? <Check className="size-4" /> : <RotateCcw className="size-4" />}
                          </span>
                          
                          {/* Konten dengan Card Style */}
                          <div className="flex-1 pb-2">
                            <div className="rounded-lg border bg-card p-4 shadow-sm hover:shadow-md transition-shadow">
                              <p className="font-semibold text-foreground text-base">{r.judul}</p>
                              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-3.5">
                                  <circle cx="12" cy="12" r="10" />
                                  <polyline points="12 6 12 12 16 14" />
                                </svg>
                                <span>{r.waktu}</span>
                              </div>
                              <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-3.5">
                                  <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                                  <circle cx="12" cy="7" r="4" />
                                </svg>
                                <span>{r.oleh}</span>
                              </div>
                              {r.catatan && (
                                <div className="mt-3 rounded-md bg-muted/60 px-3.5 py-3 border-l-3 border-primary">
                                  <div className="flex items-start gap-2">
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4 text-primary flex-shrink-0 mt-0.5">
                                      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                                      <polyline points="14 2 14 8 20 8" />
                                      <line x1="16" x2="8" y1="13" y2="13" />
                                      <line x1="16" x2="8" y1="17" y2="17" />
                                      <line x1="10" x2="8" y1="9" y2="9" />
                                    </svg>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-xs font-semibold text-muted-foreground mb-1">Catatan:</p>
                                      <p className="text-sm text-foreground leading-relaxed">{r.catatan}</p>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>

              {/* Footer dengan Gradient */}
              <div className="flex items-center justify-between gap-3 pt-5 border-t bg-gradient-to-r from-muted/30 to-muted/10 px-6 py-4 -mx-6 -mb-6 mt-4 rounded-b-xl">
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium">{ke.length}</span> pengajuan • 
                  <span className="font-medium ml-1">{pilih.riwayat.length}</span> riwayat aktivitas
                </p>
                <Button variant="default" onClick={() => setPilih(null)}>
                  Tutup
                </Button>
              </div>
              </div>
              {/* End Scrollable Content */}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
