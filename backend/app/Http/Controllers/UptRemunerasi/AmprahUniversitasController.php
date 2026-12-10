<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Models\HasilPerhitungan;
use App\Services\AmprahDokumenService;
use App\Services\PeriodeLockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AmprahUniversitasController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Daftar dokumen amprah pembayaran P1 tingkat universitas
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periode = $this->normalizePeriode($request->query('periode'));

        $amprahList = Amprah::with('pengajuanP1.unitKerja')
            ->whereHas('pengajuanP1', fn ($q) => $q->where('periode', $periode))
            ->get();

        $formatted = $amprahList->map(fn ($a) => [
            'id' => (string) $a->id,
            'pengajuan_id' => $a->pengajuan_id,
            'unit' => $a->pengajuanP1?->unitKerja?->nama ?? 'Universitas',
            'periode' => $this->formatPeriodeLabel((string) ($a->pengajuanP1?->periode ?? $periode)),
            'nomor' => $a->nomor_amprah ?? '—',
            'kelompok' => $a->kelompok ?? 'Semua Pegawai',
            'jumlah' => $a->jumlah_pegawai,
            'total_bruto' => (float) $a->total_bruto,
            'terbit' => $a->tanggal_terbit?->translatedFormat('d F Y') ?? '—',
            'status' => $a->status,
        ]);

        return response()->json([
            'periode' => $periode,
            'data' => $formatted,
        ]);
    }

    /**
     * Susun payload detail amprah untuk API JSON maupun ekspor PDF/CSV
     */
    protected function buildAmprahData(Request $request, string $id): array
    {
        $amprah = Amprah::with('pengajuanP1.unitKerja')->find($id);
        $periodeKode = $amprah?->pengajuanP1?->periode ?? PeriodeLockService::periodeBerjalan();
        $unitNama = $amprah?->pengajuanP1?->unitKerja?->nama ?? 'Universitas Andalas';

        $hasilQuery = HasilPerhitungan::with(['pegawai.unitKerja', 'pegawai.jabatan.grade', 'usulanJabatan.jabatan.grade'])
            ->where('periode', $periodeKode);

        if ($amprah?->pengajuan_id) {
            $hasilQuery->where('pengajuan_id', $amprah->pengajuan_id);
        }

        if ($amprah && $amprah->kelompok === 'Tugas Belajar') {
            $hasilQuery->where('persen_status', 60);
        }

        $daftarPegawai = $hasilQuery->get()->map(function ($h) use ($unitNama) {
            $jabatanObj = $h->usulanJabatan?->jabatan ?? $h->pegawai?->jabatan;
            $gradeObj = $jabatanObj?->grade;
            $kodeGrade = $gradeObj?->kode_grade ?? ($h->rincian_potongan['grade_kode'] ?? '10');
            $gradeNum = (int) preg_replace('/[^0-9]/', '', (string) $kodeGrade) ?: 10;

            return [
                'nip' => $h->NIP,
                'NIP' => $h->NIP,
                'nama' => $h->pegawai?->nama ?? $h->NIP,
                'unit' => $h->pegawai?->unitKerja?->nama ?? $unitNama,
                'pangkat' => $h->pegawai?->pangkat_golongan ?? '-',
                'pangkat_golongan' => $h->pegawai?->pangkat_golongan ?? '-',
                'npwp' => $h->pegawai?->npwp ?? '-',
                'jabatan' => $jabatanObj?->nama_jabatan ?? 'Pegawai',
                'nama_jabatan' => $jabatanObj?->nama_jabatan ?? 'Pegawai',
                'grade' => $gradeNum,
                'kode_grade' => $kodeGrade,
                'nilai_grade' => (float) ($h->nilai_jabatan ?? $gradeObj?->nilai ?? 0),
                'p1_gross' => (float) $h->p1_gross,
                'total_potongan' => (float) $h->pengurangan_rp,
                'p1_setelah_potongan' => (float) $h->p1_setelah_potongan,
                'bruto' => (float) $h->p1_setelah_potongan,
                'rekening' => $h->pegawai?->no_rekening ?? '-',
            ];
        });

        $periodeLabel = $this->formatPeriodeLabel($periodeKode);
        $nomorAmprah = $amprah?->nomor_amprah ?? ('AMP-'.$id);
        $totalBruto = (float) ($amprah?->total_bruto ?? $daftarPegawai->sum('bruto'));

        $payloadData = [
            'id' => (string) ($amprah?->id ?? $id),
            'pengajuan_id' => $amprah?->pengajuan_id ?? $id,
            'nomor' => $nomorAmprah,
            'nomor_amprah' => $nomorAmprah,
            'kelompok' => $amprah?->kelompok ?? 'Semua Pegawai',
            'periode' => $periodeLabel,
            'unit_id' => $amprah?->pengajuanP1?->unit_id ?? 0,
            'unit_nama' => $unitNama,
            'status' => $amprah?->status ?? 'terbit',
            'tanggal_terbit' => $amprah?->tanggal_terbit?->translatedFormat('d F Y') ?? '-',
            'created_at' => $amprah?->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'total_bruto' => $totalBruto,
            'jumlah_pegawai' => $daftarPegawai->count(),
            'pegawai' => $daftarPegawai->values()->all(),
            'penanggung_jawab' => [
                'nama' => $amprah?->bendahara_nama ?? 'Bendahara Unit',
                'nip' => $amprah?->bendahara_nip ?? '-',
                'jabatan' => 'Bendahara Pengeluaran Pembantu',
            ],
            'kepala_upt' => [
                'nama' => $amprah?->psk_nama ?? ($request->user()?->nama ?? 'Ketua UPT Remunerasi'),
                'nip' => $amprah?->psk_nip ?? ($request->user()?->NIP ?? '-'),
                'jabatan' => 'Ketua UPT Remunerasi Universitas Andalas',
            ],
        ];

        return [$payloadData, $daftarPegawai];
    }

    /**
     * Detail satu dokumen amprah universitas
     */
    public function show(Request $request, string $id, AmprahDokumenService $dokumen): JsonResponse
    {
        $this->authorizeUpt($request);

        [$payloadData, $daftarPegawai] = $this->buildAmprahData($request, $id);

        $amprah = Amprah::with('pengajuanP1.unitKerja')->find($id);

        return response()->json([
            'status' => 'success',
            'data' => $payloadData,
            'amprah' => $payloadData,
            'daftar_pegawai' => $daftarPegawai,
            // Payload dokumen resmi yang identik dengan Bendahara Unit (pratinjau & PDF)
            'dokumen' => $amprah ? $dokumen->susunDokumen($amprah) : null,
        ]);
    }

    /**
     * Unduh Excel amprah: format Rekapitulasi Pengurangan yang sama dengan Bendahara Unit & PJ Unit.
     * PDF dibuat di frontend dengan generator yang sama untuk semua peran.
     */
    public function downloadExcel(Request $request, string $id, AmprahDokumenService $dokumen): StreamedResponse
    {
        $this->authorizeUpt($request);

        return $dokumen->unduhExcel(Amprah::with('pengajuanP1.unitKerja')->findOrFail($id));
    }
}
