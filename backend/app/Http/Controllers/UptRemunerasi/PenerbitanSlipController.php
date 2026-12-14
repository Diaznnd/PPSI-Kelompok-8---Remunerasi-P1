<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\RiwayatStatus;
use App\Services\NotifikasiService;
use App\Services\PengaturanDokumenService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class PenerbitanSlipController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periodeParam = $request->query('periode');
        $isSemua = $periodeParam && strtolower(trim((string) $periodeParam)) === 'semua';
        $periode = $isSemua ? 'semua' : $this->normalizePeriode($periodeParam);

        $query = PengajuanP1::with('unitKerja');
        if (! $isSemua) {
            $query->where('periode', $periode);
        }

        $list = $query
            ->latest('id')
            ->get()
            ->map(function ($p) {
                $hasilList = HasilPerhitungan::with(['pegawai.jabatan.grade', 'usulanJabatan.jabatan.grade', 'hukumanDisiplin'])
                    ->where('pengajuan_id', $p->id)
                    ->get();
                $totalPegawai = $hasilList->count();
                $slipTerbitCount = $hasilList->whereNotNull('slip_terbit_at')->count();

                $statusSlip = 'belum_terbit';
                if ($totalPegawai > 0 && $slipTerbitCount >= $totalPegawai) {
                    $statusSlip = 'terbit';
                } elseif ($slipTerbitCount > 0) {
                    $statusSlip = 'gagal_sebagian';
                }

                $pegawaiList = $hasilList->map(function ($h) use ($p) {
                    $rincian = is_array($h->rincian_potongan) ? $h->rincian_potongan : [];
                    $jabatanObj = $h->usulanJabatan?->jabatan ?? $h->pegawai?->jabatan;
                    $kodeGrade = $jabatanObj?->grade?->kode_grade ?? ($rincian['grade_kode'] ?? null);
                    $gradeNum = $kodeGrade !== null ? ((int) preg_replace('/[^0-9]/', '', (string) $kodeGrade) ?: null) : null;
                    $potHukdis = (float) ($rincian['potong_disiplin_rp'] ?? 0);
                    $rincianHukdis = $h->hukumanDisiplin
                        ? trim(($h->hukumanDisiplin->tingkat ?? '').' — '.($h->hukumanDisiplin->jenis ?? 'Hukuman Disiplin'), ' —')
                        : ($potHukdis > 0 ? 'Hukuman Disiplin Aktif' : 'Tidak ada hukuman disiplin');
                    $potAbsenRp = (float) ($rincian['potong_absen_rp'] ?? max(0, (float) $h->p1_gross - (float) $h->p1_setelah_potongan - $potHukdis));
                    $potAbsenPersen = (float) ($rincian['persen_potong_absen'] ?? $h->persen_potongan_hadir ?? 0);
                    $rincianKehadiranItems = [];
                    if ($potAbsenPersen > 0 || $potAbsenRp > 0) {
                        $rincianKehadiranItems[] = [
                            'jenis' => 'Potongan Kehadiran (TL/PSW/Cuti/Alpa)',
                            'jumlah' => (string) ($rincian['ringkasan_kehadiran'] ?? 'Sesuai rekap'),
                            'persenPotongan' => round($potAbsenPersen, 2),
                            'nominal' => $potAbsenRp,
                        ];
                    }

                    return [
                        'id' => $h->id,
                        'nip' => $h->NIP,
                        'NIP' => $h->NIP,
                        'nama' => $h->pegawai?->nama ?? $h->NIP,
                        'pangkat' => $h->pegawai?->pangkat_golongan ?? '-',
                        'npwp' => $h->pegawai?->npwp ?? '-',
                        'grade' => $gradeNum,
                        'kode_grade' => $kodeGrade ?? ($gradeNum ? 'Grade '.$gradeNum : '-'),
                        'jabatan' => $jabatanObj?->nama_jabatan ?? '-',
                        'status_kepegawaian' => $h->pegawai?->status_kepegawaian ?? 'PNS',
                        'pengali_status' => (int) round((float) ($h->persen_status ?? 100)),
                        'persen_p1' => (int) round((float) ($rincian['persen_p1'] ?? 40)),
                        'p1_bruto' => (float) $h->p1_gross,
                        'p1_setelah_potongan' => (float) $h->p1_setelah_potongan,
                        'slip_terbit' => $h->slip_terbit_at !== null,
                        'slip_gagal' => false,
                        'nilai_jabatan' => (float) ($h->nilai_jabatan ?? 0),
                        'remun_per_jabatan' => (float) ($h->nilai_jabatan ?? $h->p1_gross ?? 0),
                        'total_persen_potongan' => round((float) ($h->persen_potongan_hadir ?? 0) + (float) ($rincian['persen_potong_disiplin'] ?? 0), 2),
                        'total_potongan_rp' => max(0, (float) $h->p1_gross - (float) $h->p1_setelah_potongan),
                        'rincian_kehadiran' => $rincianKehadiranItems,
                        'rincian_hukdis' => $rincianHukdis,
                        'potongan_hukdis' => $potHukdis,
                        'periode_kode' => (string) $p->periode,
                    ];
                })->values();

                return [
                    'id' => (string) $p->id,
                    'pengajuan_id' => (string) $p->id,
                    'nomor_pengajuan' => $p->nomor_pengajuan ?? ('P1-'.$p->id),
                    'unit_id' => $p->unit_id,
                    'unit' => $p->unitKerja?->nama ?? 'Unit',
                    'periode' => $this->formatPeriodeLabel((string) $p->periode),
                    'periode_kode' => (string) $p->periode,
                    'status' => $p->status,
                    'bruto' => (float) ($p->total_bruto ?: $hasilList->sum('p1_setelah_potongan')),
                    'pegawai' => $totalPegawai,
                    'total_pegawai' => $totalPegawai,
                    'slip_terbit' => $slipTerbitCount,
                    'slip_terbit_count' => $slipTerbitCount,
                    'status_slip' => $statusSlip,
                    'siap_terbit' => in_array($p->status, ['netto_ditetapkan', 'disetujui', 'disahkan', 'amprah_tersedia', 'selesai']),
                    'pegawai_list' => $pegawaiList,
                ];
            });

        return response()->json([
            'periode' => $periode,
            'total_unit' => $list->count(),
            'sudah_terbit' => $list->where('status_slip', 'terbit')->count(),
            'belum_terbit' => $list->where('status_slip', '!=', 'terbit')->count(),
            'kepala_upt' => PengaturanDokumenService::kepalaUpt($request->user()),
            'kota_tanda_tangan' => PengaturanDokumenService::kotaTandaTangan(),
            'data' => $list,
        ]);
    }

    public function terbitkan(Request $request, string $pengajuanId): JsonResponse
    {
        $this->authorizeUpt($request);

        return DB::transaction(function () use ($pengajuanId, $request) {
            $pengajuan = PengajuanP1::with('unitKerja')->findOrFail($pengajuanId);
            $user = $request->user();

            $hasilList = HasilPerhitungan::where('pengajuan_id', $pengajuan->id)->get();

            $waktuTerbit = Carbon::now();

            foreach ($hasilList as $h) {
                $h->slip_terbit_at = $waktuTerbit;
                $h->slip_file_path = 'slips/'.$pengajuan->periode.'_'.$h->NIP.'.pdf';
                $h->save();
            }

            $statusSebelum = $pengajuan->status;
            $pengajuan->status = 'selesai';
            $pengajuan->save();

            RiwayatStatus::create([
                'pengajuan_id' => $pengajuan->id,
                'NIP' => $user->NIP,
                'dari_status' => $statusSebelum,
                'ke_status' => 'selesai',
                'catatan_alasan' => 'Slip P1 resmi diterbitkan dan dapat diakses mandiri oleh seluruh pegawai unit.',
                'dicatat_at' => $waktuTerbit,
            ]);

            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $pengajuan->unit_id,
                'aksi' => 'Penerbitan Slip P1',
                'objek_type' => 'PengajuanP1',
                'objek_id' => $pengajuan->id,
                'nilai_sebelum' => ['slip_terbit' => false],
                'nilai_sesudah' => ['slip_terbit' => true, 'jumlah_pegawai' => $hasilList->count()],
                'alasan' => 'Penerbitan resmi slip P1 oleh UPT Remunerasi',
                'dicatat_at' => $waktuTerbit,
            ]);

            $nips = $hasilList->pluck('NIP')->filter()->unique()->values()->all();
            NotifikasiService::kirimKeBanyakPegawai(
                $nips,
                "Slip Remunerasi P1 Periode {$pengajuan->periode} Telah Terbit",
                "Slip Remunerasi P1 periode {$pengajuan->periode} telah diterbitkan oleh UPT Remunerasi. Anda dapat melihat dan mengunduh slip di menu Slip P1."
            );

            return response()->json([
                'message' => 'Slip P1 untuk '.$pengajuan->unitKerja?->nama.' berhasil diterbitkan.',
                'jumlah_pegawai' => $hasilList->count(),
                'status' => 'terbit',
                'terbit_pada' => $waktuTerbit->translatedFormat('d F Y, H.i'),
            ]);
        });
    }
}
