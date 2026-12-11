import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, FileText, RotateCcw, Search } from "lucide-react";
import { putuskan, usePengajuan } from "@/data/store-verifikator";
import { StatusVerifBadge } from "@/components/verifikator/shared";
import { Badge } from "@/components/ui/badge";
import { PageHeading, Panel } from "@/components/pegawai/shared";
import { rupiah } from "@/lib/format";
import { kodeKeLabelPeriode } from "@/lib/periode";
import { verifikatorService } from "@/services/verifikatorService";
import type { PegawaiPengajuan, PengajuanP1 } from "@/types/verifikator";
import { PERSEN_P1, POTONGAN_STATUS } from "@/types/bendahara";

const LABEL_TL = ["TL.1 (0.25%)", "TL.2 (0.5%)", "TL.3 (1%)", "TL.4 (1.5%)", "TL.5 (2%)", "TL.6 (2.5%)"];
const LABEL_PSW = ["PSW.1 (0.25%)", "PSW.2 (0.5%)", "PSW.3 (1%)", "PSW.4 (1.5%)", "PSW.5 (2%)", "PSW.6 (2.5%)"];
const LABEL_CUTI = [
  { key: "sakit", label: "Sakit (1%)" },
  { key: "bersalin12", label: "Bersalin 1-2 (1%)" },
  { key: "bersalin3", label: "Bersalin 3 (2%)" },
  { key: "bersalin4", label: "Bersalin 4+ (3%)" },
  { key: "penting", label: "Penting (3%)" },
  { key: "besar", label: "Besar (1.5%)" },
  { key: "alfa", label: "Alfa (5%)" },
] as const;

function TombolDetail({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-card px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-muted/40"
    >
      <FileText className="h-3.5 w-3.5" />
      Detail
    </button>
  );
}

type RingkasanItem = {
  key: string;
  label: string;
  jumlah: number;
};

type DaftarPeriksaItem = {
  id: string;
  label: string;
  awal?: boolean;
  checked?: boolean;
};

type DetailPengajuan = PengajuanP1 & {
  nomor_pengajuan?: string;
  daftar_periksa?: DaftarPeriksaItem[];
  bisa_memutuskan?: boolean;
  ringkasan_validasi?: RingkasanItem[];
};

const formatPeriode = (periode: string) =>
  /^\d{4}-\d{2}$/.test(periode) ? kodeKeLabelPeriode(periode) : periode;

export function PemeriksaanPengajuanPage() {
  const { id } = useParams<{ id: string }>();
  const list = usePengajuan();
  const [detail, setDetail] = useState<DetailPengajuan | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tab, setTab] = useState<string>("semua");
  const [searchPegawai, setSearchPegawai] = useState("");
  const [lengkap, setLengkap] = useState(false);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [detailPegawai, setDetailPegawai] = useState<PegawaiPengajuan | null>(null);
  const [aksiModal, setAksiModal] = useState<"verifikasi" | "kembalikan" | null>(null);
  const [alasan, setAlasan] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await verifikatorService.getPengajuanDetail(id);
      setDetail(data as DetailPengajuan);
      const initialChecks: Record<string, boolean> = {};
      if (Array.isArray(data?.daftar_periksa)) {
        for (const c of data.daftar_periksa) {
          initialChecks[c.id] = Boolean(c.checked ?? c.awal);
        }
      }
      setChecks(initialChecks);
    } catch {
      setLoadError("Gagal memuat detail pengajuan dari server.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const fallbackSummary = list.find((item) => item.id === id);
  const p = detail ?? fallbackSummary;

  const pegawaiList = useMemo<PegawaiPengajuan[]>(
    () => (Array.isArray(detail?.pegawai) ? detail.pegawai : p?.pegawai ?? []),
    [detail, p],
  );

  const ringkasanValidasi = useMemo<RingkasanItem[]>(() => {
    if (Array.isArray(detail?.ringkasan_validasi) && detail.ringkasan_validasi.length > 0) {
      return detail.ringkasan_validasi;
    }
    return [
      {
        key: "hadir-penuh",
        label: "Hadir Penuh",
        jumlah: pegawaiList.filter(
          (pg) => pg.potKehadiran === "0%" && pg.setelahPotongan > 0,
        ).length,
      },
      {
        key: "potongan-hadir",
        label: "Potongan Kehadiran",
        jumlah: pegawaiList.filter((pg) => pg.potKehadiran !== "0%").length,
      },
      {
        key: "hukdis",
        label: "Hukuman Disiplin",
        jumlah: pegawaiList.filter((pg) => pg.potHukdis !== "0%").length,
      },
      {
        key: "nol",
        label: "P1 Rp 0",
        jumlah: pegawaiList.filter((pg) => pg.setelahPotongan === 0).length,
      },
      {
        key: "non-pns",
        label: "Non-PNS / Kontrak",
        jumlah: pegawaiList.filter((pg) => String(pg.status ?? "").toUpperCase() !== "PNS").length,
      },
    ];
  }, [detail, pegawaiList]);

  const pegawaiFiltered = useMemo(() => {
    const q = searchPegawai.trim().toLowerCase();
    return pegawaiList.filter((pg) => {
      if (tab !== "semua" && !(pg.kategori ?? []).includes(tab as PegawaiPengajuan["kategori"][number])) {
        return false;
      }
      if (q) {
        const match =
          String(pg.nama ?? "").toLowerCase().includes(q) ||
          String(pg.nip ?? "").toLowerCase().includes(q) ||
          String(pg.jabatan ?? "").toLowerCase().includes(q) ||
          String(pg.grade ?? "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [pegawaiList, tab, searchPegawai]);

  if (loading && !p) {
    return (
      <div className="space-y-4">
        <Link
          to="/verifikator/pengajuan"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Pengajuan
        </Link>
        <Panel>
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Memuat rincian pemeriksaan pengajuan P1...
          </p>
        </Panel>
      </div>
    );
  }

  if (!p) {
    return (
      <div className="space-y-4">
        <Link
          to="/verifikator/pengajuan"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Pengajuan
        </Link>
        <Panel>
          <p className="text-sm text-rose-600 dark:text-rose-400">
            {loadError ?? `Pengajuan dengan ID "${id}" tidak ditemukan.`}
          </p>
        </Panel>
      </div>
    );
  }

  const daftarPeriksa = detail?.daftar_periksa ?? [];
  const allChecked =
    daftarPeriksa.length === 0 || daftarPeriksa.every((c) => Boolean(checks[c.id]));
  const bisaMemutuskan =
    detail?.bisa_memutuskan ?? p.status === "Diajukan";

  const handlePutuskan = async () => {
    if (!aksiModal || !p) return;
    setSubmitting(true);
    try {
      await putuskan({
        jenis: "pengajuan",
        id: p.id,
        status: aksiModal === "verifikasi" ? "Diverifikasi" : "Dikembalikan",
        alasan: aksiModal === "kembalikan" ? alasan.trim() : undefined,
      });
      setAksiModal(null);
      setAlasan("");
      await loadDetail();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/verifikator/pengajuan"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Daftar Pengajuan
          </Link>
          {!bisaMemutuskan && p.status !== "Diajukan" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Terverifikasi
            </span>
          )}
        </div>
        <StatusVerifBadge status={p.status} />
      </div>

      <PageHeading
        title={`Pemeriksaan Pengajuan ${detail?.nomor_pengajuan ?? p.id}`}
        desc={`${p.unit} • Periode ${formatPeriode(p.periode)} • Diajukan oleh ${p.bendahara} (${p.waktuDiajukan})`}
      />

      {/* Alert untuk pengajuan yang sudah diverifikasi */}
      {!bisaMemutuskan && p.status !== "Diajukan" && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-4 shadow-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600  dark:text-emerald-400" />
            <div className="flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                  Pengajuan Ini Sudah Diverifikasi
                </h4>
                <Badge variant="outline" className="border-emerald-300 bg-emerald-100 font-semibold text-emerald-800">
                  {p.status}
                </Badge>
              </div>
              {p.riwayat && p.riwayat.length > 0 && (
                <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                  <p className="text-[11px] font-semibold text-foreground">Riwayat Terakhir:</p>
                  {p.riwayat.slice(-2).map((r, i) => (
                    <p key={i} className="mt-0.5 text-xs text-muted-foreground">
                      • {r.judul ? <span className="font-medium text-foreground">{r.judul} — </span> : null}
                      {r.oleh} pada {r.waktu}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {loadError && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {loadError}
        </div>
      )}

      {/* Ringkasan Nominal */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Jumlah Pegawai</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {p.jumlahPegawai} <span className="text-sm font-medium text-muted-foreground">orang</span>
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Remunerasi Gross</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {rupiah(p.totalGross)}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Potongan</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-300">
            {p.totalPotongan > 0 ? `-${rupiah(p.totalPotongan)}` : rupiah(0)}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Setelah Potongan</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
            {rupiah(p.totalSetelah)}
          </p>
        </div>
      </div>

      {/* Ringkasan Validasi Otomatis */}
      <Panel>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Ringkasan Validasi Data Pegawai</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">Klik kartu untuk memfilter tabel</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <button
            type="button"
            onClick={() => setTab("semua")}
            className={`rounded-xl border p-3 text-left transition ${
              tab === "semua"
                ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/40 ring-1 ring-emerald-600"
                : "border-slate-200 dark:border-border bg-white dark:bg-card hover:bg-slate-50 dark:hover:bg-muted/40"
            }`}
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Semua Pegawai</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {pegawaiList.length}
            </p>
          </button>

          {ringkasanValidasi.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setTab(r.key)}
              className={`rounded-xl border p-3 text-left transition ${
                tab === r.key
                  ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/40 ring-1 ring-emerald-600"
                  : "border-slate-200 dark:border-border bg-white dark:bg-card hover:bg-slate-50 dark:hover:bg-muted/40"
              }`}
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{r.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{r.jumlah}</p>
            </button>
          ))}
        </div>
      </Panel>

      {/* Tabel Rincian Per Pegawai */}
      <Panel className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Rincian Per Pegawai</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Menampilkan {pegawaiFiltered.length} dari {pegawaiList.length} pegawai
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <label className="flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            <button
              type="button"
              role="switch"
              aria-checked={lengkap}
              onClick={() => setLengkap((v) => !v)}
              className={`relative h-5 w-9 rounded-full transition-colors ${lengkap ? "bg-primary" : "bg-muted-foreground/30"}`}
            >
              <span
                className={`absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-all dark:bg-card ${lengkap ? "left-[18px]" : "left-0.5"}`}
              />
            </button>
            {lengkap ? "Format lengkap (rincian TL/PSW/cuti)" : "Format ringkas"}
          </label>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchPegawai}
              onChange={(e) => setSearchPegawai(e.target.value)}
              placeholder="Cari nama, NIP, jabatan, grade..."
              className="w-full rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-card py-1.5 pl-9 pr-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {!lengkap ? (
            <table className="w-full min-w-max border-collapse text-left text-sm [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
              <thead className="border-b border-slate-200 dark:border-border bg-slate-50/80 dark:bg-muted/40 text-xs text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5 font-medium">No</th>
                  <th className="px-4 py-2.5 font-medium">Nama &amp; NIP</th>
                  <th className="px-4 py-2.5 font-medium">Gol.</th>
                  <th className="px-4 py-2.5 font-medium">Jabatan</th>
                  <th className="px-4 py-2.5 font-medium">Grade</th>
                  <th className="px-4 py-2.5 text-right font-medium">Hari Kerja</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tidak Hadir</th>
                  <th className="px-4 py-2.5 text-right font-medium">Pot. Kehadiran</th>
                  <th className="px-4 py-2.5 text-right font-medium">Pot. Hukdis</th>
                  <th className="px-4 py-2.5 text-right font-medium">P1 ({PERSEN_P1}%)</th>
                  <th className="px-4 py-2.5 text-right font-bold text-emerald-800 dark:text-emerald-300">Jumlah Bruto</th>
                  <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-border">
                {loading || pegawaiFiltered.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      {loading ? "Memuat rincian pegawai..." : "Tidak ada data pegawai yang cocok dengan filter."}
                    </td>
                  </tr>
                ) : (
                  pegawaiFiltered.map((pg, idx) => (
                    <tr key={pg.nip} className="hover:bg-slate-50/70 dark:hover:bg-muted/40 transition-colors">
                      <td className="px-4 py-3 text-xs tabular-nums text-slate-500 dark:text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{pg.nama}</p>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">{pg.nip}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{pg.gol ?? "-"}</td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-slate-700 dark:text-slate-200" title={pg.jabatan}>
                        {pg.jabatan}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">{pg.grade}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-200">{pg.hariKerja} hari</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-200">{pg.tidakHadir} hari</td>
                      <td className="px-4 py-3 text-right tabular-nums text-amber-700 dark:text-amber-300">{pg.potKehadiran}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-rose-700 dark:text-rose-300">{pg.potHukdis}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-800 dark:text-slate-100">{rupiah(pg.gross)}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {rupiah(pg.setelahPotongan)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <TombolDetail onClick={() => setDetailPegawai(pg)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-max border-collapse text-left text-xs [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
              <thead className="border-b border-slate-200 dark:border-border bg-slate-50/80 dark:bg-muted/40 text-slate-600 dark:text-slate-300">
                <tr>
                  <th rowSpan={2} className="border-r px-2 py-2 font-medium">No</th>
                  <th rowSpan={2} className="border-r px-2 py-2 font-medium">Nama &amp; NIP</th>
                  <th rowSpan={2} className="border-r px-2 py-2 font-medium">Gol.</th>
                  <th rowSpan={2} className="border-r px-2 py-2 font-medium">Grade</th>
                  <th rowSpan={2} className="border-r px-2 py-2 text-center font-medium">Hari Kerja</th>
                  <th rowSpan={2} className="border-r px-2 py-2 font-medium">Remunerasi Grade</th>
                  <th rowSpan={2} className="border-r px-2 py-2 font-medium">P1 ({PERSEN_P1}%)</th>
                  <th colSpan={6} className="border-b border-r bg-amber-500/10 px-2 py-1 text-center font-medium">
                    Pengurangan Karena Keterlambatan (TL.1 s.d TL.6)
                  </th>
                  <th colSpan={6} className="border-b border-r bg-blue-500/10 px-2 py-1 text-center font-medium">
                    Pengurangan Karena Pulang Sebelum Waktunya (PSW.1 s.d PSW.6)
                  </th>
                  <th colSpan={7} className="border-b border-r bg-rose-500/10 px-2 py-1 text-center font-medium">
                    Jenis Ketidakhadiran (Cuti &amp; Alfa)
                  </th>
                  <th rowSpan={2} className="border-r px-2 py-2 text-center font-medium">Jml % Hadir</th>
                  <th rowSpan={2} className="border-r px-2 py-2 font-medium">Pot. Hadir (Rp)</th>
                  <th rowSpan={2} className="border-r px-2 py-2 text-center font-medium">Pot. Hukdis</th>
                  <th rowSpan={2} className="border-r px-2 py-2 text-center font-medium">CPNS ({POTONGAN_STATUS.cpns}%)</th>
                  <th rowSpan={2} className="border-r px-2 py-2 text-center font-medium">CPT-PTNBH ({POTONGAN_STATUS.cpt}%)</th>
                  <th rowSpan={2} className="border-r px-2 py-2 text-center font-medium">Tubel ({POTONGAN_STATUS.tubel}%)</th>
                  <th rowSpan={2} className="border-r px-2 py-2 text-center font-medium">SKP Capaian</th>
                  <th rowSpan={2} className="border-r px-2 py-2 font-medium">Total Pengurangan</th>
                  <th rowSpan={2} className="border-r px-2 py-2 font-bold text-emerald-800 dark:text-emerald-300">Jumlah Bruto</th>
                  <th rowSpan={2} className="px-2 py-2 text-center font-medium">Aksi</th>
                </tr>
                <tr className="border-t text-[10px]">
                  {[...LABEL_TL, ...LABEL_PSW, ...LABEL_CUTI.map((c) => c.label)].map((t) => (
                    <th key={t} className="border-r px-1.5 py-1 text-center font-medium">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-border">
                {loading || pegawaiFiltered.length === 0 ? (
                  <tr>
                    <td colSpan={36} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      {loading ? "Memuat rincian pegawai..." : "Tidak ada data pegawai yang cocok dengan filter."}
                    </td>
                  </tr>
                ) : (
                  pegawaiFiltered.map((pg, idx) => {
                    const pr = pg.presensi;
                    const angka = (n: number | undefined) => (n && n > 0 ? n : "-");
                    return (
                      <tr key={pg.nip} className="hover:bg-slate-50/70 dark:hover:bg-muted/40 transition-colors">
                        <td className="border-r px-2 py-2 text-center text-slate-500 dark:text-slate-400">{idx + 1}</td>
                        <td className="border-r px-2 py-2">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{pg.nama}</p>
                          <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">{pg.nip}</p>
                        </td>
                        <td className="border-r px-2 py-2 text-center">{pg.gol ?? "-"}</td>
                        <td className="border-r px-2 py-2 text-center font-medium">{pg.grade}</td>
                        <td className="border-r px-2 py-2 text-center tabular-nums">{pg.hariKerja}</td>
                        <td className="border-r px-2 py-2 tabular-nums">{rupiah(pg.remGrade ?? pg.nilaiJabatan)}</td>
                        <td className="border-r px-2 py-2 font-medium tabular-nums">{rupiah(pg.p1 ?? pg.gross)}</td>
                        {Array.from({ length: 6 }, (_, i) => (
                          <td key={`tl${i}`} className="border-r px-1.5 py-2 text-center tabular-nums">{angka(pr?.tl?.[i])}</td>
                        ))}
                        {Array.from({ length: 6 }, (_, i) => (
                          <td key={`psw${i}`} className="border-r px-1.5 py-2 text-center tabular-nums">{angka(pr?.psw?.[i])}</td>
                        ))}
                        {LABEL_CUTI.map((c) => (
                          <td key={c.key} className="border-r px-1.5 py-2 text-center tabular-nums">{angka(pr?.[c.key])}</td>
                        ))}
                        <td className="border-r px-2 py-2 text-center font-medium">{pg.potKehadiran}</td>
                        <td className="border-r px-2 py-2 tabular-nums">{rupiah(pg.penguranganHadirRp ?? 0)}</td>
                        <td className="border-r px-2 py-2 text-center">{pg.potHukdis}</td>
                        <td className="border-r px-2 py-2 text-center tabular-nums">{pg.cpnsRp ? rupiah(pg.cpnsRp) : "-"}</td>
                        <td className="border-r px-2 py-2 text-center tabular-nums">{pg.cptRp ? rupiah(pg.cptRp) : "-"}</td>
                        <td className="border-r px-2 py-2 text-center tabular-nums">{pg.tubelRp ? rupiah(pg.tubelRp) : "-"}</td>
                        <td className="border-r px-2 py-2 text-center">{pg.skpCapaian ?? 100}%</td>
                        <td className="border-r px-2 py-2 font-medium tabular-nums text-amber-700 dark:text-amber-400">
                          {rupiah(pg.totalPotonganRp ?? 0)}
                        </td>
                        <td className="border-r px-2 py-2 font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                          {rupiah(pg.setelahPotongan)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <TombolDetail onClick={() => setDetailPegawai(pg)} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </Panel>

      {/* Daftar Periksa & Keputusan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel className={`lg:col-span-2 ${!bisaMemutuskan ? "relative overflow-hidden" : ""}`}>
          {/* Watermark untuk pengajuan yang sudah diverifikasi */}
          {!bisaMemutuskan && p.status !== "Diajukan" && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="rotate-[-15deg] select-none text-6xl font-black uppercase tracking-wider text-emerald-600/10 dark:text-emerald-400 sm:text-8xl">
                Terverifikasi
              </div>
            </div>
          )}
          
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Daftar Periksa Verifikator</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Pastikan seluruh poin berikut telah diperiksa sebelum mengesahkan pengajuan.
          </p>
          <div className="mt-4 space-y-2.5">
            {daftarPeriksa.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Tidak ada daftar periksa tambahan.</p>
            ) : (
              daftarPeriksa.map((item) => {
                const sudahTerverifikasi =
                  !bisaMemutuskan && p.status !== "Diajukan" && p.status !== "Dikembalikan";
                return (
                  <label
                    key={item.id}
                    className={`flex items-start gap-3 rounded-lg border border-slate-200 dark:border-border p-3 ${
                      bisaMemutuskan ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-muted/40" : "cursor-default"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={sudahTerverifikasi || Boolean(checks[item.id])}
                      disabled={!bisaMemutuskan}
                      onChange={(e) =>
                        setChecks((prev) => ({ ...prev, [item.id]: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600 dark:border-border text-blue-600 dark:text-emerald-300 focus:ring-blue-600 disabled:opacity-100"
                    />
                    <span className="text-sm text-slate-700 dark:text-slate-200">{item.label}</span>
                  </label>
                );
              })
            )}
          </div>
        </Panel>

        <Panel>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Keputusan Verifikasi</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sahkan pengajuan jika seluruh data sudah sesuai, atau kembalikan ke Bendahara unit
            beserta catatan perbaikan.
          </p>

          {bisaMemutuskan ? (
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={!allChecked || submitting}
                onClick={() => setAksiModal("verifikasi")}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Sahkan Verifikasi
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setAksiModal("kembalikan")}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                Kembalikan ke Bendahara
              </button>
              {!allChecked && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Centang seluruh daftar periksa terlebih dahulu untuk mengesahkan.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-border border-l-4 border-l-emerald-600 bg-muted/30 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="text-xs font-semibold text-foreground">Status: {p.status}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Pengajuan ini sudah melalui proses verifikasi dan tidak dapat diubah lagi.
                  </p>
                </div>
              </div>
            </div>
          )}

          {p.riwayat && p.riwayat.length > 0 && (
            <div className="mt-6 border-t border-slate-200 dark:border-border pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Riwayat Status
              </h3>
              <ul className="mt-3 space-y-2.5">
                {p.riwayat.map((r, i) => (
                  <li key={i} className="text-xs">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{r.judul}</p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {r.oleh} • {r.waktu}
                    </p>
                    {r.catatan && (
                      <p className="mt-0.5 rounded bg-slate-100 dark:bg-muted px-2 py-1 text-slate-700 dark:text-slate-200">
                        {r.catatan}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>

      {/* Modal Detail Kalkulasi Pegawai */}
      {detailPegawai && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white dark:bg-card p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{detailPegawai.nama}</h3>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {detailPegawai.nip} • Status: {detailPegawai.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailPegawai(null)}
                className="rounded-lg border border-slate-200 dark:border-border px-3 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-muted/40"
              >
                Tutup
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              {/* 1. Dasar Perhitungan */}
              <div className="rounded-xl border border-slate-200 dark:border-border p-4">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Dasar Perhitungan P1
                </h4>
                <dl className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Jabatan / Grade</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {detailPegawai.jabatan} (Grade {detailPegawai.grade})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Nilai Jabatan</dt>
                    <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {rupiah(detailPegawai.nilaiJabatan)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">PIR</dt>
                    <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {rupiah(detailPegawai.pir)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Porsi P1 / Pengali Status</dt>
                    <dd className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {detailPegawai.porsi}% / {detailPegawai.pengali}%
                    </dd>
                  </div>
                </dl>
              </div>

              {/* 2. Rekap Kehadiran (Sumber Presensi Bulanan) */}
              <div className="rounded-xl border border-slate-200 dark:border-border p-4">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Rekap Kehadiran Bulanan
                </h4>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  <div className="rounded-lg bg-slate-50 dark:bg-muted/40 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Hari Kerja</p>
                    <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {detailPegawai.presensiDetail?.hari_kerja ?? detailPegawai.hariKerja} hr
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-muted/40 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Hadir</p>
                    <p className="mt-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      {detailPegawai.presensiDetail?.hadir ?? detailPegawai.hadir ?? Math.max(0, detailPegawai.hariKerja - detailPegawai.tidakHadir)} hr
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-muted/40 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Tidak Hadir</p>
                    <p className="mt-0.5 font-semibold text-rose-700 dark:text-rose-300">
                      {detailPegawai.presensiDetail?.tidak_hadir ?? detailPegawai.tidakHadir} hr
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-muted/40 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Cuti / Izin</p>
                    <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {detailPegawai.presensiDetail?.cuti_izin ?? 0} hr
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-muted/40 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Terlambat (TL)</p>
                    <p className="mt-0.5 font-semibold text-amber-700 dark:text-amber-300">
                      {detailPegawai.presensiDetail?.tl ?? 0}x
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-muted/40 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Pulang Cepat</p>
                    <p className="mt-0.5 font-semibold text-amber-700 dark:text-amber-300">
                      {detailPegawai.presensiDetail?.psw ?? 0}x
                    </p>
                  </div>
                </div>
                {detailPegawai.presensiDetail && (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>Cuti Sakit: <strong>{detailPegawai.presensiDetail.cuti_sakit}</strong> hr</span>
                    <span>Cuti Tahunan: <strong>{detailPegawai.presensiDetail.cuti_tahunan}</strong> hr</span>
                    <span>Izin: <strong>{detailPegawai.presensiDetail.izin}</strong> hr</span>
                    <span>Alfa: <strong>{detailPegawai.presensiDetail.alfa}</strong> hr</span>
                    <span>Tugas Kedinasan: <strong>{detailPegawai.presensiDetail.tugas_kedinasan}</strong> hr</span>
                  </div>
                )}
                {detailPegawai.presensiDetail?.alasan_koreksi && (
                  <p className="mt-2 rounded-lg bg-slate-50 dark:bg-muted/40 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">Koreksi Kepegawaian:</span>{" "}
                    {detailPegawai.presensiDetail.alasan_koreksi}
                  </p>
                )}
              </div>

              {/* 3. Rincian Potongan */}
              <div className="rounded-xl border border-slate-200 dark:border-border p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Rincian Potongan
                  </h4>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Kehadiran: <strong className="text-amber-700 dark:text-amber-300">{detailPegawai.potKehadiran}</strong> • Hukdis:{" "}
                    <strong className="text-rose-700 dark:text-rose-300">{detailPegawai.potHukdis}</strong>
                  </span>
                </div>
                {detailPegawai.potongan && detailPegawai.potongan.length > 0 ? (
                  <div className="divide-y divide-slate-100 dark:divide-border text-xs">
                    {detailPegawai.potongan.map((pot, idx) => (
                      <div key={idx} className="flex items-center justify-between py-1.5">
                        <span className="text-slate-700 dark:text-slate-200">{pot.label}</span>
                        <span className="font-semibold tabular-nums text-rose-700 dark:text-rose-300">
                          - {rupiah(pot.nominal)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-500 dark:text-slate-400">Tidak ada potongan kehadiran maupun hukuman disiplin.</p>
                )}
                {detailPegawai.hukdis_info && (
                  <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50/60 p-3 text-xs dark:border-rose-800/60 dark:bg-rose-950/30">
                    <p className="font-semibold text-rose-800 dark:text-rose-200">
                      Hukuman disiplin {detailPegawai.hukdis_info.tingkat} · SK {detailPegawai.hukdis_info.nomor_sk}
                    </p>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-200">{detailPegawai.hukdis_info.jenis}</p>
                    {detailPegawai.hukdis_info.keterangan && (
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400">{detailPegawai.hukdis_info.keterangan}</p>
                    )}
                    {detailPegawai.hukdis_info.ada_sk && (
                      <button
                        type="button"
                        className="mt-1.5 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        onClick={async () => {
                          try {
                            const blob = await verifikatorService.unduhSkHukumanDisiplin(detailPegawai.hukdis_info!.id);
                            window.open(URL.createObjectURL(blob), "_blank", "noopener,noreferrer");
                          } catch {
                            toast.error("Gagal membuka berkas SK hukuman disiplin.");
                          }
                        }}
                      >
                        <FileText className="size-3.5" /> Lihat SK hukuman
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* 4. Ringkasan P1 */}
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/40 p-4 space-y-1.5">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>P1 Gross</span>
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{rupiah(detailPegawai.gross)}</span>
                </div>
                <div className="flex justify-between text-xs text-rose-700 dark:text-rose-300">
                  <span>Total Potongan</span>
                  <span className="font-semibold tabular-nums">
                    - {rupiah(detailPegawai.totalPotonganRp ?? Math.max(0, detailPegawai.gross - detailPegawai.setelahPotongan))}
                  </span>
                </div>
                <div className="flex justify-between border-t border-emerald-200 dark:border-emerald-800/60 pt-2 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                  <span>P1 Setelah Potongan (Bruto)</span>
                  <span className="tabular-nums">{rupiah(detailPegawai.setelahPotongan)}</span>
                </div>
                {detailPegawai.catatanBendahara && (
                  <p className="pt-1 text-xs text-slate-600 dark:text-slate-300">
                    Catatan: <span className="font-medium text-slate-800 dark:text-slate-100">{detailPegawai.catatanBendahara}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Keputusan */}
      {aksiModal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-card p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {aksiModal === "verifikasi"
                ? "Sahkan Verifikasi Pengajuan P1?"
                : "Kembalikan Pengajuan ke Bendahara?"}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              {aksiModal === "verifikasi"
                ? `Pengajuan ${detail?.nomor_pengajuan ?? p.id} dari ${p.unit} dengan total ${rupiah(
                    p.totalSetelah,
                  )} akan ditandai sebagai Diverifikasi.`
                : "Tuliskan alasan pengembalian agar Bendahara unit dapat melakukan perbaikan."}
            </p>
            {aksiModal === "kembalikan" && (
              <textarea
                rows={3}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: Terdapat ketidaksesuaian jumlah hari tidak hadir pada 2 pegawai..."
                className="mt-3 w-full rounded-lg border border-slate-200 dark:border-border p-2.5 text-sm text-slate-800 dark:text-slate-100 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            )}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setAksiModal(null);
                  setAlasan("");
                }}
                className="rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-card px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-muted/40 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting || (aksiModal === "kembalikan" && alasan.trim().length === 0)}
                onClick={() => void handlePutuskan()}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                  aksiModal === "verifikasi"
                    ? "bg-emerald-700 hover:bg-emerald-800"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {submitting
                  ? "Memproses..."
                  : aksiModal === "verifikasi"
                    ? "Ya, Sahkan Verifikasi"
                    : "Kembalikan Pengajuan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PemeriksaanPengajuanPage;
