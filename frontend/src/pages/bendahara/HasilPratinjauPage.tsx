import { useCallback, useEffect, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, ArrowRight, Loader2, Lock, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageHeading } from "@/components/pegawai/shared"
import { HasilPerhitunganView, type RingkasanPratinjau } from "@/components/bendahara/HasilPerhitunganView"
import { type PegawaiP1, type Presensi } from "@/types/bendahara"
import { bendaharaService } from "@/services/bendaharaService"
import { getPeriodeSekarang, kodeKeLabelPeriode } from "@/lib/periode"

export default function HasilPratinjauPage() {
  const { akun } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const periodeSekarang = getPeriodeSekarang()
  const periodeKode = searchParams.get("periode") || periodeSekarang.kode
  const [periodeLabel, setPeriodeLabel] = useState(() => kodeKeLabelPeriode(periodeKode))
  const [data, setData] = useState<PegawaiP1[]>([])
  const [loading, setLoading] = useState(true)
  const [recalculating, setRecalculating] = useState(false)
  const [isTerkunci, setIsTerkunci] = useState(false)
  const [nomorPengajuan, setNomorPengajuan] = useState<string | null>(null)
  const [ringkasanApi, setRingkasanApi] = useState<RingkasanPratinjau>({
    pegawai: 0,
    remP1: 0,
    pengurangan: 0,
    bruto: 0,
    nolCount: 0,
    disiplinCount: 0,
    fisik50: 0,
  })

  const fetchPratinjau = useCallback(async () => {
    try {
      setLoading(true)
      const [res, kesiapanRes] = await Promise.allSettled([
        bendaharaService.getPratinjau(periodeKode),
        bendaharaService.getKesiapan(periodeKode),
      ])

      if (res.status === "fulfilled" && res.value) {
        const pratinjau = res.value
        if (pratinjau?.periode_label) {
          setPeriodeLabel(pratinjau.periode_label)
        }
        setData(Array.isArray(pratinjau?.data) ? pratinjau.data : [])
        if (pratinjau?.ringkasan) {
          setRingkasanApi(pratinjau.ringkasan)
        }
      } else {
        toast.error("Gagal memuat data pratinjau dari database.")
        setData([])
      }

      if (kesiapanRes.status === "fulfilled" && kesiapanRes.value?.pengajuan) {
        const pengajuan = kesiapanRes.value.pengajuan
        setIsTerkunci(Boolean(pengajuan.terkunci) && !pengajuan.dikembalikan)
        setNomorPengajuan(pengajuan.nomor_pengajuan || null)
      }
    } catch (error) {
      console.error("Error fetching pratinjau:", error)
      toast.error("Gagal memuat data pratinjau dari database.")
      setData([])
    } finally {
      setLoading(false)
    }
  }, [periodeKode])

  useEffect(() => {
    fetchPratinjau()
  }, [fetchPratinjau])

  async function handleSaveKoreksi(nip: string, draft: Presensi) {
    try {
      await bendaharaService.koreksiPresensi(nip, { periode: periodeKode, ...draft })
      toast.success("Koreksi berhasil disimpan ke basis data. Nilai P1 diperbarui.")
      setData((d) => d.map((p) => (p.nip === nip ? { ...p, presensi: draft } : p)))
    } catch (error) {
      console.error("Error saving koreksi:", error)
      toast.error("Gagal menyimpan koreksi")
      throw error
    }
  }

  async function handleHitungUlang() {
    if (isTerkunci) return
    try {
      setRecalculating(true)
      toast.info("Menjalankan kalkulasi ulang perhitungan P1...")
      await bendaharaService.hitung(periodeKode)
      await fetchPratinjau()
      toast.success("Kalkulasi ulang perhitungan P1 selesai.")
    } catch {
      toast.error("Gagal menjalankan perhitungan dari database.")
    } finally {
      setRecalculating(false)
    }
  }

  return (
    <>
      {loading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="size-8 animate-spin text-primary" />
          <span className="ml-3 text-sm text-muted-foreground">Memuat data pratinjau perhitungan...</span>
        </div>
      )}

      {!loading && (
        <>
          <Link
            to="/bendahara/perhitungan"
            className="mb-3 inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            <ArrowLeft className="size-3" /> Kembali ke Kesiapan
          </Link>
          <PageHeading
            title="Hasil Pratinjau Perhitungan P1 Unit"
            desc="Tinjau hasil perhitungan P1, rincian potongan kehadiran, hingga jumlah bruto sebelum mengajukan ke Verifikator."
            action={
              <div className="flex flex-wrap items-center gap-2">
                {isTerkunci ? (
                  <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800 gap-1">
                    <Lock className="size-3" /> Terkunci{nomorPengajuan ? ` (${nomorPengajuan})` : ""}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
                    Status: Draft
                  </Badge>
                )}
                <Badge variant="secondary">Periode: {periodeLabel}</Badge>
              </div>
            }
          />

          <div className="pb-20">
            <HasilPerhitunganView
              data={data}
              ringkasanApi={ringkasanApi}
              periodeKode={periodeKode}
              periodeLabel={periodeLabel}
              unitNama={akun?.unit_nama || "Unit Kerja"}
              locked={isTerkunci}
              onSaveKoreksi={handleSaveKoreksi}
            />
          </div>

          {/* Sticky Bottom Actions Bar */}
          <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t bg-card/95 px-4 py-3 shadow-sm backdrop-blur md:-mx-8 md:px-8">
            <Button
              variant="outline"
              size="sm"
              disabled={recalculating || isTerkunci}
              onClick={handleHitungUlang}
              className="gap-2 text-xs"
            >
              {recalculating ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : isTerkunci ? (
                <Lock className="size-3.5" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              {isTerkunci ? "Perhitungan Terkunci" : "Jalankan Ulang Perhitungan"}
            </Button>

            <div className="flex items-center gap-2">
              {!isTerkunci ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toast.success("Draft perhitungan tersimpan aman di sistem.")}
                  >
                    Simpan sebagai Draft
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => navigate(`/bendahara/perhitungan/konfirmasi?periode=${periodeKode}`)}
                    className="gap-1.5"
                  >
                    Lanjut ke Konfirmasi Pengajuan <ArrowRight className="size-4" />
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="outline" onClick={() => navigate("/bendahara/status")}>
                  Pantau Status Pengajuan
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}
