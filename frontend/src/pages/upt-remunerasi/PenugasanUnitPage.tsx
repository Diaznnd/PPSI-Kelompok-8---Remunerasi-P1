import { useState, useMemo, useEffect } from "react"
import {
  Users,
  ShieldCheck,
  Building2,
  History,
  Search,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  UserPlus,
  UserCog,
  Loader2,
} from "lucide-react"
import { toast } from "sonner"
import AnggotaUptTab from "./AnggotaUptTab"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import {
  PageHeader,
  WarningBanner,
  DataTable,
  StatusBadge,
  FormDialog,
  DetailDrawer,
  DrawerSection,
  DrawerTimeline,
  Button,
  Input,
  Card,
  type ColumnDef,
} from "./components"
import {
  type PenugasanUnitDetail,
  type PenugasanPejabat,
  type PersonilNonUnit,
  type StatusEntitas,
} from "@/types/upt"
import { Badge } from "@/components/ui/badge"

interface PegawaiOption {
  id: string
  nip: string
  nama: string
  unit: string
  unit_id?: number | null
  jabatan?: string
  statusAktif: StatusEntitas
}

export function PenugasanPeranSection() {
  const [activeTab, setActiveTab] = useState<"unit" | "verifikator" | "anggota_upt">("unit")
  const [unitList, setUnitList] = useState<PenugasanUnitDetail[]>([])
  const [nonUnitList, setNonUnitList] = useState<PersonilNonUnit[]>([])
  const [pegawaiList, setPegawaiList] = useState<PegawaiOption[]>([])
  const [uptNips, setUptNips] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [searchUnit, setSearchUnit] = useState("")

  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false)
  const [selectedUnitForHistory, setSelectedUnitForHistory] = useState<PenugasanUnitDetail | null>(null)

  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false)
  const [selectedUnitForAssign, setSelectedUnitForAssign] = useState<PenugasanUnitDetail | null>(null)
  const [selectedRoleForAssign, setSelectedRoleForAssign] = useState<"bendahara" | "kepegawaian" | "penanggungJawab">("bendahara")
  const [currentOfficial, setCurrentOfficial] = useState<PenugasanPejabat | null>(null)
  
  const [newPegawaiNip, setNewPegawaiNip] = useState("")
  const [assignPegawaiSearch, setAssignPegawaiSearch] = useState("")
  const [newTanggalMulai, setNewTanggalMulai] = useState("2026-11-01")
  const [newNomorSk, setNewNomorSk] = useState("")
  const [newCatatan, setNewCatatan] = useState("")
  const [assignError, setAssignError] = useState("")

  const [isNonUnitDialogOpen, setIsNonUnitDialogOpen] = useState(false)
  const [nonUnitPegawaiNip, setNonUnitPegawaiNip] = useState("")
  const [verifPegawaiSearch, setVerifPegawaiSearch] = useState("")
  const [nonUnitNomorSk, setNonUnitNomorSk] = useState("")
  const [nonUnitTanggalMulai, setNonUnitTanggalMulai] = useState("2026-11-01")
  const [nonUnitLingkup, setNonUnitLingkup] = useState("")
  const [nonUnitError, setNonUnitError] = useState("")

  const loadData = async () => {
    try {
      setLoading(true)
      const [unitRes, akunRes, pegRes] = await Promise.all([
        uptRemunerasiService.getMasterUnits(),
        uptRemunerasiService.getAkunList(),
        uptRemunerasiService.getMasterPegawai(),
      ])

      const rawUnits = Array.isArray(unitRes?.data) ? unitRes.data : []
      const rawAkuns = Array.isArray(akunRes?.data) ? akunRes.data : []
      const rawPegawai = Array.isArray(pegRes?.data) ? pegRes.data : []

      setPegawaiList(
        rawPegawai.map((p: any) => ({
          id: String(p.id || p.nip),
          nip: String(p.nip),
          nama: p.nama,
          unit: p.unit || "-",
          unit_id: p.unit_id ?? null,
          jabatan: p.jabatan || "-",
          statusAktif: (p.statusAktif === "aktif" ? "aktif" : "nonaktif") as StatusEntitas,
        }))
      )

      const mappedUnits: PenugasanUnitDetail[] = rawUnits.map((u: any) => {
        const findPejabat = (roleKey: string): PenugasanPejabat | null => {
          const acc = rawAkuns.find((a: any) =>
            a.aktif &&
            a.role_units?.some(
              (ru: any) => ru.peran === roleKey && Number(ru.unit_id) === Number(u.id) && ru.aktif
            )
          )
          if (!acc) return null
          return {
            nama: acc.nama || acc.username,
            nip: acc.NIP || "-",
            sejak: acc.created_at?.split("T")[0] || "-",
            nomorSk: "SK Aktif",
          }
        }

        return {
          id: String(u.id),
          unitKode: u.kode || `UNIT-${u.id}`,
          unitNama: u.nama,
          unitTipe: u.jenis || "Unit Kerja",
          bendahara: findPejabat("bendahara"),
          kepegawaian: findPejabat("kepegawaian"),
          penanggungJawab: findPejabat("penanggung_jawab"),
          riwayat: [],
        }
      })
      setUnitList(mappedUnits)

      const verifikators: PersonilNonUnit[] = rawAkuns
        .filter(
          (a: any) =>
            a.peran === "verifikator" ||
            a.role_units?.some((ru: any) => ru.peran === "verifikator" && ru.aktif)
        )
        .map((a: any) => ({
          id: String(a.id),
          nama: a.nama || a.username,
          nip: a.NIP || "-",
          peran: "Verifikator",
          nomorSk: "SK Aktif",
          sejak: a.created_at?.split("T")[0] || "-",
          status: (a.aktif ? "aktif" : "nonaktif") as StatusEntitas,
          lingkup: "Seluruh Unit Universitas",
        }))
      setNonUnitList(verifikators)

      const uptSet = new Set<string>(
        rawAkuns
          .filter(
            (a: any) =>
              a.aktif &&
              (a.peran === "upt_remunerasi" ||
                a.role_units?.some((ru: any) => ru.peran === "upt_remunerasi" && ru.aktif))
          )
          .map((a: any) => String(a.NIP || ""))
          .filter(Boolean)
      )
      setUptNips(uptSet)
    } catch (err) {
      console.error("Error loading penugasan data:", err)
      toast.error("Gagal memuat data penugasan peran.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const filteredUnitList = useMemo(() => {
    return unitList.filter((u) =>
      u.unitNama.toLowerCase().includes(searchUnit.toLowerCase()) ||
      u.unitKode.toLowerCase().includes(searchUnit.toLowerCase()) ||
      u.bendahara?.nama.toLowerCase().includes(searchUnit.toLowerCase()) ||
      u.kepegawaian?.nama.toLowerCase().includes(searchUnit.toLowerCase()) ||
      u.penanggungJawab?.nama.toLowerCase().includes(searchUnit.toLowerCase())
    )
  }, [unitList, searchUnit])

  const unitCandidatePegawai = useMemo(() => {
    if (!selectedUnitForAssign) return []
    const q = assignPegawaiSearch.trim().toLowerCase()
    const targetUnitId = Number(selectedUnitForAssign.id)
    return pegawaiList
      .filter((p) => p.statusAktif === "aktif" && Number(p.unit_id) === targetUnitId)
      .filter((p) => !q || p.nama.toLowerCase().includes(q) || p.nip.includes(q))
  }, [pegawaiList, selectedUnitForAssign, assignPegawaiSearch])

  const verifCandidatePegawai = useMemo(() => {
    const q = verifPegawaiSearch.trim().toLowerCase()
    const activeVerifNips = new Set(nonUnitList.filter((v) => v.status === "aktif").map((v) => v.nip))
    return pegawaiList
      .filter((p) => p.statusAktif === "aktif" && p.unit.toLowerCase().includes("upt remunerasi"))
      .filter((p) => !activeVerifNips.has(p.nip))
      .filter((p) => !q || p.nama.toLowerCase().includes(q) || p.nip.includes(q))
  }, [pegawaiList, nonUnitList, verifPegawaiSearch])

  const handleOpenAssign = (
    unit: PenugasanUnitDetail,
    roleKey: "bendahara" | "kepegawaian" | "penanggungJawab"
  ) => {
    setSelectedUnitForAssign(unit)
    setSelectedRoleForAssign(roleKey)
    setCurrentOfficial(unit[roleKey])
    setNewPegawaiNip("")
    setAssignPegawaiSearch("")
    setNewTanggalMulai(new Date().toISOString().split("T")[0])
    setNewNomorSk(`SK/R/${Math.floor(100 + Math.random() * 900)}/2026`)
    setNewCatatan("")
    setAssignError("")
    setIsAssignDialogOpen(true)
  }

  const handleSaveUnitAssignment = async () => {
    if (!selectedUnitForAssign) return

    if (!newPegawaiNip) {
      setAssignError("Pilih salah satu pegawai dari daftar.")
      return
    }

    if (!newNomorSk.trim()) {
      setAssignError("Nomor SK penugasan wajib diisi.")
      return
    }

    if (!newTanggalMulai) {
      setAssignError("Tanggal mulai penugasan wajib diisi.")
      return
    }

    const selectedPegawai = pegawaiList.find((p) => p.nip === newPegawaiNip)
    if (!selectedPegawai) {
      setAssignError("Data pegawai tidak valid.")
      return
    }

    if (selectedRoleForAssign === "bendahara") {
      const isVerifikator = nonUnitList.some(
        (nu) => nu.peran === "Verifikator" && nu.nip === selectedPegawai.nip && nu.status === "aktif"
      )
      if (isVerifikator) {
        setAssignError(
          "Bendahara dan Verifikator tidak boleh orang yang sama. Pegawai ini saat ini berstatus Verifikator aktif di tingkat universitas."
        )
        return
      }
    }

    const roleCode =
      selectedRoleForAssign === "bendahara"
        ? "bendahara"
        : selectedRoleForAssign === "kepegawaian"
        ? "kepegawaian"
        : "penanggung_jawab"

    const roleName =
      selectedRoleForAssign === "bendahara"
        ? "Bendahara Unit"
        : selectedRoleForAssign === "kepegawaian"
        ? "Bidang Kepegawaian Unit"
        : "Penanggung Jawab Remunerasi Unit"

    try {
      setSaving(true)
      await uptRemunerasiService.assignUnitRole({
        unit_id: Number(selectedUnitForAssign.id),
        peran: roleCode,
        nip: selectedPegawai.nip,
        nomor_sk: newNomorSk.trim(),
        catatan: newCatatan.trim() || undefined,
      })
      await loadData()
      setIsAssignDialogOpen(false)
      toast.success(
        `Penugasan ${roleName} untuk ${selectedUnitForAssign.unitNama} berhasil disimpan atas nama ${selectedPegawai.nama}.`
      )
    } catch (error: any) {
      setAssignError(error.response?.data?.message || "Gagal menyimpan penugasan pejabat.")
    } finally {
      setSaving(false)
    }
  }

  const handleSaveNonUnit = async () => {
    if (!nonUnitPegawaiNip) {
      setNonUnitError("Pilih pegawai terlebih dahulu.")
      return
    }
    if (!nonUnitNomorSk.trim()) {
      setNonUnitError("Nomor SK wajib diisi.")
      return
    }

    const selectedPeg = pegawaiList.find((p) => p.nip === nonUnitPegawaiNip)
    if (!selectedPeg) {
      setNonUnitError("Pegawai tidak ditemukan.")
      return
    }

    const isBendahara = unitList.some((u) => u.bendahara?.nip === selectedPeg.nip)
    if (isBendahara) {
      setNonUnitError(
        "Bendahara dan Verifikator tidak boleh orang yang sama. Pegawai ini saat ini menjabat sebagai Bendahara di unit kerja."
      )
      return
    }
    if (uptNips.has(selectedPeg.nip)) {
      setNonUnitError(
        "Anggota Admin UPT Remunerasi tidak boleh merangkap sebagai Verifikator demi pemisahan tugas."
      )
      return
    }

    try {
      setSaving(true)
      await uptRemunerasiService.manageSystemRole({
        peran: "verifikator",
        aksi: "assign",
        nip: selectedPeg.nip,
        nomor_sk: nonUnitNomorSk.trim(),
        alasan: nonUnitLingkup.trim() || "Penugasan Tim Verifikator Universitas",
      })
      await loadData()
      setIsNonUnitDialogOpen(false)
      toast.success(`Personil Verifikator (${selectedPeg.nama}) berhasil ditugaskan.`)
    } catch (error: any) {
      setNonUnitError(error.response?.data?.message || "Gagal menugaskan verifikator.")
    } finally {
      setSaving(false)
    }
  }

  const nonUnitColumns: ColumnDef<PersonilNonUnit>[] = [
    {
      header: "Nama Personil & NIP",
      cell: (item) => (
        <div>
          <span className="font-semibold text-foreground text-sm">{item.nama}</span>
          <p className="text-xs text-muted-foreground font-mono">NIP: {item.nip}</p>
        </div>
      ),
    },
    {
      header: "Peran Otoritas",
      cell: (item) => (
        <Badge className="text-xs bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-800/60">
          {item.peran}
        </Badge>
      ),
      className: "w-36",
    },
    {
      header: "Nomor SK Penugasan",
      accessorKey: "nomorSk",
      className: "text-xs font-mono text-muted-foreground w-44",
    },
    {
      header: "Sejak",
      accessorKey: "sejak",
      className: "text-xs text-muted-foreground w-28",
    },
    {
      header: "Cakupan Unit Kerja / Tim",
      accessorKey: "lingkup",
      className: "text-xs text-foreground",
    },
    {
      header: "Status",
      cell: (item) => <StatusBadge status={item.status} />,
      className: "w-24",
    },
    {
      header: "Aksi",
      cell: (item) => (
        <Button
          variant="ghost"
          size="sm"
          disabled={saving}
          className="h-8 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
          onClick={async () => {
            try {
              setSaving(true)
              await uptRemunerasiService.manageSystemRole({
                peran: "verifikator",
                aksi: "revoke",
                nip: item.nip,
                alasan: "Pencabutan peran Verifikator melalui manajemen penugasan",
              })
              await loadData()
              toast.success(`Peran Verifikator untuk ${item.nama} berhasil dicabut.`)
            } catch (err: any) {
              toast.error(err.response?.data?.message || "Gagal mencabut peran Verifikator.")
            } finally {
              setSaving(false)
            }
          }}
        >
          Cabut Peran
        </Button>
      ),
    },
  ]

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 rounded-xl border bg-muted/30 p-1.5 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("unit")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "unit"
              ? "bg-background text-primary shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Building2 className="size-3.5" /> Pejabat Operasional Unit Kerja ({unitList.length} Unit)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("verifikator")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "verifikator"
              ? "bg-background text-primary shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ShieldCheck className="size-3.5" /> Tim Verifikator Universitas ({nonUnitList.length} Personil)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("anggota_upt")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === "anggota_upt"
              ? "bg-background text-primary shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <UserCog className="size-3.5" /> Anggota Admin UPT Remunerasi
        </button>
      </div>

      {activeTab === "unit" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <WarningBanner variant="info" title="Penanggung Jawab Ex-Officio (Pedoman Pasal 5.1)">
              Penanggung Jawab Remunerasi Unit dijabat oleh <strong>Wakil Dekan II</strong> pada Fakultas atau{" "}
              <strong>Wakil Direktur II</strong> pada Pascasarjana / Sekolah secara <em>ex-officio</em>.
            </WarningBanner>
            <WarningBanner variant="info" title="Kontinuitas Pengajuan P1 Unit">
              Pengajuan P1 adalah milik unit kerja. Apabila terjadi pergantian Bendahara, status dan draf pengajuan lama{" "}
              <strong>dapat langsung dilanjutkan</strong> oleh Bendahara baru tanpa kehilangan data.
            </WarningBanner>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Cari unit kerja, kode, atau nama pejabat..."
                value={searchUnit}
                onChange={(e) => setSearchUnit(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredUnitList.map((unit) => (
              <Card key={unit.id} className="flex flex-col justify-between border-slate-200 dark:border-border shadow-sm hover:shadow-md transition-shadow">
                <div>
                  <div className="p-4 border-b bg-muted/20 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-mono font-bold text-primary px-1.5 py-0.5 rounded bg-primary/10 mr-2">
                        {unit.unitKode}
                      </span>
                      <span className="font-semibold text-sm text-foreground">{unit.unitNama}</span>
                    </div>
                  </div>

                  <div className="p-4 space-y-4">
                    {(!unit.bendahara || !unit.kepegawaian || !unit.penanggungJawab) && (
                      <p className="rounded-md border border-dashed bg-muted/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                        Unit ini belum memiliki akun operasional lengkap. Penugasan dapat ditambahkan langsung melalui
                        tombol <strong>Tugaskan</strong> pada peran yang masih kosong di bawah.
                      </p>
                    )}
                    <div className="rounded-lg border p-3 bg-card space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Users className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Bendahara Pengeluaran
                        </span>
                        {unit.bendahara ? (
                          <Badge variant="outline" className="text-[10px] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60">
                            Aktif
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px]">
                            Belum ada
                          </Badge>
                        )}
                      </div>

                      {unit.bendahara ? (
                        <div className="text-xs space-y-0.5">
                          <p className="font-semibold text-foreground">{unit.bendahara.nama}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">NIP: {unit.bendahara.nip}</p>
                          <p className="text-[11px] text-muted-foreground">SK: {unit.bendahara.nomorSk}</p>
                          <p className="text-[10px] text-muted-foreground">Sejak: {unit.bendahara.sejak}</p>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground italic">
                          Belum ada bendahara ditugaskan untuk unit ini.
                        </p>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-7 text-xs mt-1"
                        onClick={() => handleOpenAssign(unit, "bendahara")}
                      >
                        {unit.bendahara ? "Ganti Bendahara" : "Tugaskan Bendahara"}
                      </Button>
                    </div>

                    <div className="rounded-lg border p-3 bg-card space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Users className="size-3.5 text-sky-600 dark:text-sky-400" /> Bidang Kepegawaian
                        </span>
                        {unit.kepegawaian ? (
                          <Badge variant="outline" className="text-[10px] bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60">
                            Aktif
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px]">
                            Belum ada
                          </Badge>
                        )}
                      </div>

                      {unit.kepegawaian ? (
                        <div className="text-xs space-y-0.5">
                          <p className="font-semibold text-foreground">{unit.kepegawaian.nama}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">NIP: {unit.kepegawaian.nip}</p>
                          <p className="text-[11px] text-muted-foreground">SK: {unit.kepegawaian.nomorSk}</p>
                          <p className="text-[10px] text-muted-foreground">Sejak: {unit.kepegawaian.sejak}</p>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground italic">
                          Belum ada staf kepegawaian ditugaskan.
                        </p>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-7 text-xs mt-1"
                        onClick={() => handleOpenAssign(unit, "kepegawaian")}
                      >
                        {unit.kepegawaian ? "Ganti Petugas" : "Tugaskan Kepegawaian"}
                      </Button>
                    </div>

                    <div className="rounded-lg border p-3 bg-card space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Users className="size-3.5 text-amber-600 dark:text-amber-400" /> Penanggung Jawab (PJ)
                        </span>
                        {unit.penanggungJawab ? (
                          <Badge variant="outline" className="text-[10px] bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60">
                            Aktif
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px]">
                            Belum ada
                          </Badge>
                        )}
                      </div>

                      {unit.penanggungJawab ? (
                        <div className="text-xs space-y-0.5">
                          <p className="font-semibold text-foreground">{unit.penanggungJawab.nama}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">NIP: {unit.penanggungJawab.nip}</p>
                          <p className="text-[11px] text-muted-foreground">SK: {unit.penanggungJawab.nomorSk}</p>
                          <p className="text-[10px] text-muted-foreground">Sejak: {unit.penanggungJawab.sejak}</p>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground italic">
                          Penanggung jawab unit belum ditentukan.
                        </p>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-7 text-xs mt-1"
                        onClick={() => handleOpenAssign(unit, "penanggungJawab")}
                      >
                        {unit.penanggungJawab ? "Ganti PJ Unit" : "Tugaskan PJ Unit"}
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-muted/20 border-t flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">
                    Riwayat: {unit.riwayat.length} catatan rotasi
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-primary gap-1.5"
                    onClick={() => {
                      setSelectedUnitForHistory(unit)
                      setIsHistoryDrawerOpen(true)
                    }}
                  >
                    <History className="size-3.5" /> Riwayat Penugasan
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {activeTab === "verifikator" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <WarningBanner variant="info" title="Pemetaan Personil Tim Verifikator & Cakupan Unit Kerja">
              Sub-bagian ini memetakan personil <strong>Tim Verifikator</strong> berdasarkan SK beserta cakupan unit
              kerja yang diverifikasi (mis. Tim 1: FTI, FT, FEB; Tim 2: FH, FK, FMIPA). Verifikator tidak boleh
              merangkap sebagai <strong>Bendahara</strong> maupun <strong>Admin UPT Remunerasi</strong>.
            </WarningBanner>
            <Button
              className="gap-2 shrink-0 mb-4"
              onClick={() => {
                setNonUnitPegawaiNip("")
                setVerifPegawaiSearch("")
                setNonUnitNomorSk(`SK/R/${Math.floor(100 + Math.random() * 900)}/2026`)
                setNonUnitTanggalMulai(new Date().toISOString().split("T")[0])
                setNonUnitLingkup("")
                setNonUnitError("")
                setIsNonUnitDialogOpen(true)
              }}
            >
              <UserPlus className="size-4" /> Tambah Verifikator
            </Button>
          </div>

          <DataTable columns={nonUnitColumns} data={nonUnitList} />
        </div>
      )}

      {activeTab === "anggota_upt" && <AnggotaUptTab />}

      <FormDialog
        open={isAssignDialogOpen}
        onOpenChange={setIsAssignDialogOpen}
        title={currentOfficial ? `Ganti Pejabat: ${selectedUnitForAssign?.unitNama}` : `Tugaskan Pejabat: ${selectedUnitForAssign?.unitNama}`}
        description="Pilih pegawai dan masukkan data SK pengangkatan resmi."
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="outline" size="sm" onClick={() => setIsAssignDialogOpen(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={handleSaveUnitAssignment}>
              Simpan Penugasan
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {assignError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{assignError}</span>
            </div>
          )}

          {currentOfficial && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/40 p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
                <RefreshCw className="size-4 text-amber-600 dark:text-amber-400" />
                <span>Ringkasan Pergantian Pejabat</span>
              </div>
              <div className="flex items-center justify-between text-xs text-amber-800 dark:text-amber-200">
                <div>
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">Pejabat Saat Ini:</p>
                  <p className="font-semibold">{currentOfficial.nama}</p>
                  <p className="text-[10px] font-mono">NIP: {currentOfficial.nip}</p>
                </div>
                <ArrowRight className="size-4 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">Akan Digantikan Oleh:</p>
                  <p className="font-semibold">
                    {pegawaiList.find((p) => p.nip === newPegawaiNip)?.nama || "(Pilih pegawai di bawah)"}
                  </p>
                  <p className="text-[10px] font-mono">{newPegawaiNip || "-"}</p>
                </div>
              </div>
              <p className="text-[10px] text-amber-700 dark:text-amber-300 pt-1 border-t border-amber-200 dark:border-amber-800/60">
                Penugasan pejabat lama akan otomatis diarsipkan ke dalam Buku Riwayat Unit dengan status berakhir pada{" "}
                {newTanggalMulai}.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-semibold text-foreground">
              Pilih Pegawai Baru (Unit {selectedUnitForAssign?.unitNama}) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Ketik nama atau NIP pegawai unit ini..."
                value={assignPegawaiSearch}
                onChange={(e) => setAssignPegawaiSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
            <div className="max-h-48 overflow-y-auto rounded-lg border divide-y bg-card">
              {unitCandidatePegawai.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground text-[11px]">
                  Tidak ada pegawai aktif pada unit {selectedUnitForAssign?.unitNama} yang sesuai pencarian.
                </div>
              ) : (
                unitCandidatePegawai.map((p) => {
                  const isSelected = newPegawaiNip === p.nip
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setNewPegawaiNip(p.nip)
                        setAssignError("")
                      }}
                      className={`p-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected ? "bg-primary/10 border-l-4 border-l-primary" : "hover:bg-muted/50"
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-foreground">{p.nama}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          NIP: {p.nip} • {p.jabatan && p.jabatan !== "-" ? p.jabatan : p.unit}
                        </p>
                      </div>
                      {isSelected ? (
                        <Badge className="text-[10px] bg-primary text-primary-foreground">Terpilih</Badge>
                      ) : (
                        <span className="text-[11px] text-primary font-medium">Pilih</span>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground">
                Nomor SK Penugasan <span className="text-rose-500">*</span>
              </label>
              <Input
                value={newNomorSk}
                onChange={(e) => setNewNomorSk(e.target.value)}
                className="mt-1 h-9 text-xs font-mono"
                placeholder="SK/R/015/2026"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground">
                Tanggal Mulai Berlaku <span className="text-rose-500">*</span>
              </label>
              <Input
                type="date"
                value={newTanggalMulai}
                onChange={(e) => setNewTanggalMulai(e.target.value)}
                className="mt-1 h-9 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground">Catatan / Alasan Penugasan</label>
            <Input
              value={newCatatan}
              onChange={(e) => setNewCatatan(e.target.value)}
              className="mt-1 h-9 text-xs"
              placeholder="Contoh: Rotasi pejabat berkala tahun anggaran 2026"
            />
          </div>
        </div>
      </FormDialog>

      <FormDialog
        open={isNonUnitDialogOpen}
        onOpenChange={setIsNonUnitDialogOpen}
        title="Penugasan Personil Tim Verifikator"
        description="Tambahkan anggota Tim Verifikator beserta cakupan unit kerja yang diverifikasi berdasarkan SK."
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="outline" size="sm" onClick={() => setIsNonUnitDialogOpen(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={handleSaveNonUnit}>
              Simpan Verifikator
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {nonUnitError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{nonUnitError}</span>
            </div>
          )}

          <div className="rounded-lg border bg-sky-50/70 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/60 px-3 py-2 flex items-center justify-between">
            <span className="text-xs font-medium text-sky-900 dark:text-sky-200">Peran Otoritas</span>
            <Badge className="text-xs bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-800/60">Verifikator</Badge>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-foreground">
              Pilih Pegawai (Unit UPT Remunerasi) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Ketik nama atau NIP pegawai UPT Remunerasi..."
                value={verifPegawaiSearch}
                onChange={(e) => setVerifPegawaiSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
            <div className="max-h-48 overflow-y-auto rounded-lg border divide-y bg-card">
              {verifCandidatePegawai.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground text-[11px]">
                  Tidak ada pegawai aktif unit UPT Remunerasi yang tersedia atau sesuai pencarian.
                </div>
              ) : (
                verifCandidatePegawai.map((p) => {
                  const isSelected = nonUnitPegawaiNip === p.nip
                  const isBlockedUpt = uptNips.has(p.nip)
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setNonUnitPegawaiNip(p.nip)
                        setNonUnitError("")
                      }}
                      className={`p-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected ? "bg-primary/10 border-l-4 border-l-primary" : "hover:bg-muted/50"
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-foreground">{p.nama}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          NIP: {p.nip} • {p.unit}
                        </p>
                      </div>
                      {isBlockedUpt ? (
                        <Badge variant="outline" className="text-[10px] text-amber-700 dark:text-amber-300">
                          Admin UPT Aktif
                        </Badge>
                      ) : isSelected ? (
                        <Badge className="text-[10px] bg-primary text-primary-foreground">Terpilih</Badge>
                      ) : (
                        <span className="text-[11px] text-primary font-medium">Pilih</span>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground">
                Nomor SK <span className="text-rose-500">*</span>
              </label>
              <Input
                value={nonUnitNomorSk}
                onChange={(e) => setNonUnitNomorSk(e.target.value)}
                className="mt-1 h-9 text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground">Tanggal Mulai</label>
              <Input
                type="date"
                value={nonUnitTanggalMulai}
                onChange={(e) => setNonUnitTanggalMulai(e.target.value)}
                className="mt-1 h-9 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground">Cakupan Unit Kerja / Tim</label>
            <Input
              value={nonUnitLingkup}
              onChange={(e) => setNonUnitLingkup(e.target.value)}
              className="mt-1 h-9 text-xs"
              placeholder="Contoh: Tim 1: FTI, FT, FEB"
            />
          </div>
        </div>
      </FormDialog>

      <DetailDrawer
        open={isHistoryDrawerOpen}
        onClose={() => setIsHistoryDrawerOpen(false)}
        title={`Riwayat Penugasan: ${selectedUnitForHistory?.unitNama ?? ""}`}
        subtitle="Catatan rotasi dan histori penetapan pejabat penanggung jawab remunerasi unit."
        size="md"
        empty={!selectedUnitForHistory?.riwayat || selectedUnitForHistory.riwayat.length === 0}
        emptyText="Belum ada riwayat pergantian pejabat tercatat untuk unit ini."
        footer={
          <Button variant="outline" onClick={() => setIsHistoryDrawerOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedUnitForHistory?.riwayat && selectedUnitForHistory.riwayat.length > 0 && (
          <DrawerSection title="Linimasa Rotasi & Penugasan">
            <DrawerTimeline
              items={selectedUnitForHistory.riwayat.map((hist, idx) => ({
                tahap: `${hist.peran}: ${hist.namaLama} → ${hist.namaBaru}`,
                status: idx === 0 ? "berjalan" : "selesai",
                tanggal: hist.tanggalMulai,
                pelaku: `SK ${hist.nomorSk}`,
                catatan: hist.catatan,
              }))}
            />
          </DrawerSection>
        )}
      </DetailDrawer>
    </div>
  )
}

export default function PenugasanUnitPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Penugasan Peran & Pejabat"
        subtitle="Pemetaan pejabat operasional unit kerja, Tim Verifikator universitas, dan Anggota Admin UPT Remunerasi."
      />
      <PenugasanPeranSection />
    </div>
  )
}
