import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, FileText, RotateCcw, Search } from "lucide-react";
import { putuskan, usePengajuan } from "@/data/store-verifikator";
import { StatusVerifBadge, TH } from "@/components/verifikator/shared";
import { PageHeading, Panel } from "@/components/pegawai/shared";
import { rupiah } from "@/lib/format";
import { kodeKeLabelPeriode } from "@/lib/periode";
import { verifikatorService } from "@/services/verifikatorService";
import type { PegawaiPengajuan, PengajuanVerifikasi } from "@/types/verifikator";

type RingkasanItem = {
  key: string;
  label: string;
  jumlah: number;
};

type DetailPengajuan = PengajuanVerifikasi & {
  nomor_pengajuan?: string;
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
          initialChecks[c.id] = Boolean(c.checked);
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
        jumlah: pegawaiList.filter((pg) => (pg.kategori ?? []).includes("non-pns")).length,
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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Pengajuan
        </Link>
        <Panel>
          <p className="py-10 text-center text-sm text-slate-500">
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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Pengajuan
        </Link>
        <Panel>
          <p className="text-sm text-rose-600">
            {loadError ?? `Pengajuan dengan ID "${id}" tidak ditemukan.`}
          </p>
        </Panel>
      </div>
    );
  }

  const daftarPeriksa = p.daftar_periksa ?? [];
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
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Daftar Pengajuan
          </Link>
          {!bisaMemutuskan && p.status !== "Diajukan" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-emerald-600 bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Terverifikasi
            </span>
          )}
        </div>
        <StatusVerifBadge status={p.status} />
      </div>

      <PageHeading
        title={`Pemeriksaan Pengajuan ${p.nomor_pengajuan ?? p.id}`}
        description={`${p.unit} • Periode ${formatPeriode(p.periode)} • Diajukan oleh ${p.bendahara} (${p.waktuDiajukan})`}
      />

      {/* Alert untuk pengajuan yang sudah diverifikasi */}
      {!bisaMemutuskan && p.status !== "Diajukan" && (
        <div className="rounded-lg border border-border border-l-4 border-l-emerald-600 bg-card px-5 py-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div className="flex-1 space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Pengajuan Ini Sudah Diverifikasi
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Pengajuan ini telah melalui proses verifikasi dengan status{" "}
                  <strong className="text-foreground">{p.status}</strong>. Data ditampilkan untuk keperluan pemantauan dan audit.
                </p>
              </div>
              {p.riwayat && p.riwayat.length > 0 && (
                <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                  <p className="text-[11px] font-semibold text-foreground">Riwayat Terakhir:</p>
                  {p.riwayat.slice(-2).map((r, i) => (
                    <p key={i} className="mt-0.5 text-xs text-muted-foreground">
                      • {r.aksi ? <span className="font-medium text-foreground">{r.aksi} — </span> : null}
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
        <div className="rounded-lg border border-rose-200 bg-rose-50/60 px-4 py-3 text-xs text-rose-800">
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
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-rose-700">
            {p.totalPotongan > 0 ? `-${rupiah(p.totalPotongan)}` : rupiah(0)}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Setelah Potongan</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
            {rupiah(p.totalSetelah)}
          </p>
        </div>
      </div>

      {/* Ringkasan Validasi Otomatis */}
      <Panel>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Ringkasan Validasi Data Pegawai</h2>
          <span className="text-xs text-slate-500">Klik kartu untuk memfilter tabel</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <button
            type="button"
            onClick={() => setTab("semua")}
            className={`rounded-xl border p-3 text-left transition ${
              tab === "semua"
                ? "border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600"
                : "border-slate-200 bg-white hover:bg-slate-50"
            }`}
          >
            <p className="text-xs font-medium text-slate-500">Semua Pegawai</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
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
                  ? "border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <p className="text-xs font-medium text-slate-500">{r.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{r.jumlah}</p>
            </button>
          ))}
        </div>
      </Panel>

      {/* Tabel Rincian Per Pegawai */}
      <Panel padding="p-0" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Rincian Per Pegawai</h2>
            <p className="text-xs text-slate-500">
              Menampilkan {pegawaiFiltered.length} dari {pegawaiList.length} pegawai
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchPegawai}
              onChange={(e) => setSearchPegawai(e.target.value)}
              placeholder="Cari nama, NIP, jabatan, grade..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-left text-sm [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
            <thead className="border-b border-slate-200 bg-slate-50/80">
              <tr>
                <TH>No</TH>
                <TH>Pegawai</TH>
                <TH>Golongan</TH>
                <TH>Jabatan</TH>
                <TH>Grade</TH>
                <th className="px-4 py-3 text-right font-medium">Hari Kerja</th>
                <th className="px-4 py-3 text-right font-medium">Tidak Hadir</th>
                <th className="px-4 py-3 text-right font-medium">Pot. Hadir</th>
                <th className="px-4 py-3 text-right font-medium">Pot. Hukdis</th>
                <th className="px-4 py-3 text-right font-medium">P1 Gross</th>
                <th className="px-4 py-3 text-right font-medium">Setelah Potongan</th>
                <th className="px-4 py-3 text-right font-medium">Kalkulasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-500">
                    Memuat rincian pegawai...
                  </td>
                </tr>
              ) : pegawaiFiltered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-500">
                    Tidak ada data pegawai yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                pegawaiFiltered.map((pg, idx) => (
                  <tr key={pg.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{pg.nama}</p>
                      <p className="font-mono text-xs text-slate-500">{pg.nip}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{pg.gol}</td>
                    <td className="px-4 py-3 text-slate-700">{pg.jabatan}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{pg.grade}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {pg.hariKerja} hari
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {pg.tidakHadir} hari
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-amber-700">
                      {pg.potKehadiran}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-rose-700">
                      {pg.potHukdis}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-800">
                      {rupiah(pg.gross)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                      {rupiah(pg.setelahPotongan)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailPegawai(pg)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Detail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Daftar Periksa & Keputusan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel className={`lg:col-span-2 ${!bisaMemutuskan ? "relative overflow-hidden" : ""}`}>
          {/* Watermark untuk pengajuan yang sudah diverifikasi */}
          {!bisaMemutuskan && p.status !== "Diajukan" && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="rotate-[-15deg] select-none text-6xl font-black uppercase tracking-wider text-emerald-600/10 sm:text-8xl">
                Terverifikasi
              </div>
            </div>
          )}
          
          <h2 className="text-sm font-bold text-slate-900">Daftar Periksa Verifikator</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Pastikan seluruh poin berikut telah diperiksa sebelum mengesahkan pengajuan.
          </p>
          <div className="mt-4 space-y-2.5">
            {daftarPeriksa.length === 0 ? (
              <p className="text-xs text-slate-500">Tidak ada daftar periksa tambahan.</p>
            ) : (
              daftarPeriksa.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(checks[item.id])}
                    disabled={!bisaMemutuskan}
                    onChange={(e) =>
                      setChecks((prev) => ({ ...prev, [item.id]: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span className="text-sm text-slate-700">{item.label}</span>
                </label>
              ))
            )}
          </div>
        </Panel>

        <Panel>
          <h2 className="text-sm font-bold text-slate-900">Keputusan Verifikasi</h2>
          <p className="mt-1 text-xs text-slate-500">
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
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                Kembalikan ke Bendahara
              </button>
              {!allChecked && (
                <p className="text-xs text-amber-700">
                  Centang seluruh daftar periksa terlebih dahulu untuk mengesahkan.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-border border-l-4 border-l-emerald-600 bg-muted/30 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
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
            <div className="mt-6 border-t border-slate-200 pt-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Riwayat Status
              </h3>
              <ul className="mt-3 space-y-2.5">
                {p.riwayat.map((r, i) => (
                  <li key={i} className="text-xs">
                    <p className="font-semibold text-slate-800">{r.aksi}</p>
                    <p className="text-slate-500">
                      {r.oleh} • {r.waktu}
                    </p>
                    {r.catatan && (
                      <p className="mt-0.5 rounded bg-slate-100 px-2 py-1 text-slate-700">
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
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{detailPegawai.nama}</h3>
                <p className="font-mono text-xs text-slate-500">
                  {detailPegawai.nip} • Status: {detailPegawai.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailPegawai(null)}
                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              {/* 1. Dasar Perhitungan */}
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Dasar Perhitungan P1
                </h4>
                <dl className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs text-slate-500">Jabatan / Grade</dt>
                    <dd className="font-medium text-slate-900">
                      {detailPegawai.jabatan} (Grade {detailPegawai.grade})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Nilai Jabatan</dt>
                    <dd className="font-medium tabular-nums text-slate-900">
                      {rupiah(detailPegawai.nilaiJabatan)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">PIR</dt>
                    <dd className="font-medium tabular-nums text-slate-900">
                      {rupiah(detailPegawai.pir)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Porsi P1 / Pengali Status</dt>
                    <dd className="font-medium tabular-nums text-slate-900">
                      {detailPegawai.porsi}% / {detailPegawai.pengali}%
                    </dd>
                  </div>
                </dl>
              </div>

              {/* 2. Rekap Kehadiran (Sumber Presensi Bulanan) */}
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Rekap Kehadiran Bulanan
                </h4>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">Hari Kerja</p>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {detailPegawai.presensiDetail?.hari_kerja ?? detailPegawai.hariKerja} hr
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">Hadir</p>
                    <p className="mt-0.5 font-semibold text-emerald-700">
                      {detailPegawai.presensiDetail?.hadir ?? detailPegawai.hadir ?? Math.max(0, detailPegawai.hariKerja - detailPegawai.tidakHadir)} hr
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">Tidak Hadir</p>
                    <p className="mt-0.5 font-semibold text-rose-700">
                      {detailPegawai.presensiDetail?.tidak_hadir ?? detailPegawai.tidakHadir} hr
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">Cuti / Izin</p>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {detailPegawai.presensiDetail?.cuti_izin ?? 0} hr
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">Terlambat (TL)</p>
                    <p className="mt-0.5 font-semibold text-amber-700">
                      {detailPegawai.presensiDetail?.tl ?? 0}x
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">Pulang Cepat</p>
                    <p className="mt-0.5 font-semibold text-amber-700">
                      {detailPegawai.presensiDetail?.psw ?? 0}x
                    </p>
                  </div>
                </div>
                {detailPegawai.presensiDetail && (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>Cuti Sakit: <strong>{detailPegawai.presensiDetail.cuti_sakit}</strong> hr</span>
                    <span>Cuti Tahunan: <strong>{detailPegawai.presensiDetail.cuti_tahunan}</strong> hr</span>
                    <span>Izin: <strong>{detailPegawai.presensiDetail.izin}</strong> hr</span>
                    <span>Alfa: <strong>{detailPegawai.presensiDetail.alfa}</strong> hr</span>
                    <span>Tugas Kedinasan: <strong>{detailPegawai.presensiDetail.tugas_kedinasan}</strong> hr</span>
                  </div>
                )}
                {detailPegawai.presensiDetail?.alasan_koreksi && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                    <span className="font-semibold">Koreksi Kepegawaian:</span>{" "}
                    {detailPegawai.presensiDetail.alasan_koreksi}
                  </p>
                )}
              </div>

              {/* 3. Rincian Potongan */}
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Rincian Potongan
                  </h4>
                  <span className="text-xs text-slate-500">
                    Kehadiran: <strong className="text-amber-700">{detailPegawai.potKehadiran}</strong> • Hukdis:{" "}
                    <strong className="text-rose-700">{detailPegawai.potHukdis}</strong>
                  </span>
                </div>
                {detailPegawai.potongan && detailPegawai.potongan.length > 0 ? (
                  <div className="divide-y divide-slate-100 text-xs">
                    {detailPegawai.potongan.map((pot, idx) => (
                      <div key={idx} className="flex items-center justify-between py-1.5">
                        <span className="text-slate-700">{pot.label}</span>
                        <span className="font-semibold tabular-nums text-rose-700">
                          - {rupiah(pot.nominal)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-500">Tidak ada potongan kehadiran maupun hukuman disiplin.</p>
                )}
              </div>

              {/* 4. Ringkasan P1 */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-1.5">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>P1 Gross</span>
                  <span className="font-semibold tabular-nums text-slate-900">{rupiah(detailPegawai.gross)}</span>
                </div>
                <div className="flex justify-between text-xs text-rose-700">
                  <span>Total Potongan</span>
                  <span className="font-semibold tabular-nums">
                    - {rupiah(detailPegawai.totalPotonganRp ?? Math.max(0, detailPegawai.gross - detailPegawai.setelahPotongan))}
                  </span>
                </div>
                <div className="flex justify-between border-t border-emerald-200 pt-2 text-sm font-bold text-emerald-800">
                  <span>P1 Setelah Potongan (Bruto)</span>
                  <span className="tabular-nums">{rupiah(detailPegawai.setelahPotongan)}</span>
                </div>
                {detailPegawai.catatanBendahara && (
                  <p className="pt-1 text-xs text-slate-600">
                    Catatan: <span className="font-medium text-slate-800">{detailPegawai.catatanBendahara}</span>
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
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              {aksiModal === "verifikasi"
                ? "Sahkan Verifikasi Pengajuan P1?"
                : "Kembalikan Pengajuan ke Bendahara?"}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              {aksiModal === "verifikasi"
                ? `Pengajuan ${p.nomor_pengajuan ?? p.id} dari ${p.unit} dengan total ${rupiah(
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
                className="mt-3 w-full rounded-lg border border-slate-200 p-2.5 text-sm text-slate-800 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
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
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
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
