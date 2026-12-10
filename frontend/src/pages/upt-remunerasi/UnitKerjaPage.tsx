import { useState, useMemo, useEffect } from "react"
import { Plus, Edit2, Ban, CheckCircle2, Network, Table as TableIcon, Building2, Loader2 } from "lucide-react"
import {
  PageHeader,
  DataTable,
  StatusBadge,
  Button,
  Input,
  FilterBar,
  FormDialog,
  ConfirmDialog,
  WarningBanner,
  type ColumnDef,
} from "./components"
import {
  type UnitKerjaItem,
  type TipeUnit,
} from "@/types/upt"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { toast } from "sonner"

const TIPE_OPTIONS: TipeUnit[] = [
  "Fakultas",
  "Pascasarjana",
  "Bidang Rektorat",
  "Direktorat",
  "Kantor",
  "UPT",
  "Lembaga",
  "SPI",
]

export default function UnitKerjaPage() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<UnitKerjaItem[]>([])
  const [search, setSearch] = useState("")
  const [filterTipe, setFilterTipe] = useState<string>("semua")
  const [filterStatus, setFilterStatus] = useState<string>("semua")
  const [viewMode, setViewMode] = useState<"tabel" | "hierarki">("tabel")

  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<UnitKerjaItem | null>(null)
  const [formKode, setFormKode] = useState("")
  const [formNama, setFormNama] = useState("")
  const [formTipe, setFormTipe] = useState<TipeUnit>("Fakultas")
  const [formInduk, setFormInduk] = useState("-")
  const [formPimpinan, setFormPimpinan] = useState("")
  const [formBendahara, setFormBendahara] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [deactivateItem, setDeactivateItem] = useState<UnitKerjaItem | null>(null)

  useEffect(() => {
    loadUnits()
  }, [])

  const loadUnits = async () => {
    try {
      setLoading(true)
      const res = await uptRemunerasiService.getMasterUnits()
      
      // Map API response
      const mapped: UnitKerjaItem[] = (res.data || []).map((item: any) => ({
        id: item.id?.toString() || `unit-${Date.now()}`,
        kode: item.kode || item.kode_unit || "-",
        nama: item.nama || item.nama_unit || "-",
        tipe: item.tipe || item.jenis || "Fakultas",
        induk: item.induk || item.unit_induk || "-",
        pimpinan: item.pimpinan || "Belum Ditugaskan",
        bendahara: item.bendahara || "Belum Ditugaskan",
        aktif: Number(item.jumlah_pegawai ?? 0),
        status: item.aktif === false || item.status === "nonaktif" ? "nonaktif" : "aktif",
      }))
      
      setData(mapped)
    } catch (error: any) {
      console.error("Error loading units:", error)
      toast.error("Gagal memuat data unit kerja")
      setData([])
    } finally {
      setLoading(false)
    }
  }

  const filtered = useMemo(() => {
    return data.filter((item) => {
      const matchSearch =
        item.nama.toLowerCase().includes(search.toLowerCase()) ||
        item.kode.toLowerCase().includes(search.toLowerCase()) ||
        item.pimpinan.toLowerCase().includes(search.toLowerCase())
      const matchTipe = filterTipe === "semua" || item.tipe === filterTipe
      const matchStatus = filterStatus === "semua" || item.status === filterStatus
      return matchSearch && matchTipe && matchStatus
    })
  }, [data, search, filterTipe, filterStatus])

  const handleOpenAdd = () => {
    setEditingItem(null)
    setFormKode("")
    setFormNama("")
    setFormTipe("Fakultas")
    setFormInduk("-")
    setFormPimpinan("")
    setFormBendahara("")
    setFormError(null)
    setFormOpen(true)
  }

  const handleOpenEdit = (item: UnitKerjaItem) => {
    setEditingItem(item)
    setFormKode(item.kode)
    setFormNama(item.nama)
    setFormTipe(item.tipe)
    setFormInduk(item.induk)
    setFormPimpinan(item.pimpinan)
    setFormBendahara(item.bendahara)
    setFormError(null)
    setFormOpen(true)
  }

  const handleSave = async () => {
    setFormError(null)
    if (!formKode.trim() || !formNama.trim()) {
      setFormError("Kode unit dan nama unit kerja wajib diisi.")
      return
    }

    const duplicateKode = data.find(
      (u) => u.kode.toLowerCase() === formKode.trim().toLowerCase() && u.id !== editingItem?.id
    )
    if (duplicateKode) {
      setFormError(`Kode unit "${formKode}" sudah terdaftar pada ${duplicateKode.nama}.`)
      return
    }

    const duplicateNama = data.find(
      (u) => u.nama.toLowerCase() === formNama.trim().toLowerCase() && u.id !== editingItem?.id
    )
    if (duplicateNama) {
      setFormError(`Nama unit "${formNama}" sudah terdaftar.`)
      return
    }

    setSubmitting(true)
    try {
      const payload: any = {
        kode: formKode.trim().toUpperCase(),
        nama: formNama.trim(),
        jenis: formTipe,
        induk: formInduk === "-" ? "Universitas Andalas" : formInduk,
        aktif: true,
      }
      if (editingItem) {
        await uptRemunerasiService.updateUnit(editingItem.id, payload)
        toast.success(`Unit kerja ${formNama} berhasil diperbarui.`)
      } else {
        await uptRemunerasiService.storeUnit(payload)
        toast.success(`Unit kerja ${formNama} berhasil ditambahkan.`)
      }

      setFormOpen(false)
      await loadUnits()
    } catch (error: any) {
      console.error("Error saving unit:", error)
      setFormError(error.response?.data?.message || "Gagal menyimpan data unit")
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleStatus = async (item: UnitKerjaItem) => {
    if (item.status === "aktif") {
      setDeactivateItem(item)
    } else {
      try {
        await uptRemunerasiService.toggleUnitStatus(item.id)
        toast.success(`Unit ${item.nama} telah diaktifkan kembali.`)
        await loadUnits()
      } catch (error: any) {
        console.error("Error toggling status:", error)
        toast.error(error.response?.data?.message || "Gagal mengaktifkan unit")
      }
    }
  }

  const confirmDeactivate = async () => {
    if (!deactivateItem) return
    
    try {
      await uptRemunerasiService.toggleUnitStatus(deactivateItem.id)
      toast.success(`Unit ${deactivateItem.nama} berhasil dinonaktifkan.`)
      setDeactivateItem(null)
      await loadUnits()
    } catch (error: any) {
      console.error("Error deactivating unit:", error)
      toast.error(error.response?.data?.message || "Gagal menonaktifkan unit")
    }
  }

  const columns: ColumnDef<UnitKerjaItem>[] = [
    {
      header: "Kode",
      accessorKey: "kode",
      className: "w-24 font-mono font-bold text-xs",
    },
    {
      header: "Nama Unit Kerja",
      cell: (item) => (
        <div>
          <p className="font-semibold">{item.nama}</p>
          <p className="text-xs text-muted-foreground">Pimpinan: {item.pimpinan}</p>
        </div>
      ),
    },
    {
      header: "Tipe Unit",
      accessorKey: "tipe",
      className: "w-36 text-xs font-medium",
    },
    {
      header: "Induk Unit",
      accessorKey: "induk",
      className: "w-28 text-xs text-muted-foreground",
    },
    {
      header: "Pegawai Aktif",
      cell: (item) => (
        <span className="font-medium text-xs">
          {Number(item.aktif) > 0 ? `${item.aktif} pegawai` : "0 pegawai"}
        </span>
      ),
      className: "w-32",
    },
    {
      header: "Status",
      cell: (item) => <StatusBadge status={item.status} />,
      className: "w-28",
    },
    {
      header: "Aksi",
      cell: (item) => (
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-xs text-primary"
            onClick={() => handleOpenEdit(item)}
          >
            <Edit2 className="size-3.5" /> Ubah
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={`h-8 gap-1 text-xs ${item.status === "aktif" ? "text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300" : "text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
              }`}
            onClick={() => handleToggleStatus(item)}
          >
            {item.status === "aktif" ? <Ban className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
            {item.status === "aktif" ? "Nonaktifkan" : "Aktifkan"}
          </Button>
        </div>
      ),
      className: "w-44 text-right",
    },
  ]

  const hierarchyGroups = useMemo(() => {
    const order = [
      "Sekretaris Universitas",
      "Wakil Rektor I",
      "Wakil Rektor II",
      "Wakil Rektor III",
      "Wakil Rektor IV",
      "Universitas Andalas",
    ]
    const grouped: Record<string, UnitKerjaItem[]> = {}
    data.forEach((u) => {
      const key = u.induk && u.induk !== "-" ? u.induk : "Universitas Andalas"
      if (!grouped[key]) grouped[key] = []
      grouped[key].push(u)
    })
    return Object.entries(grouped).sort(([a], [b]) => {
      const ia = order.indexOf(a)
      const ib = order.indexOf(b)
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    })
  }, [data])

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Struktur Unit Kerja"
        subtitle="Kelola struktur organisasi fakultas, lembaga, UPT, dan bidang rektorat pengusul remunerasi P1."
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border bg-card p-0.5">
              <Button
                variant={viewMode === "tabel" ? "default" : "ghost"}
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={() => setViewMode("tabel")}
              >
                <TableIcon className="size-3.5" /> Tabel
              </Button>
              <Button
                variant={viewMode === "hierarki" ? "default" : "ghost"}
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={() => setViewMode("hierarki")}
              >
                <Network className="size-3.5" /> Hierarki
              </Button>
            </div>
            <Button onClick={handleOpenAdd} className="gap-2">
              <Plus className="size-4" /> Tambah Unit
            </Button>
          </div>
        }
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Cari kode, nama unit, atau pimpinan..."
      >
        <div className="flex items-center gap-2">
          <Select value={filterTipe} onValueChange={setFilterTipe}>
            <SelectTrigger className="w-40 text-xs">
              <SelectValue placeholder="Semua Tipe" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="semua">Semua Tipe</SelectItem>
              {TIPE_OPTIONS.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-32 text-xs">
              <SelectValue placeholder="Semua Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="semua">Semua Status</SelectItem>
              <SelectItem value="aktif">Aktif</SelectItem>
              <SelectItem value="nonaktif">Nonaktif</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </FilterBar>

      {viewMode === "tabel" ? (
        <DataTable columns={columns} data={filtered} emptyText="Tidak ada unit kerja yang sesuai filter." />
      ) : (
        <div className="space-y-4 rounded-xl border bg-card p-6">
          <div className="flex items-center gap-2 border-b pb-3 text-sm font-semibold text-muted-foreground">
            <Building2 className="size-4 text-primary" />
            Struktur Hierarki Organisasi Universitas Andalas
          </div>

          <div className="space-y-6">
            {hierarchyGroups.map(([indukNama, units]) => (
              <div key={indukNama} className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                      <Building2 className="size-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm">{indukNama}</h4>
                      <p className="text-xs text-muted-foreground">{units.length} unit kerja di bawah koordinasi</p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 pl-4 border-l-2 border-primary/30 sm:grid-cols-2 lg:grid-cols-3">
                  {units.map((unit) => (
                    <div
                      key={unit.id}
                      className="flex flex-col justify-between rounded-lg border bg-background p-3.5 shadow-xs"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold text-primary">
                            {unit.kode}
                          </span>
                          <StatusBadge status={unit.status} />
                        </div>
                        <h4 className="mt-2 font-semibold text-xs leading-tight">{unit.nama}</h4>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {unit.tipe} • Pimpinan: {unit.pimpinan}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t pt-2 text-[11px]">
                        <span className="text-muted-foreground">{unit.aktif} Pegawai Aktif</span>
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto p-0 text-[11px] font-medium text-primary"
                          onClick={() => handleOpenEdit(unit)}
                        >
                          Ubah Detail
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <FormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editingItem ? `Ubah Unit Kerja: ${editingItem.nama}` : "Tambah Unit Kerja Baru"}
        description="Pastikan kode unit dan nama unit kerja unik serta sesuai nomenklatur resmi."
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button onClick={handleSave} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" /> Menyimpan...
                </>
              ) : editingItem ? (
                "Simpan Perubahan"
              ) : (
                "Tambah Unit"
              )}
            </Button>
          </div>
        }
      >
        {formError && (
          <WarningBanner variant="error" title="Gagal Menyimpan">
            {formError}
          </WarningBanner>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="kode" className="text-xs">
              Kode Unit *
            </Label>
            <Input
              id="kode"
              placeholder="Contoh: FTI, FT, REK-1"
              value={formKode}
              onChange={(e) => setFormKode(e.target.value.toUpperCase())}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tipe" className="text-xs">
              Tipe Unit *
            </Label>
            <Select value={formTipe} onValueChange={(val) => setFormTipe(val as TipeUnit)}>
              <SelectTrigger id="tipe">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPE_OPTIONS.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="nama" className="text-xs">
            Nama Lengkap Unit Kerja *
          </Label>
          <Input
            id="nama"
            placeholder="Contoh: Fakultas Teknologi Informasi"
            value={formNama}
            onChange={(e) => setFormNama(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="induk" className="text-xs">
              Induk Unit
            </Label>
            <Select value={formInduk} onValueChange={setFormInduk}>
              <SelectTrigger id="induk">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Universitas Andalas">Universitas Andalas (Langsung)</SelectItem>
                <SelectItem value="Sekretaris Universitas">Sekretaris Universitas</SelectItem>
                <SelectItem value="Wakil Rektor I">Wakil Rektor I</SelectItem>
                <SelectItem value="Wakil Rektor II">Wakil Rektor II</SelectItem>
                <SelectItem value="Wakil Rektor III">Wakil Rektor III</SelectItem>
                <SelectItem value="Wakil Rektor IV">Wakil Rektor IV</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pimpinan" className="text-xs">
              Nama & Gelar Pimpinan *
            </Label>
            <Input
              id="pimpinan"
              placeholder="Contoh: Dr. Rina Maharani, M.T."
              value={formPimpinan}
              onChange={(e) => setFormPimpinan(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="bendahara" className="text-xs">
            Bendahara Pengeluaran Pembantu
          </Label>
          <Input
            id="bendahara"
            placeholder="Contoh: Siti Rahma, S.E."
            value={formBendahara}
            onChange={(e) => setFormBendahara(e.target.value)}
          />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={!!deactivateItem}
        onOpenChange={(open) => !open && setDeactivateItem(null)}
        title={`Nonaktifkan Unit Kerja ${deactivateItem?.nama}?`}
        description="Unit tidak dapat membuat pengajuan P1 baru; pengajuan lama tetap berjalan."
        danger
        confirmText="Ya, Nonaktifkan Unit"
        summary={
          deactivateItem && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Kode Unit: <span className="font-mono font-bold text-foreground">{deactivateItem.kode}</span>
              </p>
              {Number(deactivateItem.aktif) > 0 && (
                <WarningBanner variant="warning" title="Peringatan Pegawai Aktif">
                  Masih terdapat <strong>{deactivateItem.aktif} pegawai aktif</strong> yang terdaftar pada unit ini.
                  Pastikan mutasi atau penyesuaian unit kerja pegawai telah diatur di Kepegawaian.
                </WarningBanner>
              )}
            </div>
          )
        }
        onConfirm={confirmDeactivate}
      />
    </div>
  )
}
