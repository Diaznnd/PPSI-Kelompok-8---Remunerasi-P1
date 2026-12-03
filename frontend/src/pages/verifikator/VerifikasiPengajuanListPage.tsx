import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Clock, Eye, FileCheck2, RotateCcw, Search } from "lucide-react";
import { usePengajuan } from "@/data/store-verifikator";
import { FilterSelect, StatusVerifBadge, Tag, TH } from "@/components/verifikator/shared";
import { PageHeading, Panel } from "@/components/pegawai/shared";
import { rupiah } from "@/lib/format";
import { kodeKeLabelPeriode } from "@/lib/periode";

const formatPeriode = (periode: string) =>
  /^\d{4}-\d{2}$/.test(periode) ? kodeKeLabelPeriode(periode) : periode;

export function VerifikasiPengajuanListPage() {
  const list = usePengajuan();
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

  return (
    <div className="space-y-6">
      <PageHeading
        title="Verifikasi Pengajuan P1"
        description="Periksa kelengkapan, kesesuaian nominal, dan validasi perhitungan remunerasi P1 yang diajukan Bendahara unit."
      />

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Pengajuan</span>
            <FileCheck2 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{stats.total}</p>
          <p className="mt-0.5 text-xs text-slate-500">Seluruh pengajuan unit</p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800">Menunggu Verifikasi</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-amber-900">{stats.menunggu}</p>
          <p className="mt-0.5 text-xs text-amber-700">Perlu segera diperiksa</p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-800">Dikembalikan</span>
            <RotateCcw className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-rose-900">{stats.dikembalikan}</p>
          <p className="mt-0.5 text-xs text-rose-700">Menunggu perbaikan unit</p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800">Diverifikasi</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-900">{stats.diverifikasi}</p>
          <p className="mt-0.5 text-xs text-emerald-700">Selesai divalidasi</p>
        </div>
      </div>

      {/* Filter & Pencarian */}
      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1 max-w-sm">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Cari Pengajuan
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nomor pengajuan, unit, atau bendahara..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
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

          <div className="text-xs font-medium text-slate-500">
            Menampilkan <span className="font-semibold text-slate-800">{rows.length}</span> dari{" "}
            <span className="font-semibold text-slate-800">{list.length}</span> pengajuan
          </div>
        </div>
      </Panel>

      {/* Tabel Pengajuan */}
      <Panel padding="p-0" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-left text-sm [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
            <thead className="border-b border-slate-200 bg-slate-50/80">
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
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-500">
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
                    className={
                      benarMenunggu
                        ? "bg-amber-50/20 hover:bg-amber-50/50 transition-colors"
                        : "hover:bg-slate-50/70 transition-colors"
                    }
                  >
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{p.id}</span>
                        {benarMenunggu && (
                          <Tag warna="orange">Baru</Tag>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-800">{p.unit}</td>
                    <td className="px-4 py-3.5 text-slate-600">{formatPeriode(p.periode)}</td>
                    <td className="px-4 py-3.5 text-slate-700">{p.bendahara}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {p.jumlahPegawai} org
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-800">
                      {rupiah(p.totalGross)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-rose-600">
                      {p.totalPotongan > 0 ? `-${rupiah(p.totalPotongan)}` : rupiah(0)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-emerald-700">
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
                            : "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
