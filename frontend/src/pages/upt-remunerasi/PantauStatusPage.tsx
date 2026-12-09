import { useState, useMemo, useEffect } from "react"
import { ArrowRight, History, Info } from "lucide-react"
import {
  PageHeader,
  StatusBadge,
  Stepper,
  DetailDrawer,
  DrawerSection,
  DrawerSummaryCard,
  DrawerTimeline,
  Button,
  WarningBanner,
  RupiahText,
  type ColumnDef,
  DataTable,
} from "./components"
import {
  type UPTPengajuan,
  type UsulanJabatanDetailItem,
} from "@/types/upt"
import { uptRemunerasiService } from "@/services/uptRemunerasiService"
import { Badge } from "@/components/ui/badge"
import { buatDaftarPeriode, kodeKeLabelPeriode } from "@/lib/periode"

type MonitoringRow = UPTPengajuan & {
  terakhirDiperbarui?: string
  riwayat?: Array<{
    aksi?: string
    oleh?: string
    waktu?: string
    catatan?: string | null
  }>
}

function getStepIndex(status?: string | null): number {
  const s = (status || "").toLowerCase()
  switch (s) {
    case "amprah_tersedia":
    case "selesai":
    case "disetujui":
      return 4
    case "netto_ditetapkan":
    case "disahkan":
      return 3
    case "terverifikasi":
    case "diverifikasi":
      return 2
    case "diajukan":
    case "dikembalikan":
      return 1
    default:
      return 0
  }
}

export default function PantauStatusUPTPage() {
  const [activeTab, setActiveTab] = useState<"pengajuan" | "jabatan">("pengajuan")
  const [periodeFilter, setPeriodeFilter] = useState("semua")
  const [unitFilter, setUnitFilter] = useState("semua")
  const [statusFilter, setStatusFilter] = useState("semua")

  const periodeUPT = useMemo(() => buatDaftarPeriode(12), [])

  const [pengajuanList, setPengajuanList] = useState<MonitoringRow[]>([])
  const [usulanList, setUsulanList] = useState<UsulanJabatanDetailItem[]>([])

  const [selectedPengajuan, setSelectedPengajuan] = useState<MonitoringRow | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)

  const [selectedUsulan, setSelectedUsulan] = useState<UsulanJabatanDetailItem | null>(null)
  const [isUsulanDrawerOpen, setIsUsulanDrawerOpen] = useState(false)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [monitoringRes, usulanRes] = await Promise.all([
          uptRemunerasiService.getMonitoringStatus(periodeFilter),
          uptRemunerasiService.getPenetapanJabatanList(),
        ])
        const rawMonitoring = Array.isArray(monitoringRes?.monitoring)
          ? monitoringRes.monitoring
          : Array.isArray(monitoringRes?.data)
          ? monitoringRes.data
          : []

        const mappedMonitoring: MonitoringRow[] = rawMonitoring.map((item: any) => ({
          id: String(item.id ?? item.pengajuan_id ?? `UNIT-${item.unit_id ?? ""}`),
          unit: item.unit ?? "-",
          periode: kodeKeLabelPeriode(String(item.periode ?? "")),
          bendahara: item.bendahara ?? "Belum Ditugaskan",
          pegawai: Number(item.jumlah_pegawai ?? item.pegawai ?? 0),
          total: Number(item.total_bruto ?? item.total ?? 0),
          netto: Number(item.total_netto ?? item.netto ?? 0),
          status: item.status ?? "belum_mengajukan",
          diajukanPada: item.diajukanPada ?? undefined,
          terakhirDiperbarui: item.terakhir_diperbarui ?? item.diajukanPada ?? "Belum diajukan",
          catatan: item.catatan ?? undefined,
          diverifikasiOleh: item.diverifikasiOleh ?? undefined,
          ditetapkanOleh: item.ditetapkanOleh ?? undefined,
          riwayat: Array.isArray(item.riwayat) ? item.riwayat : [],
        }))
        setPengajuanList(mappedMonitoring)

        const rawUsulan = Array.isArray(usulanRes?.data)
          ? usulanRes.data
          : Array.isArray(usulanRes)
          ? usulanRes
          : []

        const mappedUsulan: UsulanJabatanDetailItem[] = rawUsulan.map((u: any) => {
          const jLama = typeof u.jabatan_lama === "object" ? u.jabatan_lama?.nama : u.jabatan_lama
          const gLama = typeof u.jabatan_lama === "object" ? u.jabatan_lama?.grade : "-"
          const jBaru = typeof u.jabatan_baru === "object" ? u.jabatan_baru?.nama : u.jabatan_baru
          const gBaru = typeof u.jabatan_baru === "object" ? u.jabatan_baru?.grade : (u.grade_baru ?? "-")
          return {
            id: u.nomor_usulan || String(u.id),
            nip: u.nip || u.NIP || "-",
            pegawai: u.nama || u.pegawai?.nama || u.nip || "-",
            unit: u.unit || u.unit_nama || "-",
            lama: jLama && jLama !== "-" ? `${jLama} (${gLama})` : "-",
            baru: jBaru ? `${jBaru} (${gBaru})` : "-",
            mulai: u.tanggal_berlaku || "-",
            status: u.status,
            diajukanOleh: u.diajukan_oleh || "Bidang Kepegawaian",
            tanggalPengajuan: u.diajukan_pada || "-",
            sk: "-",
            jenisPerubahan: (u.jenis_perubahan || "-").replace(/_/g, " "),
          } as UsulanJabatanDetailItem
        })
        setUsulanList(mappedUsulan)
      } catch (err) {
        console.error("Gagal memuat monitoring:", err)
      }
    }
    fetchData()
  }, [periodeFilter])

  const filteredPengajuan = useMemo(() => {
    return pengajuanList.filter((item) => {
      const matchPeriode = periodeFilter === "semua" || item.periode === periodeFilter
      const matchUnit = unitFilter === "semua" || item.unit === unitFilter
      const stLower = String(item.status || "").toLowerCase()
      const matchStatus =
        statusFilter === "semua" ||
        stLower === statusFilter ||
        (statusFilter === "terverifikasi" && stLower === "diverifikasi") ||
        (statusFilter === "diverifikasi" && stLower === "terverifikasi") ||
        (statusFilter === "amprah_tersedia" && ["selesai", "disetujui", "disahkan", "netto_ditetapkan"].includes(stLower))
      return matchPeriode && matchUnit && matchStatus
    })
  }, [pengajuanList, periodeFilter, unitFilter, statusFilter])

  const filteredUsulan = useMemo(() => {
    return usulanList.filter((item) => {
      const matchUnit = unitFilter === "semua" || item.unit === unitFilter
      const matchStatus =
        statusFilter === "semua" ||
        item.status === statusFilter ||
        (statusFilter === "terverifikasi" && item.status === "diverifikasi")
      return matchUnit && matchStatus
    })
  }, [usulanList, unitFilter, statusFilter])

  const activePengajuan = selectedPengajuan ?? filteredPengajuan[0] ?? null
  const stepIdx = getStepIndex(activePengajuan?.status)

  const pengajuanColumns: ColumnDef<MonitoringRow>[] = [
    {
      header: "Unit Kerja",
      cell: (item) => (
        <div>
          <p className="font-semibold text-sm text-foreground">{item.unit}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{item.id}</p>
        </div>
      ),
    },
    {
      header: "Periode",
      accessorKey: "periode",
      className: "text-xs whitespace-nowrap",
    },
    {
      header: "Status",
      cell: (item) => <StatusBadge status={item.status} />,
      className: "w-44",
    },
    {
      header: "Terakhir Diperbarui",
      cell: (item) => (
        <span className="text-xs text-muted-foreground">
          {item.terakhirDiperbarui || (item.diajukanPada ? item.diajukanPada : "Belum diajukan")}
        </span>
      ),
    },
    {
      header: "Aksi",
      cell: (item) => (
        <Button
          variant="outline"
          size="sm"
          className="h-8 text-xs gap-1.5"
          onClick={() => {
            setSelectedPengajuan(item)
            setIsDrawerOpen(true)
          }}
        >
          <History className="size-3.5" /> Lihat Riwayat
        </Button>
      ),
      className: "w-36 text-right",
    },
  ]

  const usulanColumns: ColumnDef<UsulanJabatanDetailItem>[] = [
    {
      header: "Nama & NIP",
      cell: (item) => (
        <div>
          <p className="font-semibold text-sm text-foreground">{item.pegawai}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{item.nip}</p>
        </div>
      ),
    },
    {
      header: "Unit",
      accessorKey: "unit",
      className: "text-xs text-muted-foreground",
    },
    {
      header: "Jabatan Lama → Baru",
      cell: (item) => (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">{item.lama}</span>
          <ArrowRight className="size-3.5 text-muted-foreground" />
          <span className="font-semibold text-foreground">{item.baru}</span>
        </div>
      ),
    },
    {
      header: "Jenis",
      cell: (item) => (
        <Badge variant="outline" className="text-[10px] capitalize">
          {item.jenisPerubahan}
        </Badge>
      ),
    },
    {
      header: "Status",
      cell: (item) => <StatusBadge status={item.status} />,
    },
    {
      header: "Terakhir Diperbarui",
      accessorKey: "tanggalPengajuan",
      className: "text-xs text-muted-foreground",
    },
    {
      header: "Linimasa",
      cell: (item) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs text-primary gap-1"
          onClick={() => {
            setSelectedUsulan(item)
            setIsUsulanDrawerOpen(true)
          }}
        >
          <History className="size-3.5" /> Detail
        </Button>
      ),
    },
  ]

  const timelineRounds = useMemo(() => {
    if (!selectedPengajuan) return []
    const riwayatBackend = selectedPengajuan.riwayat ?? []

    if (riwayatBackend.length > 0) {
      return [
        {
          judul: "Riwayat Status Pengajuan",
          steps: riwayatBackend.map((r) => ({
            tahap: String(r.aksi || "-").replace(/_/g, " "),
            tanggal: r.waktu || "-",
            jam: "-",
            pelaku: r.oleh || "Sistem",
            catatan: r.catatan || "Perubahan status tercatat di sistem.",
            done: true,
          })),
        },
      ]
    }

    const idx = getStepIndex(selectedPengajuan.status)
    return [
      {
        judul: "Tahapan Pengajuan",
        steps: [
          {
            tahap: "Diajukan",
            tanggal: selectedPengajuan.diajukanPada || "-",
            jam: "-",
            pelaku: selectedPengajuan.bendahara || "Bendahara Unit",
            catatan:
              idx >= 1
                ? "Pengajuan dikirim oleh Bendahara unit."
                : "Belum diajukan oleh Bendahara unit.",
            done: idx >= 1,
          },
          {
            tahap: "Diverifikasi",
            tanggal: idx >= 2 ? selectedPengajuan.terakhirDiperbarui || "-" : "-",
            jam: "-",
            pelaku: selectedPengajuan.diverifikasiOleh || "Verifikator Universitas",
            catatan:
              idx >= 2
                ? "Pemeriksaan kelengkapan dokumen selesai."
                : "Menunggu proses verifikasi.",
            done: idx >= 2,
          },
          {
            tahap: "Disahkan (P1 Bruto)",
            tanggal: idx >= 3 ? selectedPengajuan.terakhirDiperbarui || "-" : "-",
            jam: "-",
            pelaku: selectedPengajuan.ditetapkanOleh || "UPT Remunerasi",
            catatan:
              idx >= 3
                ? "P1 Bruto disahkan dan siap diterbitkan ke Amprah."
                : "Menunggu pengesahan P1 Bruto oleh UPT Remunerasi.",
            done: idx >= 3,
          },
          {
            tahap: "Amprah Bruto Terbit",
            tanggal: idx >= 4 ? selectedPengajuan.terakhirDiperbarui || "-" : "-",
            jam: "-",
            pelaku: "UPT Remunerasi",
            catatan:
              idx >= 4
                ? "Dokumen Amprah Bruto dan slip P1 pegawai telah terbit."
                : "Belum diterbitkan.",
            done: idx >= 4,
          },
        ],
      },
    ]
  }, [selectedPengajuan])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pantau Status Pengajuan"
        subtitle="Pemantauan progres pengajuan P1 unit dan perubahan jabatan/grade secara menyeluruh (hanya-baca)."
      />

      <div className="flex border-b">
        <button
          onClick={() => {
            setActiveTab("pengajuan")
            setStatusFilter("semua")
          }}
          className={`border-b-2 px-6 py-3 text-sm font-semibold transition-colors ${
            activeTab === "pengajuan"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Pengajuan P1 ({filteredPengajuan.length})
        </button>
        <button
          onClick={() => {
            setActiveTab("jabatan")
            setStatusFilter("semua")
          }}
          className={`border-b-2 px-6 py-3 text-sm font-semibold transition-colors ${
            activeTab === "jabatan"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Perubahan Jabatan/Grade ({filteredUsulan.length})
        </button>
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={periodeFilter}
            onChange={(e) => setPeriodeFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Periode</option>
            {periodeUPT.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Unit Kerja</option>
            {Array.from(
              new Set(
                pengajuanList
                  .map((p) => p.unit)
                  .concat(usulanList.map((u) => u.unit))
                  .filter(Boolean),
              ),
            ).map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="semua">Semua Status</option>
            {activeTab === "pengajuan" ? (
              <>
                <option value="belum_mengajukan">Belum Mengajukan</option>
                <option value="draft">Draft</option>
                <option value="diajukan">Menunggu Verifikasi</option>
                <option value="dikembalikan">Dikembalikan</option>
                <option value="diverifikasi">Diverifikasi</option>
                <option value="amprah_tersedia">Amprah Bruto Terbit</option>
              </>
            ) : (
              <>
                <option value="menunggu_pj">Menunggu PJ Unit</option>
                <option value="menunggu_kepegawaian_tujuan">Menunggu Unit Tujuan</option>
                <option value="ditetapkan">Ditetapkan</option>
                <option value="ditolak_pj">Ditolak PJ Unit</option>
              </>
            )}
          </select>
        </div>
      </div>

      {activeTab === "pengajuan" ? (
        <div className="space-y-4">
          {activePengajuan && (
            <div className="rounded-xl border bg-card p-4">
              <p className="text-xs font-semibold text-muted-foreground mb-2">
                Tahapan Pengajuan Terpilih:{" "}
                <span className="text-foreground">
                  {activePengajuan.unit} ({activePengajuan.id})
                </span>
              </p>
              <Stepper
                steps={["Diajukan", "Diverifikasi", "Disahkan (Bruto)", "Amprah Bruto Terbit"]}
                currentStep={stepIdx}
              />
            </div>
          )}

          <DataTable
            columns={pengajuanColumns}
            data={filteredPengajuan}
            emptyText="Belum ada pengajuan pada periode ini."
          />
        </div>
      ) : (
        <DataTable
          columns={usulanColumns}
          data={filteredUsulan}
          emptyText="Belum ada pengajuan pada periode ini."
        />
      )}

      <DetailDrawer
        open={isDrawerOpen && !!selectedPengajuan}
        onClose={() => setIsDrawerOpen(false)}
        title={selectedPengajuan ? `Riwayat Pengajuan ${selectedPengajuan.id}` : "Riwayat Pengajuan"}
        subtitle={selectedPengajuan ? `${selectedPengajuan.unit} • ${selectedPengajuan.periode}` : ""}
        size="md"
        footer={
          <Button variant="outline" onClick={() => setIsDrawerOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedPengajuan && (
          <>
            <DrawerSummaryCard
              items={[
                { label: "Nomor Pengajuan", value: selectedPengajuan.id, mono: true },
                { label: "Unit Kerja", value: selectedPengajuan.unit },
                { label: "Periode", value: selectedPengajuan.periode },
                { label: "Jumlah Pegawai", value: `${selectedPengajuan.pegawai} orang` },
              ]}
              totalLabel="Total Bruto"
              totalValue={
                <RupiahText value={selectedPengajuan.total} className="font-semibold text-emerald-700" />
              }
            />

            {selectedPengajuan.catatan && (
              <WarningBanner variant="info" title="Catatan / Alasan Pengembalian">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>{selectedPengajuan.catatan}</span>
                </div>
              </WarningBanner>
            )}
          </>
        )}

        {[...timelineRounds].reverse().map((round, revIdx) => {
          const putaranKe = timelineRounds.length - revIdx
          const isLatest = revIdx === 0
          return (
            <DrawerSection
              key={round.judul}
              title={round.judul}
              badge={`Putaran ${putaranKe}`}
              collapsible={timelineRounds.length > 1 && !isLatest}
              defaultOpen={isLatest}
            >
              <DrawerTimeline
                items={round.steps.map((st, idx) => {
                  const prevDone = idx === 0 ? true : round.steps[idx - 1].done
                  return {
                    tahap: st.tahap,
                    status: st.done ? "selesai" : prevDone ? "berjalan" : "belum",
                    tanggal: st.done ? st.tanggal : "-",
                    jam: st.done && st.jam !== "-" ? st.jam : undefined,
                    pelaku: st.pelaku,
                    catatan: st.catatan,
                  }
                })}
              />
            </DrawerSection>
          )
        })}
      </DetailDrawer>

      <DetailDrawer
        open={isUsulanDrawerOpen}
        onClose={() => setIsUsulanDrawerOpen(false)}
        title={`Linimasa Usulan ${selectedUsulan?.id ?? ""}`}
        subtitle={selectedUsulan ? `${selectedUsulan.pegawai} • ${selectedUsulan.unit}` : undefined}
        size="md"
        footer={
          <Button variant="outline" onClick={() => setIsUsulanDrawerOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedUsulan && (
          <>
            <DrawerSummaryCard
              items={[
                {
                  label: "Perubahan Jabatan/Grade",
                  value: `${selectedUsulan.lama} → ${selectedUsulan.baru}`,
                  fullWidth: true,
                },
                {
                  label: "Jenis Perubahan",
                  value: <span className="capitalize">{selectedUsulan.jenisPerubahan}</span>,
                },
                { label: "Berlaku Mulai", value: selectedUsulan.mulai },
              ]}
            />
            <DrawerSection title="Linimasa Penetapan">
              <DrawerTimeline
                items={[
                  {
                    tahap: "Diajukan",
                    status: "selesai",
                    pelaku: selectedUsulan.diajukanOleh,
                    tanggal: selectedUsulan.tanggalPengajuan,
                  },
                  {
                    tahap: "Persetujuan PJ Unit",
                    status:
                      ["ditetapkan", "menunggu_kepegawaian_tujuan"].includes(String(selectedUsulan.status || "").toLowerCase())
                        ? "selesai"
                        : "berjalan",
                    pelaku: "Penanggung Jawab Unit",
                    tanggal: selectedUsulan.tanggalSK || "-",
                  },
                  {
                    tahap: "Ditetapkan ke Master Pegawai",
                    status:
                      String(selectedUsulan.status || "").toLowerCase() === "ditetapkan"
                        ? "selesai"
                        : String(selectedUsulan.status || "").toLowerCase() === "menunggu_kepegawaian_tujuan"
                        ? "berjalan"
                        : "belum",
                    pelaku: "Sistem / Unit Tujuan",
                    tanggal: String(selectedUsulan.status || "").toLowerCase() === "ditetapkan" ? selectedUsulan.mulai : "-",
                  },
                ]}
              />
            </DrawerSection>
          </>
        )}
      </DetailDrawer>
    </div>
  )
}
