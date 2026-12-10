import { useEffect, useMemo, useState } from "react"
import { Eye, Loader2, Search } from "lucide-react"
import { toast } from "sonner"
import {
  Button,
  DataTable,
  DetailDrawer,
  DrawerKeyValueGrid,
  DrawerSection,
  DrawerSummaryCard,
  Input,
  PageHeader,
  StatusBadge,
  WarningBanner,
  type ColumnDef,
} from "./components"
import { Badge } from "@/components/ui/badge"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"

type PegawaiItem = {
  id: string
  nip: string
  nama: string
  unit: string
  unit_id?: number
  statusPegawai: string
  jabatan: string
  grade: number | string
  kodeGrade?: string
  pangkat?: string
  npwp?: string
  statusAktif: "aktif" | "nonaktif"
  berlakuSejak?: string
}

type AkunRingkas = {
  nip: string
  email: string
  status: "aktif" | "nonaktif"
  peranDasar: string
  peranTambahan?: string
}

export default function DataPegawaiPage() {
  const [loading, setLoading] = useState(true)
  const [pegawaiList, setPegawaiList] = useState<PegawaiItem[]>([])
  const [unitList, setUnitList] = useState<{ id: number; nama: string }[]>([])
  const [akunList, setAkunList] = useState<AkunRingkas[]>([])

  const [search, setSearch] = useState("")
  const [unitFilter, setUnitFilter] = useState("semua")
  const [statusPegawaiFilter, setStatusPegawaiFilter] = useState("semua")
  const [gradeFilter, setGradeFilter] = useState("semua")
  const [aktifFilter, setAktifFilter] = useState("semua")

  const [selectedPegawai, setSelectedPegawai] = useState<PegawaiItem | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)

  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      try {
        const [pegawaiRes, unitsRes, akunRes] = await Promise.all([
          uptRemunerasiService.getMasterPegawai(),
          uptRemunerasiService.getMasterUnits(),
          uptRemunerasiService.getAkunList(),
        ])

        setPegawaiList(Array.isArray(pegawaiRes?.data) ? pegawaiRes.data : [])
        setUnitList(Array.isArray(unitsRes?.data) ? unitsRes.data : [])

        const rawAkun = Array.isArray(akunRes?.data) ? akunRes.data : []
        setAkunList(
          rawAkun.map((a: any) => ({
            nip: String(a.NIP ?? ""),
            email: a.email || a.username || "-",
            status: a.aktif ? "aktif" : "nonaktif",
            peranDasar: "Pegawai",
            peranTambahan: a.peran_utama || a.peran || undefined,
          })),
        )
      } catch (err) {
        console.error("Gagal memuat direktori pegawai:", err)
        toast.error("Gagal memuat direktori pegawai dari database.")
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [])

  const gradeOptions = useMemo(
    () =>
      Array.from(new Set(pegawaiList.map((p) => Number(p.grade)).filter((g) => !Number.isNaN(g) && g > 0))).sort(
        (a, b) => a - b,
      ),
    [pegawaiList],
  )

  const statusPegawaiOptions = useMemo(
    () => Array.from(new Set(pegawaiList.map((p) => p.statusPegawai).filter(Boolean))),
    [pegawaiList],
  )

  const filtered = useMemo(() => {
    return pegawaiList.filter((p) => {
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        p.nama.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q)
      const matchUnit = unitFilter === "semua" || p.unit === unitFilter
      const matchStatusPegawai = statusPegawaiFilter === "semua" || p.statusPegawai === statusPegawaiFilter
      const matchGrade = gradeFilter === "semua" || String(p.grade) === gradeFilter
      const matchAktif = aktifFilter === "semua" || p.statusAktif === aktifFilter
      return matchSearch && matchUnit && matchStatusPegawai && matchGrade && matchAktif
    })
  }, [pegawaiList, search, unitFilter, statusPegawaiFilter, gradeFilter, aktifFilter])

  const relatedAkun = useMemo(() => {
    if (!selectedPegawai) return null
    return akunList.find((a) => a.nip && a.nip === selectedPegawai.nip) ?? null
  }, [selectedPegawai, akunList])

  const columns: ColumnDef<PegawaiItem>[] = [
    { header: "NIP", accessorKey: "nip", className: "w-40 font-mono text-xs" },
    {
      header: "Nama",
      cell: (item) => <span className="font-semibold text-sm text-foreground">{item.nama}</span>,
    },
    { header: "Unit", accessorKey: "unit", className: "text-xs text-muted-foreground" },
    {
      header: "Status Kepegawaian",
      cell: (item) => (
        <Badge variant="outline" className="text-[11px]">
          {item.statusPegawai}
        </Badge>
      ),
      className: "w-32",
    },
    { header: "Jabatan Saat Ini", accessorKey: "jabatan", className: "text-xs" },
    {
      header: "Grade",
      cell: (item) => (
        <Badge variant="secondary" className="font-mono text-xs">
          {String(item.grade).startsWith("G") ? item.grade : `G${item.grade}`}
        </Badge>
      ),
      className: "w-20",
    },
    {
      header: "Berlaku Sejak",
      cell: (item) => <span className="text-xs text-muted-foreground">{item.berlakuSejak || "-"}</span>,
      className: "w-28",
    },
    {
      header: "Status Aktif",
      cell: (item) => <StatusBadge status={item.statusAktif} />,
      className: "w-24",
    },
    {
      header: "Detail",
      cell: (item) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs text-primary gap-1"
          onClick={() => {
            setSelectedPegawai(item)
            setIsDrawerOpen(true)
          }}
        >
          <Eye className="size-3.5" /> Detail
        </Button>
      ),
      className: "w-24",
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Direktori Pegawai (Hanya Baca)"
        subtitle="Daftar seluruh pegawai Universitas Andalas beserta jabatan, grade, dan akun akses terkait."
      />

      <WarningBanner variant="info" title="Data Dikelola Bidang Kepegawaian">
        Direktori ini bersifat <strong>hanya-baca</strong> bagi UPT Remunerasi. Pemutakhiran data induk pegawai
        dilakukan oleh Bidang Kepegawaian Unit atau melalui mekanisme Usulan Perubahan Jabatan/Grade.
      </WarningBanner>

      <div className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-1">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Cari nama, NIP, jabatan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Unit Kerja</option>
            {unitList.map((u) => (
              <option key={u.id} value={u.nama}>
                {u.nama}
              </option>
            ))}
          </select>

          <select
            value={statusPegawaiFilter}
            onChange={(e) => setStatusPegawaiFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Status Kepegawaian</option>
            {statusPegawaiOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Grade</option>
            {gradeOptions.map((g) => (
              <option key={g} value={String(g)}>
                Grade {g}
              </option>
            ))}
          </select>

          <select
            value={aktifFilter}
            onChange={(e) => setAktifFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Status Aktif</option>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          emptyText="Tidak ada pegawai yang sesuai dengan filter."
        />
      )}

      <DetailDrawer
        open={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title="Detail Informasi Pegawai"
        subtitle="Tampilan hanya-baca (dikelola Bidang Kepegawaian)"
        size="md"
        footer={
          <Button variant="outline" onClick={() => setIsDrawerOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedPegawai && (
          <>
            <DrawerSummaryCard
              items={[
                { label: "Nama Lengkap", value: selectedPegawai.nama },
                { label: "NIP", value: selectedPegawai.nip, mono: true },
                { label: "Unit Kerja", value: selectedPegawai.unit },
                { label: "Status Kepegawaian", value: selectedPegawai.statusPegawai },
                { label: "Jabatan Saat Ini", value: selectedPegawai.jabatan },
                {
                  label: "Grade & Status",
                  value: (
                    <span className="inline-flex items-center gap-2">
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                        {selectedPegawai.kodeGrade || `Grade ${selectedPegawai.grade}`}
                      </span>
                      <StatusBadge status={selectedPegawai.statusAktif} />
                    </span>
                  ),
                },
              ]}
            />

            <DrawerSection title="Data Kepegawaian & Jabatan Aktif">
              <DrawerKeyValueGrid
                items={[
                  { label: "Pangkat / Golongan", value: selectedPegawai.pangkat || "-" },
                  { label: "NPWP", value: selectedPegawai.npwp || "-", mono: true },
                  { label: "Jabatan Aktif", value: selectedPegawai.jabatan },
                  { label: "Terdaftar Sejak", value: selectedPegawai.berlakuSejak || "-" },
                ]}
              />
            </DrawerSection>

            <DrawerSection title="Akun Terkait & Penugasan Peran">
              {relatedAkun ? (
                <div className="rounded-xl border bg-card p-4">
                  <DrawerKeyValueGrid
                    items={[
                      { label: "Email Institusi", value: relatedAkun.email, mono: true },
                      { label: "Status Akun", value: <StatusBadge status={relatedAkun.status} /> },
                      {
                        label: "Peran Dasar",
                        value: (
                          <Badge variant="outline" className="text-xs">
                            {relatedAkun.peranDasar}
                          </Badge>
                        ),
                      },
                      {
                        label: "Peran Tambahan",
                        value: <span className="text-emerald-700 dark:text-emerald-300">{relatedAkun.peranTambahan || "Tidak ada"}</span>,
                      },
                    ]}
                  />
                </div>
              ) : (
                <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground italic">
                  Pegawai ini belum memiliki akun login khusus atau menggunakan akun standar Pegawai.
                </p>
              )}
            </DrawerSection>
          </>
        )}
      </DetailDrawer>
    </div>
  )
}
