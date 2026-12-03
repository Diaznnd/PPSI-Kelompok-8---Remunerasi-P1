<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class AmprahUniversitasController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->hasRole('upt_remunerasi')) {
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
            'total_pajak' => (float) $a->total_pajak,
            'netto' => (float) $a->total_netto,
            'terbit' => $a->tanggal_terbit?->translatedFormat('d F Y') ?? '—',
            'status' => $a->status,
        ]);

        return response()->json([
            'periode' => $periode,
            'data' => $formatted,
        ]);
    }

    /**
     * Menyusun dan menerbitkan dokumen amprah universitas per kelompok
     */
    public function generate(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode' => 'required|string',
            'kelompok' => 'required|string',
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $periode = $this->normalizePeriode($validated['periode']);
            $kelompok = $validated['kelompok'];
            $user = $request->user();

            $query = HasilPerhitungan::where('periode', $periode);
            if ($kelompok === 'Tugas Belajar') {
                $query->where('persen_status', 60);
            } elseif ($kelompok === 'CPNS dan CPT-PTNBH') {
                $query->where('persen_status', 80);
            } else {
                $query->where('persen_status', 100);
            }

            $hasilList = $query->get();
            $jumlahPegawai = $hasilList->count();
            $totalBruto = (float) $hasilList->sum('p1_setelah_potongan');
            $totalPajak = (float) $hasilList->sum('pajak_pph21');
            $totalNetto = (float) $hasilList->sum('p1_netto');

            $nomorAmprah = 'AMP' . str_replace('-', '', $periode) . str_pad(mt_rand(100, 999), 6, '0', STR_PAD_LEFT);

            $amprah = Amprah::updateOrCreate(
                [
                    'kelompok' => $kelompok,
                    'nomor_amprah' => $nomorAmprah,
                ],
                [
                    'status' => 'terbit',
                    'total_bruto' => $totalBruto,
                    'total_pajak' => $totalPajak,
                    'total_netto' => $totalNetto,
                    'jumlah_pegawai' => $jumlahPegawai,
                    'tanggal_terbit' => Carbon::now(),
                    'psk_nama' => 'Wakil Rektor II / PPK Universitas',
                    'bendahara_nama' => $user->nama ?? $user->username,
                    'bendahara_nip' => $user->NIP,
                ]
            );

            // Audit log
            AuditLog::create([
                'NIP' => $user->NIP,
                'aksi' => 'Penyusunan Amprah Universitas',
                'objek_type' => 'Amprah',
                'objek_id' => $amprah->id,
                'nilai_sesudah' => ['nomor' => $nomorAmprah, 'kelompok' => $kelompok, 'netto' => $totalNetto],
                'alasan' => 'Penerbitan dokumen amprah resmi universitas',
                'dicatat_at' => Carbon::now(),
            ]);

            return response()->json([
                'message' => 'Dokumen amprah ' . $kelompok . ' berhasil disusun dan diterbitkan.',
                'amprah' => [
                    'id' => $amprah->id,
                    'nomor' => $amprah->nomor_amprah,
                    'kelompok' => $amprah->kelompok,
                    'jumlah' => $amprah->jumlah_pegawai,
                    'netto' => (float) $amprah->total_netto,
                ],
            ]);
        });
    }

    /**
     * Detail satu dokumen amprah universitas
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $amprah = Amprah::with('pengajuanP1.unitKerja')->find($id);
        $periodeKode = $amprah?->pengajuanP1?->periode ?? now()->format('Y-m');
        $unitNama = $amprah?->pengajuanP1?->unitKerja?->nama ?? 'Universitas Andalas';

        $hasilQuery = HasilPerhitungan::with(['pegawai.unitKerja', 'usulanJabatan.jabatan.grade'])
            ->where('periode', $periodeKode);

        if ($amprah?->pengajuan_id) {
            $hasilQuery->where('pengajuan_id', $amprah->pengajuan_id);
        }

        if ($amprah && $amprah->kelompok === 'Tugas Belajar') {
            $hasilQuery->where('persen_status', 60);
        }

        $daftarPegawai = $hasilQuery->get()->map(function ($h) use ($unitNama) {
            $kodeGrade = $h->usulanJabatan?->jabatan?->grade?->kode_grade ?? '10';
            $gradeNum = (int) preg_replace('/[^0-9]/', '', (string) $kodeGrade) ?: 10;

            return [
                'nip' => $h->NIP,
                'NIP' => $h->NIP,
                'nama' => $h->pegawai?->nama ?? $h->NIP,
                'unit' => $h->pegawai?->unitKerja?->nama ?? $unitNama,
                'pangkat' => $h->pegawai?->pangkat_golongan ?? '-',
                'pangkat_golongan' => $h->pegawai?->pangkat_golongan ?? '-',
                'npwp' => $h->pegawai?->npwp ?? '-',
                'jabatan' => $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai',
                'nama_jabatan' => $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai',
                'grade' => $gradeNum,
                'kode_grade' => $kodeGrade,
                'nilai_grade' => (float) ($h->nilai_jabatan ?? $h->usulanJabatan?->jabatan?->grade?->nilai ?? 0),
                'p1_gross' => (float) $h->p1_gross,
                'total_potongan' => (float) $h->potongan_total,
                'p1_setelah_potongan' => (float) $h->p1_setelah_potongan,
                'bruto' => (float) $h->p1_setelah_potongan,
                'pajak' => (float) $h->pajak_pph21,
                'pajak_ter' => (float) $h->pajak_pph21,
                'tab_pajak' => 0,
                'p1_netto' => (float) $h->p1_netto,
                'netto' => (float) $h->p1_netto,
                'rekening' => $h->pegawai?->no_rekening ?? '-',
            ];
        });

        $periodeLabel = $this->formatPeriodeLabel($periodeKode);
        $nomorAmprah = $amprah?->nomor_amprah ?? ('AMP-' . $id);
        $totalBruto = (float) ($amprah?->total_bruto ?? $daftarPegawai->sum('bruto'));
        $totalPajak = (float) ($amprah?->total_pajak ?? $daftarPegawai->sum('pajak'));
        $totalNetto = (float) ($amprah?->total_netto ?? $daftarPegawai->sum('netto'));

        $payloadData = [
            'id' => (string) ($amprah?->id ?? $id),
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
            'total_pajak' => $totalPajak,
            'total_netto' => $totalNetto,
            'jumlah_pegawai' => $daftarPegawai->count(),
            'pegawai' => $daftarPegawai,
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

        return response()->json([
            'status' => 'success',
            'data' => $payloadData,
            'amprah' => $payloadData,
            'daftar_pegawai' => $daftarPegawai,
        ]);
    }
}
