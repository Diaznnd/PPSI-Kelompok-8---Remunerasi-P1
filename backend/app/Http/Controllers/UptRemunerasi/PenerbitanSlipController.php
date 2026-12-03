<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\RiwayatStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class PenerbitanSlipController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Status penerbitan slip P1 seluruh unit kerja
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periodeParam = $request->query('periode');
        $isSemua = $periodeParam && strtolower(trim((string) $periodeParam)) === 'semua';
        $periode = $isSemua ? 'semua' : $this->normalizePeriode($periodeParam);

        $query = PengajuanP1::with('unitKerja');
        if (!$isSemua) {
            $query->where('periode', $periode);
        }

        $list = $query
            ->latest('id')
            ->get()
            ->map(function ($p) {
                $hasilList = HasilPerhitungan::with(['pegawai', 'usulanJabatan.jabatan.grade'])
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

                $pegawaiList = $hasilList->map(function ($h) {
                    $kodeGrade = $h->usulanJabatan?->jabatan?->grade?->kode_grade ?? '10';
                    $gradeNum = (int) preg_replace('/[^0-9]/', '', (string) $kodeGrade) ?: 10;
                    $rek = $h->pegawai?->no_rekening;
                    $rekMasked = $rek ? ('•••• ' . substr($rek, -4)) : ('•••• ' . substr($h->NIP, -4));

                    return [
                        'nip' => $h->NIP,
                        'NIP' => $h->NIP,
                        'nama' => $h->pegawai?->nama ?? $h->NIP,
                        'grade' => $gradeNum,
                        'jabatan' => $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai',
                        'status_kepegawaian' => $h->pegawai?->status_kepegawaian ?? 'PNS',
                        'pengali_status' => (int) round((float) ($h->persen_status ?? 100)),
                        'p1_bruto' => (float) $h->p1_gross,
                        'p1_setelah_potongan' => (float) $h->p1_setelah_potongan,
                        'pajak' => (float) $h->pajak_pph21,
                        'pajak_ter' => (float) $h->pajak_pph21,
                        'tab_pajak' => 0,
                        'tarif_pajak_persen' => isset($h->tab_pajak['tarif']) ? (float) $h->tab_pajak['tarif'] : 5,
                        'p1_netto' => (float) $h->p1_netto,
                        'slip_terbit' => $h->slip_terbit_at !== null,
                        'slip_gagal' => false,
                        'rekening_masked' => $rekMasked,
                        'nilai_jabatan' => (float) ($h->nilai_jabatan ?? 0),
                        'remun_per_jabatan' => (float) ($h->p1_pertimbang ?? $h->p1_gross ?? 0),
                        'rincian_kehadiran' => $h->rincian_potongan ?? [],
                        'rincian_hukdis' => $h->potongan_hukdis > 0 ? 'Potongan hukuman disiplin' : 'Tidak ada hukuman disiplin',
                        'potongan_hukdis' => (float) ($h->potongan_hukdis ?? 0),
                    ];
                })->values();

                return [
                    'id' => (string) $p->id,
                    'pengajuan_id' => (string) $p->id,
                    'nomor_pengajuan' => $p->nomor_pengajuan ?? ('P1-' . $p->id),
                    'unit_id' => $p->unit_id,
                    'unit' => $p->unitKerja?->nama ?? 'Unit',
                    'periode' => $this->formatPeriodeLabel((string) $p->periode),
                    'status' => $p->status,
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
            'data' => $list,
        ]);
    }

    /**
     * Terbitkan Slip P1 secara massal untuk unit kerja pada periode terpilih
     */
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
                $h->slip_file_path = 'slips/' . $pengajuan->periode . '_' . $h->NIP . '.pdf';
                $h->save();
            }

            $statusSebelum = $pengajuan->status;
            $pengajuan->status = 'selesai';
            $pengajuan->save();

            // Jejak riwayat status
            RiwayatStatus::create([
                'pengajuan_id' => $pengajuan->id,
                'NIP' => $user->NIP,
                'dari_status' => $statusSebelum,
                'ke_status' => 'selesai',
                'catatan_alasan' => 'Slip P1 resmi diterbitkan dan dapat diakses mandiri oleh seluruh pegawai unit.',
                'dicatat_at' => $waktuTerbit,
            ]);

            // Audit log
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

            return response()->json([
                'message' => 'Slip P1 untuk ' . $pengajuan->unitKerja?->nama . ' berhasil diterbitkan.',
                'jumlah_pegawai' => $hasilList->count(),
                'status' => 'terbit',
                'terbit_pada' => $waktuTerbit->translatedFormat('d F Y, H.i'),
            ]);
        });
    }
}
