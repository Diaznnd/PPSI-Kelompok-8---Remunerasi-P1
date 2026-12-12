<?php

namespace App\Http\Controllers\Verifikator;

use App\Http\Controllers\Controller;
use App\Models\PengajuanP1;
use App\Models\UsulanJabatan;
use App\Services\PeriodeLockService;
use App\Services\TunggakanPeriodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class DashboardController extends Controller
{
    /**
     * PERBAIKAN ARSITEKTUR: Verifikator dan UPT Remunerasi adalah tim universitas
     * yang menerima dan memverifikasi SEMUA pengajuan dari seluruh unit/fakultas.
     * Method ini SELALU return null agar tidak ada filter unit.
     */
    protected function getVerifikatorUnitId(Request $request): ?int
    {
        // Verifikator bersifat university-wide, tidak terikat pada satu unit
        return null;
    }

    /**
     * Beranda Verifikator: ringkasan statistik antrean, daftar antrean terbaru, dan jadwal tahapan
     */
    public function index(Request $request): JsonResponse
    {
        $unitId = $this->getVerifikatorUnitId($request);

        // Query Pengajuan P1
        $pengajuanQuery = PengajuanP1::with('unitKerja');
        if ($unitId) {
            $pengajuanQuery->where('unit_id', $unitId);
        }

        // Query Usulan Jabatan
        $usulanQuery = UsulanJabatan::with(['pegawai', 'unitKerja', 'jabatan.grade']);
        if ($unitId) {
            $usulanQuery->where('unit_id', $unitId);
        }

        // Statistik - Logic diperbaiki untuk menampilkan data real
        // Pengajuan menunggu: hanya yang belum pernah diverifikasi
        $pengajuanMenunggu = (clone $pengajuanQuery)
            ->where(function ($q) {
                $q->where('status', 'diajukan')
                    ->orWhere(function ($sq) {
                        $sq->whereIn('status', ['draft'])
                            ->whereDoesntHave('riwayatStatus', fn ($r) => $r->where('ke_status', 'diverifikasi'));
                    });
            })
            ->count();
        $usulanMenunggu = (clone $usulanQuery)->where('status', 'diajukan')->count();

        $pengajuanDikembalikan = (clone $pengajuanQuery)->where('status', 'dikembalikan')->count();
        $usulanDikembalikan = (clone $usulanQuery)->where('status', 'dikembalikan')->count();
        $totalDikembalikan = $pengajuanDikembalikan + $usulanDikembalikan;

        // Pengajuan disetujui: yang ada riwayat diverifikasi (sudah diproses verifikator)
        $pengajuanDisetujui = (clone $pengajuanQuery)
            ->whereHas('riwayatStatus', fn ($r) => $r->where('ke_status', 'diverifikasi'))
            ->count();
        $usulanDisetujui = (clone $usulanQuery)->whereIn('status', ['diverifikasi', 'disetujui_verifikator', 'ditetapkan'])->count();
        $totalDisetujui = $pengajuanDisetujui + $usulanDisetujui;

        // Antrean Pengajuan P1 - tampilkan SEMUA pengajuan terbaru (untuk histori)
        $periodeKode = PeriodeLockService::periodeBerjalan();
        $periodeLabel = Carbon::createFromFormat('Y-m', $periodeKode)->locale('id')->translatedFormat('F Y');

        $antreanPengajuan = (clone $pengajuanQuery)
            ->orderByDesc('diajukan_at')
            ->orderByDesc('created_at')
            ->take(10) // Ambil 10 terbaru
            ->get()
            ->map(function ($p) use ($periodeKode, $periodeLabel) {
                $tglMasuk = $p->diajukan_at ?? $p->created_at ?? Carbon::now();
                $hari = max(1, (int) Carbon::parse($tglMasuk)->diffInDays(Carbon::now()));
                $nomor = $p->nomor_pengajuan ?: sprintf('P1-%s-%03d', $p->periode ?? $periodeKode, $p->id);

                // Tentukan status untuk display
                $sudahDiverifikasi = $p->riwayatStatus()->where('ke_status', 'diverifikasi')->exists();
                $statusDisplay = $sudahDiverifikasi ? 'Sudah Diverifikasi' : 'Menunggu Verifikasi';

                return [
                    'key' => (string) $p->id,
                    'id' => (string) $p->id,
                    'nomor' => $nomor,
                    'jenis' => 'Pengajuan P1',
                    'unit' => $p->unitKerja?->nama ?? 'Unit Kerja',
                    'periode' => $p->periode ?? $periodeLabel,
                    'masuk' => Carbon::parse($tglMasuk)->locale('id')->translatedFormat('d F Y'),
                    'hari' => $hari,
                    'status_verifikasi' => $statusDisplay,
                    'sudah_diverifikasi' => $sudahDiverifikasi,
                    'to' => "/verifikator/pengajuan/{$p->id}",
                    'tanggal_diajukan' => Carbon::parse($tglMasuk)->toIso8601String(),
                ];
            });

        // Antrean Usulan Jabatan (yang masih berstatus diajukan)
        $antreanUsulan = (clone $usulanQuery)
            ->where('status', 'diajukan')
            ->orderBy('diajukan_at', 'asc')
            ->get()
            ->map(function ($u) use ($periodeKode, $periodeLabel) {
                $tglMasuk = $u->diajukan_at ?? $u->created_at ?? Carbon::now();
                $hari = max(1, (int) Carbon::parse($tglMasuk)->diffInDays(Carbon::now()));
                $nomor = sprintf('JBG-%s-%04d', $periodeKode, $u->id);

                return [
                    'key' => (string) $u->id,
                    'id' => (string) $u->id,
                    'nomor' => $nomor,
                    'jenis' => 'Perubahan Jabatan',
                    'unit' => $u->unitKerja?->nama ?? ($u->pegawai?->unitKerja?->nama ?? 'Unit Kerja'),
                    'periode' => $periodeLabel,
                    'masuk' => Carbon::parse($tglMasuk)->locale('id')->translatedFormat('d F Y'),
                    'hari' => $hari,
                    'to' => "/verifikator/jabatan/{$u->id}",
                    'pegawai_nama' => $u->pegawai?->nama,
                    'pegawai_nip' => $u->NIP,
                    'tanggal_diajukan' => Carbon::parse($tglMasuk)->toIso8601String(),
                ];
            });

        // Gabungkan antrean dan urutkan berdasarkan lama menunggu (terlama lebih dulu)
        $antreanSemua = $antreanPengajuan->concat($antreanUsulan)
            ->sortByDesc('hari')
            ->values();

        $jadwalTahapan = [
            [
                'tgl' => '1–5',
                'desk' => 'Rekap absensi & impor presensi bulanan',
                'status' => 'Selesai',
                'warna' => 'border-emerald-200 bg-emerald-100 text-emerald-800',
            ],
            [
                'tgl' => '6–8',
                'desk' => 'Pemeriksaan & Verifikasi Pengajuan P1 serta Usulan Jabatan',
                'status' => 'Berjalan',
                'warna' => 'border-amber-200 bg-amber-100 text-amber-800',
            ],
            [
                'tgl' => '9–13',
                'desk' => 'Pengesahan P1 Bruto, Amprah, dan Pencairan',
                'status' => 'Akan datang',
                'warna' => 'bg-muted text-muted-foreground',
            ],
        ];

        return response()->json([
            'status' => 'success',
            'tunggakan_periode' => app(TunggakanPeriodeService::class)->daftar($unitId),
            'periode' => $periodeLabel,
            'verifikator' => [
                'nama' => $request->user()?->nama ?? 'Verifikator Remunerasi',
                'nip' => $request->user()?->NIP,
                'peran' => 'Verifikator',
            ],
            'statistik' => [
                'pengajuan_menunggu' => $pengajuanMenunggu,
                'usulan_menunggu' => $usulanMenunggu,
                'dikembalikan' => $totalDikembalikan,
                'disetujui' => $totalDisetujui,
            ],
            'antrean' => $antreanSemua,
            'jadwal_tahapan' => $jadwalTahapan,
        ]);
    }
}
