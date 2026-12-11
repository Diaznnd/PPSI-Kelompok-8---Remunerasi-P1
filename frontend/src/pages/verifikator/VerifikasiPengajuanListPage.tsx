import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Clock, Eye, FileCheck2, Loader2, RotateCcw, Search } from "lucide-react"
import { usePengajuanState } from "@/data/store-verifikator"
import { FilterSelect, StatusVerifBadge, Tag, TH } from "@/components/verifikator/shared";
import { PageHeading, Panel } from "@/components/pegawai/shared";
import { rupiah } from "@/lib/format";
import { kodeKeLabelPeriode } from "@/lib/periode";

const formatPeriode = (periode: string) =>
  /^\d{4}-\d{2}$/.test(periode) ? kodeKeLabelPeriode(periode) : periode;

export function VerifikasiPengajuanListPage() {
  const { data: list, loading } = usePengajuanState();
  const [unitFilter, setUnitFilter] = useState("semua");
  const [statusFilter, setStatusFilter] = useState("semua");
  const [searchQuery, setSearchQuery] = useState("");

  const unitOptions = useMemo(
    () => Array.from(new Set(list.map((p) => p.unit))),
    [list],
  );

  const stats = useMemo(() => {
    // Gunakan field sudah_diverifikasi dari backend jika tersedia
    const menunggu = list.filter((p) => {
      if ('sudah_diverifikasi' in p) {
        return !p.sudah_diverifikasi && p.status !== "Dikembalikan";
      }
      return p.status === "Diajukan";
    }).length;
    
    const dikembalikan = list.filter((p) => p.status === "Dikembalikan").length;
    
    const diverifikasi = list.filter((p) => {
      // Jika ada field sudah_diverifikasi, gunakan itu
      if ('sudah_diverifikasi' in p) {
        return p.sudah_diverifikasi === true;
      }
      // Fallback ke status
      return p.status === "Diverifikasi" || p.status === "Disetujui" || p.status === "Diteruskan";
    }).length;
    
    return { total: list.length, menunggu, dikembalikan, diverifikasi };
  }, [list]);

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((p) => {
      if (unitFilter !== "semua" && p.unit !== unitFilter) return false;
      if (statusFilter !== "semua" && p.status !== statusFilter) return false;
      if (q) {
        const periodeText = formatPeriode(p.periode).toLowerCase();
        const match =
          p.id.toLowerCase().includes(q) ||
          p.unit.toLowerCase().includes(q) ||
          p.bendahara.toLowerCase().includes(q) ||
          periodeText.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [list, unitFilter, statusFilter, searchQuery]);

  if (loading) {
    return (
      <Panel className="flex flex-col items-center justify-center gap-2.5 py-16 text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-xs font-medium">Memuat daftar pengajuan P1...</p>
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Verifikasi Pengajuan P1"
        desc="Periksa kelengkapan, kesesuaian nominal, dan validasi perhitungan remunerasi P1 yang diajukan Bendahara unit."
      />

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Pengajuan</span>
            <span className="rounded-lg bg-muted p-1.5 text-muted-foreground">
              <FileCheck2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{stats.total}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Seluruh pengajuan unit</p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Menunggu Verifikator</span>
            <span className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-1.5 text-amber-700 dark:text-amber-300">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{stats.menunggu}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Diajukan Bendahara Unit, perlu diperiksa</p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Dikembalikan Verifikator</span>
            <span className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-1.5 text-rose-700 dark:text-rose-300">
              <RotateCcw className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{stats.dikembalikan}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Menunggu perbaikan Bendahara Unit</p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Diverifikasi Verifikator</span>
            <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-1.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{stats.diverifikasi}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Diteruskan ke UPT untuk pengesahan</p>
        </div>
      </div>

      {/* Filter & Pencarian */}
      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1 max-w-sm">
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Cari Pengajuan
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nomor pengajuan, unit, atau bendahara..."
                  className="w-full rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-card py-2 pl-9 pr-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>

            <FilterSelect
              label="Unit Kerja"
              value={unitFilter}
              onChange={setUnitFilter}
              semua="Semua Unit"
              opsi={unitOptions}
              lebar="w-56"
            />
            <FilterSelect
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              semua="Semua Status"
              opsi={["Diajukan", "Dikembalikan", "Diverifikasi", "Disetujui"]}
            />
          </div>

          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Menampilkan <span className="font-semibold text-slate-800 dark:text-slate-100">{rows.length}</span> dari{" "}
            <span className="font-semibold text-slate-800 dark:text-slate-100">{list.length}</span> pengajuan
          </div>
        </div>
      </Panel>

      {/* Tabel Pengajuan */}
      <Panel className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-left text-sm [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
            <thead className="border-b border-slate-200 dark:border-border bg-slate-50/80 dark:bg-muted/40">
              <tr>
                <TH>No. Pengajuan</TH>
                <TH>Unit Kerja</TH>
                <TH>Periode</TH>
                <TH>Bendahara Pengaju</TH>
                <th className="px-4 py-3 text-right font-medium">Pegawai</th>
                <th className="px-4 py-3 text-right font-medium">Total Gross</th>
                <th className="px-4 py-3 text-right font-medium">Potongan</th>
                <th className="px-4 py-3 text-right font-medium">Setelah Potongan</th>
                <TH>Status</TH>
                <th className="px-4 py-3 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-border">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Tidak ada pengajuan P1 yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                rows.map((p) => {
                  // Tentukan apakah benar-benar menunggu verifikasi berdasarkan riwayat status
                  const benarMenunggu = ('sudah_diverifikasi' in p) 
                    ? !p.sudah_diverifikasi && p.status !== "Dikembalikan"
                    : p.status === "Diajukan";

                  return (
                  <tr
                    key={p.id}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-2">
                        <span>{p.id}</span>
                        {benarMenunggu && (
                          <Tag warna="orange">Baru</Tag>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-800 dark:text-slate-100">{p.unit}</td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{formatPeriode(p.periode)}</td>
                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-200">{p.bendahara}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-700 dark:text-slate-200">
                      {p.jumlahPegawai} org
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-800 dark:text-slate-100">
                      {rupiah(p.totalGross)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                      {p.totalPotongan > 0 ? `-${rupiah(p.totalPotongan)}` : rupiah(0)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {rupiah(p.totalSetelah)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusVerifBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        to={`/verifikator/pengajuan/${encodeURIComponent(p.id)}`}
                        className={
                          benarMenunggu
                            ? "inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800"
                            : "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-card px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-muted/40"
                        }
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {benarMenunggu ? "Periksa" : "Detail"}
                      </Link>
                    </td>
                  </tr>
                )})
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export default VerifikasiPengajuanListPage;
