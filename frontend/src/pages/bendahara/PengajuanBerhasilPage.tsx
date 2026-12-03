import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeading, Panel } from "@/components/pegawai/shared"
import { bendaharaService } from "@/services/bendaharaService"

export default function PengajuanBerhasilPage() {
  const [info, setInfo] = useState<{ nomor?: string; periode?: string }>({})

  useEffect(() => {
    bendaharaService
      .getStatus()
      .then((res) => {
        const latest = Array.isArray(res?.data) ? res.data[0] : null
        if (latest) {
          setInfo({
            nomor: latest.nomor_pengajuan,
            periode: latest.periode,
          })
        }
      })
      .catch(() => {})
  }, [])

  return (
    <>
      <PageHeading title="Pengajuan Berhasil" desc="Perhitungan telah dikirim kepada Verifikator." />
      <Panel className="mx-auto max-w-lg py-10 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <CheckCircle2 className="size-6" />
        </div>
        <h2 className="mt-4 font-semibold">Pengajuan berhasil dikirim</h2>
        {info.nomor && (
          <p className="mt-1 text-[11px] font-mono text-muted-foreground">
            {info.nomor} {info.periode ? `• ${info.periode}` : ""}
          </p>
        )}
        <p className="mt-1 text-[11px] text-muted-foreground">Data dikunci selama proses verifikasi berlangsung.</p>
        <Button asChild className="mt-5">
          <Link to="/bendahara/status">Pantau Status Pengajuan</Link>
        </Button>
      </Panel>
    </>
  )
}
