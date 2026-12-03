<?php

namespace App\Http\Controllers\Bendahara;

use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AmprahController extends Controller
{
    /**
     * Dapatkan unit kerja aktif milik bendahara (Isolasi Unit Kerja Ketat)
     */
    protected function getBendaharaUnit($user): ?UnitKerja
    {
        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'bendahara')
            ->where('aktif', true)
            ->first();

        if (!$roleUnit || !$roleUnit->unit_id) {
            return null;
        }

        return UnitKerja::find($roleUnit->unit_id);
    }

    /**
     * Daftar dokumen amprah P1 untuk unit kerja bendahara
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (!$unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $pengajuanIds = PengajuanP1::where('unit_id', $unit->id)->pluck('id');

        $amprahList = Amprah::with('pengajuanP1')
            ->whereIn('pengajuan_id', $pengajuanIds)
            ->orderByDesc('tanggal_terbit')
            ->get();

        $formatted = $amprahList->map(fn ($a) => [
            'id' => (string) $a->id,
            'periode' => $this->formatPeriodeLabel((string) ($a->pengajuanP1?->periode ?? now()->format('Y-m'))),
            'nomor' => $a->nomor_amprah ?? '—',
            'kelompok' => $a->kelompok ?? 'Semua Pegawai',
            'jumlah' => (int) ($a->jumlah_pegawai ?? 0),
            'netto' => (float) ($a->total_netto ?? 0),
            'terbit' => $a->tanggal_terbit?->translatedFormat('d F Y') ?? '—',
            'tersedia' => in_array($a->status, ['terbit', 'dibayar']),
        ]);

        return response()->json([
            'unit' => [
                'id' => $unit->id,
                'nama' => $unit->nama,
            ],
            'data' => $formatted,
        ]);
    }

    /**
     * Detail satu dokumen amprah beserta daftar pegawai penerima
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (!$unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $amprah = Amprah::with('pengajuanP1')->where('id', $id)->first();
        $periodeKode = (string) ($amprah?->pengajuanP1?->periode ?? now()->format('Y-m'));

        // Ambil daftar pegawai unit yang masuk dalam hasil perhitungan amprah ini
        $hasilList = HasilPerhitungan::with(['pegawai.unitKerja', 'usulanJabatan.jabatan.grade'])
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unit->id))
            ->when($amprah?->pengajuan_id, fn ($q) => $q->where('pengajuan_id', $amprah->pengajuan_id))
            ->get()
            ->map(function ($h) {
                $kodeGrade = $h->usulanJabatan?->jabatan?->grade?->kode_grade ?? '10';
                $gradeNum = (int) preg_replace('/[^0-9]/', '', (string) $kodeGrade) ?: 10;

                return [
                    'nip' => $h->NIP,
                    'nama' => $h->pegawai?->nama ?? $h->NIP,
                    'pangkat' => $h->pegawai?->pangkat_golongan ?? '-',
                    'npwp' => $h->pegawai?->npwp ?? '-',
                    'jabatan' => $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai',
                    'grade' => $gradeNum,
                    'remGrade' => (float) ($h->nilai_jabatan ?? $h->usulanJabatan?->jabatan?->grade?->nilai ?? 0),
                    'remP1' => (float) $h->p1_gross,
                    'pengurangan' => (float) $h->potongan_total,
                    'bruto' => (float) $h->p1_setelah_potongan,
                    'pajak' => (float) $h->pajak_pph21,
                    'netto' => (float) $h->p1_netto,
                    'no_rekening' => $h->pegawai?->no_rekening ?? '-',
                ];
            });

        $periodeLabel = $this->formatPeriodeLabel($periodeKode);
        $bulanBayar = $periodeLabel;
        if (preg_match('/^(\d{4})-(\d{2})$/', $periodeKode, $m)) {
            $nextMonth = \Illuminate\Support\Carbon::createFromDate((int) $m[1], (int) $m[2], 1)->addMonth();
            $bulanBayar = $this->formatPeriodeLabel($nextMonth->format('Y-m'));
        }

        $totalRemP1 = (float) $hasilList->sum('remP1');
        $totalPengurangan = (float) $hasilList->sum('pengurangan');
        $totalBruto = (float) ($amprah?->total_bruto ?? $hasilList->sum('bruto'));
        $totalPajak = (float) ($amprah?->total_pajak ?? $hasilList->sum('pajak'));
        $totalNetto = (float) ($amprah?->total_netto ?? $hasilList->sum('netto'));
        $nomorAmprah = $amprah?->nomor_amprah ?? ('AMP-' . $id);
        $kelompok = $amprah?->kelompok ?? 'Semua Pegawai';
        $tglTerbit = $amprah?->tanggal_terbit?->translatedFormat('d F Y') ?? '-';

        return response()->json([
            'unit' => [
                'id' => $unit->id,
                'nama' => $unit->nama,
            ],
            'id' => (string) ($amprah?->id ?? $id),
            'nomor' => $nomorAmprah,
            'kelompok' => $kelompok,
            'periode' => $periodeLabel,
            'bulan_bayar' => $bulanBayar,
            'terbit' => $tglTerbit,
            'ppk_nama' => $amprah?->psk_nama ?? 'Pejabat Pembuat Komitmen (PPK)',
            'ppk_nip' => $amprah?->psk_nip ?? '-',
            'ringkasan' => [
                'pegawai' => $hasilList->count(),
                'remP1' => $totalRemP1,
                'pengurangan' => $totalPengurangan,
                'bruto' => $totalBruto,
                'pajak' => $totalPajak,
                'netto' => $totalNetto,
            ],
            'data' => $hasilList,
            'amprah' => [
                'id' => $id,
                'nomor' => $nomorAmprah,
                'kelompok' => $kelompok,
                'periode' => $periodeLabel,
                'tanggal_terbit' => $tglTerbit,
                'total_bruto' => $totalBruto,
                'total_pajak' => $totalPajak,
                'total_netto' => $totalNetto,
                'jumlah_pegawai' => $hasilList->count(),
            ],
            'daftar_pegawai' => $hasilList,
        ]);
    }
}
