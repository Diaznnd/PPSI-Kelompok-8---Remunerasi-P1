<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\UnitKerja;
use App\Models\UsulanJabatan;
use App\Services\PeriodeLockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MonitoringController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Daftar read-only usulan perubahan jabatan & grade se-universitas untuk Pantau Status.
     * GET /api/upt-remunerasi/monitoring/usulan-jabatan
     */
    public function usulanJabatan(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $query = UsulanJabatan::with(['pegawai.unitKerja', 'jabatan.grade', 'jabatanLama.grade', 'unitKerja'])
            ->where(function ($q) {
                $q->whereNull('jenis_perubahan')
                    ->orWhereNotIn('jenis_perubahan', ['Penetapan Awal', 'Penempatan Awal']);
            });

        // Filter status usulan (terverifikasi, ditetapkan, ditolak, dll)
        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $status = $request->query('status');
            if ($status === 'menunggu') {
                $query->whereIn('status', ['diajukan', 'diverifikasi', 'terverifikasi']);
            } else {
                $query->where('status', $status);
            }
        }

        // Filter unit kerja
        if ($request->filled('unit_id') && $request->query('unit_id') !== 'semua') {
            $query->where('unit_id', $request->query('unit_id'));
        }

        // Filter pencarian nama / NIP
        if ($request->filled('q')) {
            $q = $request->query('q');
            $query->whereHas('pegawai', function ($sub) use ($q) {
                $sub->where('nama', 'like', "%{$q}%")
                    ->orWhere('NIP', 'like', "%{$q}%");
            });
        }

        $list = $query->latest('id')->get()->map(function ($u) {
            return [
                'id' => (string) $u->id,
                'nomor_usulan' => sprintf('JBG-%s-%04d', ($u->diajukan_at ?? $u->created_at ?? now())->format('Y-m'), $u->id),
                'nip' => $u->NIP,
                'nama' => $u->pegawai?->nama ?? $u->NIP,
                'unit' => $u->unitKerja?->nama ?? ($u->pegawai?->unitKerja?->nama ?? '-'),
                'unit_id' => $u->unit_id,
                'jenis_perubahan' => $u->jenis_perubahan ?? 'Kenaikan Jabatan',
                'jabatan_lama' => [
                    'nama' => $u->jabatanLama?->nama_jabatan ?? '-',
                    'grade' => $u->jabatanLama?->grade?->kode_grade ?? '-',
                    'nilai' => (float) ($u->jabatanLama?->grade?->nilai ?? 0),
                ],
                'jabatan_baru' => [
                    'nama' => $u->jabatan?->nama_jabatan ?? '-',
                    'grade' => $u->jabatan?->grade?->kode_grade ?? '-',
                    'nilai' => (float) ($u->jabatan?->grade?->nilai ?? 0),
                ],
                'grade_baru' => $u->jabatan?->grade?->kode_grade ?? '-',
                'nilai_grade' => (float) ($u->jabatan?->grade?->nilai ?? 0),
                'tanggal_berlaku' => $u->tanggal_berlaku?->format('Y-m-d'),
                'status' => $u->status,
                'catatan_verifikator' => $u->catatan_verifikator,
                'diajukan_oleh' => 'Bidang Kepegawaian '.($u->unitKerja?->nama ?? ''),
                'diajukan_pada' => $u->diajukan_at?->translatedFormat('d F Y') ?? $u->created_at?->translatedFormat('d F Y'),
            ];
        });

        return response()->json([
            'total' => $list->count(),
            'menunggu_penetapan' => $list->whereIn('status', ['diverifikasi', 'terverifikasi'])->count(),
            'ditetapkan' => $list->where('status', 'ditetapkan')->count(),
            'data' => $list,
        ]);
    }

    /**
     * Monitoring realtime status seluruh pengajuan unit
     */
    public function statusPengajuan(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periodeInput = $request->query('periode', 'semua');

        $query = PengajuanP1::with(['unitKerja', 'riwayatStatus']);
        if ($periodeInput && strtolower($periodeInput) !== 'semua') {
            $bulanMap = [
                'januari' => '01', 'februari' => '02', 'maret' => '03', 'april' => '04',
                'mei' => '05', 'juni' => '06', 'juli' => '07', 'agustus' => '08',
                'september' => '09', 'oktober' => '10', 'november' => '11', 'desember' => '12',
            ];
            $periodeNorm = $periodeInput;
            if (! preg_match('/^\d{4}-\d{2}$/', $periodeInput)) {
                foreach ($bulanMap as $b => $num) {
                    if (stripos($periodeInput, $b) !== false) {
                        preg_match('/(\d{4})/', $periodeInput, $ym);
                        $periodeNorm = ($ym[1] ?? date('Y')).'-'.$num;
                        break;
                    }
                }
            }
            $query->where(function ($q) use ($periodeInput, $periodeNorm) {
                $q->where('periode', $periodeInput)->orWhere('periode', $periodeNorm);
            });
        }

        $pengajuanList = $query->latest('id')->get();

        $unitSemua = UnitKerja::where('aktif', true)->get();

        $monitoring = $unitSemua->map(function ($unit) use ($pengajuanList, $periodeInput) {
            $pengajuan = $pengajuanList->firstWhere('unit_id', $unit->id);

            if (! $pengajuan) {
                return [
                    'id' => 'UNIT-'.$unit->id,
                    'unit_id' => $unit->id,
                    'unit' => $unit->nama,
                    'periode' => $periodeInput === 'semua' ? PeriodeLockService::periodeBerjalan() : $periodeInput,
                    'status' => 'belum_mengajukan',
                    'progress' => 0,
                    'tahap' => 'Belum Dimulai',
                    'diajukanPada' => null,
                    'terakhir_diperbarui' => null,
                    'riwayat' => [],
                ];
            }

            // Hitung progress berdasarkan status
            $progress = match ($pengajuan->status) {
                'draft' => 10,
                'diajukan' => 25,
                'diverifikasi', 'terverifikasi' => 50,
                'netto_ditetapkan', 'disahkan' => 75,
                'disetujui', 'selesai', 'amprah_tersedia' => 100,
                'ditolak', 'dikembalikan' => 0,
                default => 0,
            };

            $tahap = match ($pengajuan->status) {
                'draft' => 'Persiapan',
                'diajukan' => 'Menunggu Verifikasi',
                'diverifikasi', 'terverifikasi' => 'Menunggu Pengesahan P1 Bruto',
                'netto_ditetapkan', 'disahkan', 'disetujui', 'selesai', 'amprah_tersedia' => 'Amprah Bruto Terbit',
                'ditolak', 'dikembalikan' => 'Dikembalikan',
                default => 'Dalam Proses',
            };

            $riwayatTerakhir = $pengajuan->riwayatStatus()->latest('id')->first();

            return [
                'id' => $pengajuan->nomor_pengajuan ?? ('P1-'.$pengajuan->id),
                'unit_id' => $unit->id,
                'unit' => $unit->nama,
                'pengajuan_id' => $pengajuan->id,
                'periode' => $pengajuan->periode,
                'status' => $pengajuan->status,
                'progress' => $progress,
                'tahap' => $tahap,
                'bendahara' => $pengajuan->bendahara_nama ?? 'Belum Ditugaskan',
                'jumlah_pegawai' => HasilPerhitungan::where('pengajuan_id', $pengajuan->id)->count(),
                'total_bruto' => (float) $pengajuan->total_bruto,
                'diajukanPada' => $pengajuan->diajukan_at?->format('d M Y'),
                'terakhir_diperbarui' => $riwayatTerakhir?->dicatat_at?->diffForHumans() ?? $pengajuan->updated_at?->diffForHumans() ?? 'Baru dibuat',
                'catatan' => $riwayatTerakhir?->catatan_alasan,
                'riwayat' => $pengajuan->riwayatStatus->map(fn ($r) => [
                    'aksi' => $r->ke_status,
                    'oleh' => $r->NIP ?? 'Sistem',
                    'waktu' => $r->dicatat_at?->format('d M Y H:i') ?? '-',
                    'catatan' => $r->catatan_alasan,
                ])->values(),
            ];
        });

        $ringkasan = [
            'total_unit' => $monitoring->count(),
            'belum_mengajukan' => $monitoring->where('status', 'belum_mengajukan')->count(),
            'dalam_proses' => $monitoring->whereNotIn('status', ['belum_mengajukan', 'selesai', 'amprah_tersedia', 'ditolak'])->count(),
            'selesai' => $monitoring->whereIn('status', ['selesai', 'amprah_tersedia'])->count(),
            'ditolak' => $monitoring->where('status', 'ditolak')->count(),
        ];

        return response()->json([
            'periode' => $periodeInput,
            'ringkasan' => $ringkasan,
            'monitoring' => $monitoring->values(),
            'dimuat_pada' => now()->toIso8601String(),
        ]);
    }

    /**
     * Detail timeline pengajuan satu unit
     */
    public function timelinePengajuan(Request $request, string $pengajuanId): JsonResponse
    {
        $this->authorizeUpt($request);

        $pengajuan = PengajuanP1::with(['unitKerja', 'riwayatStatus'])
            ->findOrFail($pengajuanId);

        $timeline = $pengajuan->riwayatStatus()
            ->orderBy('id', 'asc')
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'status' => $r->status,
                'keterangan' => $r->keterangan,
                'aktor' => $r->aktor_nama,
                'waktu' => $r->created_at?->translatedFormat('d F Y, H:i'),
                'waktu_relatif' => $r->created_at?->diffForHumans(),
            ]);

        return response()->json([
            'pengajuan_id' => $pengajuan->id,
            'unit' => $pengajuan->unitKerja->nama,
            'periode' => $pengajuan->periode,
            'status_saat_ini' => $pengajuan->status,
            'timeline' => $timeline,
        ]);
    }

    /**
     * Monitoring kinerja bendahara per unit
     */
    public function kinerjaBendahara(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periode = $request->query('periode', PeriodeLockService::periodeBerjalan());

        $pengajuanList = PengajuanP1::with(['unitKerja'])
            ->where('periode', $periode)
            ->whereNotNull('bendahara_nama')
            ->get();

        $kinerja = $pengajuanList->groupBy('bendahara_nama')->map(function ($items, $bendahara) {
            $tepatWaktu = $items->filter(fn ($p) => $p->diajukan_at && $p->diajukan_at->day <= 5
            )->count();

            $terlambat = $items->count() - $tepatWaktu;

            $selesai = $items->whereIn('status', ['selesai', 'amprah_tersedia'])->count();

            return [
                'bendahara' => $bendahara,
                'jumlah_unit' => $items->count(),
                'unit_list' => $items->pluck('unitKerja.nama')->unique()->values(),
                'tepat_waktu' => $tepatWaktu,
                'terlambat' => $terlambat,
                'selesai' => $selesai,
                'dalam_proses' => $items->count() - $selesai,
                'tingkat_penyelesaian' => $items->count() > 0
                    ? round(($selesai / $items->count()) * 100, 1)
                    : 0,
            ];
        })->values();

        return response()->json([
            'periode' => $periode,
            'total_bendahara' => $kinerja->count(),
            'data' => $kinerja,
        ]);
    }

    /**
     * Alert dan peringatan untuk UPT
     */
    public function alerts(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periode = $request->query('periode', PeriodeLockService::periodeBerjalan());

        $alerts = [];

        // Unit yang belum mengajukan
        $pengajuanList = PengajuanP1::where('periode', $periode)->get();
        $unitMengajukan = $pengajuanList->pluck('unit_id');
        $unitBelumMengajukan = UnitKerja::where('aktif', true)
            ->whereNotIn('id', $unitMengajukan)
            ->get();

        if ($unitBelumMengajukan->count() > 0) {
            $alerts[] = [
                'tipe' => 'warning',
                'kategori' => 'pengajuan',
                'judul' => 'Unit Belum Mengajukan',
                'pesan' => $unitBelumMengajukan->count().' unit belum mengajukan remunerasi periode '.$periode,
                'unit_terkait' => $unitBelumMengajukan->pluck('nama')->values(),
                'prioritas' => 'tinggi',
            ];
        }

        // Pengajuan tertahan > 7 hari di satu status
        $pengajuanTertahan = PengajuanP1::with('unitKerja')
            ->where('periode', $periode)
            ->whereNotIn('status', ['selesai', 'amprah_tersedia', 'ditolak'])
            ->get()
            ->filter(function ($p) {
                $riwayatTerakhir = $p->riwayatStatus()->latest('id')->first();

                return $riwayatTerakhir && $riwayatTerakhir->created_at->diffInDays(now()) > 7;
            });

        if ($pengajuanTertahan->count() > 0) {
            $alerts[] = [
                'tipe' => 'danger',
                'kategori' => 'bottleneck',
                'judul' => 'Pengajuan Tertahan',
                'pesan' => $pengajuanTertahan->count().' pengajuan tertahan lebih dari 7 hari',
                'unit_terkait' => $pengajuanTertahan->pluck('unitKerja.nama')->values(),
                'prioritas' => 'kritis',
            ];
        }

        // Usulan jabatan menunggu > 14 hari
        $usulanMenunggu = UsulanJabatan::whereIn('status', ['diverifikasi', 'terverifikasi'])
            ->where('created_at', '<', now()->subDays(14))
            ->count();

        if ($usulanMenunggu > 0) {
            $alerts[] = [
                'tipe' => 'warning',
                'kategori' => 'penetapan_jabatan',
                'judul' => 'Usulan Jabatan Menunggu',
                'pesan' => $usulanMenunggu.' usulan jabatan menunggu penetapan lebih dari 14 hari',
                'prioritas' => 'sedang',
            ];
        }

        return response()->json([
            'periode' => $periode,
            'total_alerts' => count($alerts),
            'kritis' => collect($alerts)->where('prioritas', 'kritis')->count(),
            'tinggi' => collect($alerts)->where('prioritas', 'tinggi')->count(),
            'sedang' => collect($alerts)->where('prioritas', 'sedang')->count(),
            'alerts' => $alerts,
            'dimuat_pada' => now()->toIso8601String(),
        ]);
    }
}
