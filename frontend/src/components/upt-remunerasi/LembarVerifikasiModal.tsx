import { useRef } from "react"
import { Printer } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { ApprovalStamp } from "@/components/shared/ApprovalStamp"

export interface LembarVerifikasiData {
  kop?: {
    kementerian?: string
    universitas?: string
    upt?: string
    alamat?: string
    kontak?: string
    web_email?: string
  }
  pejabat?: {
    nama?: string
    nip?: string
    jabatan?: string
  }
  pengajuan: {
    nomor_pengajuan?: string
    unit: string
    periode: string
    jumlah_penerima: number
    jumlah_kotor: number
    kelompok?: string
  }
  titimangsa?: {
    tempat?: string
    tanggal?: string
  }
  approval?: {
    status?: string
    sudah_disetujui?: boolean
    sudah_diverifikasi?: boolean
    label?: string
    verifikator_nama?: string | null
    verifikator_nip?: string | null
    verifikator_at?: string | null
    pengesah_nama?: string | null
    pengesah_nip?: string | null
    pengesah_at?: string | null
  }
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: LembarVerifikasiData
}

export function LembarVerifikasiModal({ open, onOpenChange, data }: Props) {
  const printRef = useRef<HTMLDivElement>(null)

  const handlePrint = () => {
    window.print()
  }

  const rupiah = (val: number) =>
    new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(val)

  const namaPejabat = data.pejabat?.nama || "Ketua UPT Remunerasi"
  const nipPejabat = data.pejabat?.nip || "-"
  const jabatanPejabat = data.pejabat?.jabatan || "Ketua UPT Remunerasi"
  const kelompok = data.pengajuan.kelompok || "Semua Pegawai"
  const tempat = data.titimangsa?.tempat || "Padang"
  const tanggal = data.titimangsa?.tanggal || new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[92vw] max-w-[95vw] w-[95vw] overflow-y-auto max-h-[95vh] p-0 print:p-0 print:max-w-none">
        <DialogHeader className="p-4 pr-12 pb-4 sm:p-5 sm:pr-12 border-b flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between print:hidden bg-slate-50 dark:bg-muted/40">
          <DialogTitle className="text-lg font-semibold">Lembar Verifikasi Resmi UPT</DialogTitle>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5">
              <Printer className="size-4" /> Cetak / PDF
            </Button>
          </div>
        </DialogHeader>

        <div className="overflow-x-auto print:overflow-visible">
        <div ref={printRef} className="tema-kertas min-w-[46rem] p-8 sm:p-12 lg:p-16 bg-white dark:bg-card text-black font-serif print:min-w-0 print:p-10 leading-relaxed max-w-[1200px] mx-auto">
          <div className="flex items-start gap-6 border-b-[3px] border-black pb-4 mb-2">
            <img
              src="/LOGO UNAND.svg"
              alt="Logo Universitas Andalas"
              className="w-20 h-20 sm:w-24 sm:h-24 object-contain shrink-0"
            />
            <div className="text-center flex-1">
              <h2 className="text-sm font-bold tracking-wide uppercase">
                {data.kop?.kementerian || "KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI"}
              </h2>
              <h1 className="text-lg font-extrabold tracking-wide uppercase mt-0.5">
                {data.kop?.universitas || "UNIVERSITAS ANDALAS"}
              </h1>
              <h3 className="text-base font-bold tracking-wide uppercase">
                {data.kop?.upt || "UPT REMUNERASI"}
              </h3>
              <p className="text-xs font-sans mt-1.5">
                Alamat : Gedung Rektorat, Limau Manis Padang Kode Pos 25163
              </p>
              <p className="text-xs font-sans">
                Telepon : 0751-71181,71175,71086,71087,71699 Faksimile : 0751-71085
              </p>
              <p className="text-xs font-sans">
                Website: www.unand.ac.id &nbsp; e-mail : sekretariatrektor@unand.ac.id
              </p>
            </div>
          </div>
          <div className="h-[2px] bg-black mt-1 mb-8" />

          <div className="text-center mb-8">
            <h2 className="text-xl font-bold tracking-wider uppercase underline underline-offset-4 decoration-2">
              LEMBAR VERIFIKASI
            </h2>
            {data.pengajuan.nomor_pengajuan && (
              <p className="text-sm font-sans text-gray-600 dark:text-slate-300 mt-2">
                Nomor: {data.pengajuan.nomor_pengajuan}
              </p>
            )}
          </div>

          <div className="mb-8 space-y-2 text-base">
            <div className="grid grid-cols-[140px_30px_1fr] gap-2">
              <span className="font-medium">Nama</span>
              <span>:</span>
              <span className="font-semibold">{namaPejabat}</span>
            </div>
            <div className="grid grid-cols-[140px_30px_1fr] gap-2">
              <span className="font-medium">NIP</span>
              <span>:</span>
              <span className="font-mono">{nipPejabat}</span>
            </div>
            <div className="grid grid-cols-[140px_30px_1fr] gap-2">
              <span className="font-medium">Jabatan</span>
              <span>:</span>
              <span>{jabatanPejabat}</span>
            </div>
          </div>

          <p className="text-base text-justify mb-6 leading-loose">
            Telah memverifikasi kebenaran Amprah P1 Remunerasi <strong>{kelompok}</strong> Periode <strong>{data.pengajuan.periode}</strong>, Unit Kerja{" "}
            <span className="font-bold">{data.pengajuan.unit}</span> Universitas Andalas, dengan rincian sebagai berikut:
          </p>

          <div className="my-8 ml-10 space-y-3 text-base">
            <div className="grid grid-cols-[200px_30px_1fr] gap-2">
              <span className="font-medium">1. Jumlah Penerima</span>
              <span>:</span>
              <span className="font-bold">{data.pengajuan.jumlah_penerima} orang</span>
            </div>
            <div className="grid grid-cols-[200px_30px_1fr] gap-2">
              <span className="font-medium">2. Jumlah Kotor (Bruto)</span>
              <span>:</span>
              <span className="font-bold">Rp {rupiah(data.pengajuan.jumlah_kotor)}</span>
            </div>
          </div>

          <p className="text-base text-justify mt-8 mb-16 leading-loose">
            Demikian verifikasi ini dilakukan, untuk dapat dipergunakan sebagaimana mestinya.
          </p>

          <div className="flex justify-end text-base">
            <div className="w-80 text-left space-y-1.5">
              <p className="mb-2">{tempat}, {tanggal}</p>
              <p className="font-bold">{jabatanPejabat},</p>
              <ApprovalStamp
                approved={Boolean(data.approval && (data.approval.sudah_disetujui || data.approval.sudah_diverifikasi))}
                label={data.approval?.label || "MENUNGGU PENGESAHAN"}
                actor={`${namaPejabat}${nipPejabat && nipPejabat !== "-" ? ` (${nipPejabat})` : ""}`}
                timestamp={data.approval?.pengesah_at ? `Disahkan: ${data.approval.pengesah_at} WIB` : tanggal}
              />
              <p className="font-bold underline decoration-2 underline-offset-2 mt-3">{namaPejabat}</p>
              <p className="font-sans text-sm text-gray-700 dark:text-slate-200">NIP. {nipPejabat}</p>
            </div>
          </div>
        </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
