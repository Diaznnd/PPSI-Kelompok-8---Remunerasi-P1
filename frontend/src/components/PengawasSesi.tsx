import { useCallback, useEffect, useRef, useState } from "react"
import { Clock } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const KUNCI_AKTIVITAS = "aktivitas_terakhir"
const PERINGATAN_MS = 2 * 60 * 1000
/** Selang minimum ping ke server selama pengguna aktif, agar sesi server ikut diperpanjang. */
const JEDA_PING_MS = 5 * 60 * 1000
const PERIKSA_MS = 5 * 1000
const EVENT_AKTIVITAS = ["mousedown", "keydown", "scroll", "touchstart", "mousemove"] as const

function bacaAktivitas(): number {
  return Number(sessionStorage.getItem(KUNCI_AKTIVITAS)) || Date.now()
}

/**
 * Mengakhiri sesi setelah `batasMenit` tanpa aktivitas pengguna (sejalan dengan batas di server).
 * Menampilkan peringatan 2 menit sebelum berakhir, dan menjaga sesi server tetap hidup selama pengguna aktif.
 */
export function PengawasSesi({ batasMenit, onBerakhir }: { batasMenit: number; onBerakhir: () => void }) {
  const batasMs = batasMenit * 60 * 1000
  const [sisaMs, setSisaMs] = useState<number | null>(null)
  const pingTerakhir = useRef(0)
  const sudahBerakhir = useRef(false)

  const catatAktivitas = useCallback(() => {
    sessionStorage.setItem(KUNCI_AKTIVITAS, String(Date.now()))
  }, [])

  const perpanjang = useCallback(() => {
    catatAktivitas()
    pingTerakhir.current = Date.now()
    setSisaMs(null)
    api.get("/me", { headers: { "X-Silent-Load": "1" } }).catch(() => {})
  }, [catatAktivitas])

  useEffect(() => {
    if (batasMenit <= 0) return
    catatAktivitas()
    pingTerakhir.current = Date.now()

    let terakhirDicatat = 0
    const onAktivitas = () => {
      // Saat peringatan tampil, sesi hanya diperpanjang lewat tombol agar pengguna sadar.
      if (Date.now() - terakhirDicatat < 1000) return
      terakhirDicatat = Date.now()
      if (Date.now() - bacaAktivitas() < batasMs - PERINGATAN_MS) catatAktivitas()
    }
    EVENT_AKTIVITAS.forEach((e) => window.addEventListener(e, onAktivitas, { passive: true }))

    const timer = window.setInterval(() => {
      if (sudahBerakhir.current) return
      const aktivitas = bacaAktivitas()
      const diam = Date.now() - aktivitas

      if (diam >= batasMs) {
        sudahBerakhir.current = true
        onBerakhir()
        return
      }

      setSisaMs(diam >= batasMs - PERINGATAN_MS ? batasMs - diam : null)

      // Pengguna aktif sejak ping terakhir → beri tahu server supaya token tidak kedaluwarsa.
      if (aktivitas > pingTerakhir.current && Date.now() - pingTerakhir.current >= JEDA_PING_MS) {
        pingTerakhir.current = Date.now()
        api.get("/me", { headers: { "X-Silent-Load": "1" } }).catch(() => {})
      }
    }, PERIKSA_MS)

    return () => {
      EVENT_AKTIVITAS.forEach((e) => window.removeEventListener(e, onAktivitas))
      window.clearInterval(timer)
    }
  }, [batasMenit, batasMs, catatAktivitas, onBerakhir])

  const detik = sisaMs === null ? 0 : Math.max(0, Math.ceil(sisaMs / 1000))

  return (
    <Dialog open={sisaMs !== null} onOpenChange={(o) => !o && perpanjang()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="size-5 text-amber-600" /> Sesi akan berakhir
          </DialogTitle>
          <DialogDescription>
            Tidak ada aktivitas selama hampir {batasMenit} menit. Demi keamanan, Anda akan keluar otomatis dalam{" "}
            <strong className="tabular-nums text-foreground">
              {Math.floor(detik / 60)}:{String(detik % 60).padStart(2, "0")}
            </strong>
            .
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onBerakhir}>
            Keluar sekarang
          </Button>
          <Button size="sm" onClick={perpanjang}>
            Tetap masuk
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
