<?php

namespace App\Http\Controllers\Pegawai;

use App\Http\Controllers\Controller;
use App\Models\HasilPerhitungan;
use App\Models\Pegawai;
use App\Models\Pengaduan;
use App\Models\PresensiBulanan;
use App\Services\PeriodeLockService;
use App\Services\PresensiHarianService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProfilController extends Controller
{
    protected function resolveProfilPegawai($akun): array
    {
        $nip = $akun?->NIP ?? '198803122015042001';
        $pegawai = ($akun && $akun->NIP) ? Pegawai::with(['unitKerja', 'jabatan.grade', 'grade'])->where('NIP', $akun->NIP)->first() : null;

        if (! $pegawai) {
            $pegawai = Pegawai::with(['unitKerja', 'jabatan.grade', 'grade'])->where('NIP', $nip)->first();
        }

        $unitNama = $pegawai?->unitKerja?->nama ?? 'Fakultas Teknologi Informasi';
        $jabatanNama = $pegawai?->jabatan?->nama_jabatan ?? ($pegawai?->jenis === 'Tendik' || $pegawai?->jenis === 'Tenaga Kependidikan' ? 'Pranata Komputer' : 'Lektor Kepala');
        $kodeGrade = $pegawai?->grade?->kode_grade ?? 'Grade 11';
        $gradeNum = (int) preg_replace('/\D/', '', $kodeGrade) ?: 11;

        $namaLengkap = $pegawai?->nama ?? 'Dr. Rina Maharani, M.T.';
        $nipFinal = $pegawai?->NIP ?? $nip;
        $jenisFinal = $pegawai?->jenis === 'Tendik' ? 'Tenaga Kependidikan' : ($pegawai?->jenis ?? 'Dosen');
        $pangkatFinal = $pegawai?->pangkat_golongan ?? 'Penata Tk. I III/d';
        $npwpFinal = $pegawai?->npwp ?: '';
        $statusFinal = ($pegawai?->status_tugas_belajar === 'tugas_belajar')
            ? 'Tugas Belajar'
            : ($pegawai?->status_kepegawaian ?? 'PNS');
        $rekeningFinal = $pegawai?->no_rekening ?: '';

        $inisial = collect(explode(' ', $namaLengkap))
            ->map(fn ($p) => strtoupper(substr(trim($p), 0, 1)))
            ->take(2)
            ->join('') ?: 'PG';

        return [
            'nip' => $nipFinal,
            'nama' => $namaLengkap,
            'inisial' => $inisial,
            'jenis' => $jenisFinal,
            'unit' => $unitNama,
            'jabatan' => $jabatanNama,
            'grade' => $gradeNum,
            'pangkat' => $pangkatFinal,
            'npwp' => $npwpFinal,
            'npwpSamar' => $npwpFinal,
            'status' => $statusFinal,
            'status_kepegawaian' => $pegawai?->status_kepegawaian ?? 'PNS',
            'status_tugas_belajar' => $pegawai?->status_tugas_belajar ?? 'aktif',
            'sk_tugas_belajar' => $pegawai?->sk_tugas_belajar,
            'rekening' => $rekeningFinal,
            'NIP' => $nipFinal,
            'Nama' => $namaLengkap,
            'JenisPegawai' => $jenisFinal,
            'NamaUnit' => $unitNama,
            'NamaJabatan' => $jabatanNama,
            'KodeGrade' => $kodeGrade,
            'Pangkat' => $pangkatFinal,
            'NPWP' => $npwpFinal,
            'StatusPegawai' => $statusFinal,
            'NoRekening' => $rekeningFinal,
            'NamaBank' => '',
        ];
    }

    public function show(Request $request): JsonResponse
    {
        $akun = $request->user();
        $profil = $this->resolveProfilPegawai($akun);

        return response()->json([
            'akun' => [
                'id' => $akun->id,
                'username' => $akun->username,
                'peran' => is_object($akun->peran) ? $akun->peran->value : (string) $akun->peran,
                'NIP' => $akun->NIP,
                'daftar_peran' => $akun->daftar_peran,
            ],
            'pegawai' => $profil,
            'profil' => $profil,
        ]);
    }

    public function dataBank(Request $request): JsonResponse
    {
        $akun = $request->user();
        $pegawai = $akun?->NIP ? Pegawai::where('NIP', $akun->NIP)->first() : null;

        return response()->json([
            'terhubung_pegawai' => (bool) $pegawai,
            'npwp' => $pegawai?->npwp ?? '',
            'no_rekening' => $pegawai?->no_rekening ?? '',
        ]);
    }

    public function updateDataBank(Request $request): JsonResponse
    {
        $akun = $request->user();
        $pegawai = $akun?->NIP ? Pegawai::where('NIP', $akun->NIP)->first() : null;

        if (! $pegawai) {
            return response()->json([
                'message' => 'Data pegawai untuk akun ini tidak ditemukan.',
            ], 404);
        }

        $validated = $request->validate([
            'npwp' => ['nullable', 'string', 'max:50'],
            'no_rekening' => ['nullable', 'string', 'max:100'],
        ]);

        $npwp = isset($validated['npwp']) && trim($validated['npwp']) !== '' ? trim($validated['npwp']) : null;
        $noRek = isset($validated['no_rekening']) && trim($validated['no_rekening']) !== '' ? trim($validated['no_rekening']) : null;

        $pegawai->update([
            'npwp' => $npwp,
            'no_rekening' => $noRek,
        ]);

        return response()->json([
            'message' => 'Data NPWP dan nomor rekening berhasil diperbarui.',
            'npwp' => $pegawai->npwp ?? '',
            'no_rekening' => $pegawai->no_rekening ?? '',
        ]);
    }

    public function beranda(Request $request): JsonResponse
    {
        $akun = $request->user();
        $profil = $this->resolveProfilPegawai($akun);
        $nip = $profil['NIP'];

        $slipTerbaru = HasilPerhitungan::where('NIP', $nip)
            ->whereNotNull('slip_terbit_at')
            ->orderByDesc('id')
            ->first();

        $pengaduanAktifCount = Pengaduan::where('NIP', $nip)
            ->where('status', '!=', 'Selesai')
            ->count();

        $periodeAktifKode = $slipTerbaru?->periode ?: PeriodeLockService::periodeBerjalan();
        $periodeAktifLabel = $this->formatPeriodeLabel((string) $periodeAktifKode);

        $slipFormatted = null;
        if ($slipTerbaru) {
            $idSlip = (string) ($slipTerbaru->periode ?: $slipTerbaru->id);
            $parts = explode('-', (string) $slipTerbaru->periode);
            $tahunSlip = $parts[0] ?? date('Y');
            $bulanSlip = $parts[1] ?? date('m');
            $nomorSlip = 'SLP-P1/'.$tahunSlip.'/'.$bulanSlip.'/'.str_pad((string) $slipTerbaru->id, 6, '0', STR_PAD_LEFT);
            $bruto = (float) ($slipTerbaru->p1_setelah_potongan ?? 0);
            $remP1 = (float) ($slipTerbaru->p1_pertimbang ?? $slipTerbaru->p1_gross ?? 0);
            $pengurangan = (float) ($slipTerbaru->pengurangan_rp ?? 0);
            $periodeSlipLabel = $this->formatPeriodeLabel((string) $slipTerbaru->periode);

            $slipFormatted = [
                'id' => $idSlip,
                'periode' => $periodeSlipLabel,
                'nomor' => $nomorSlip,
                'status' => 'Terverifikasi (Bruto)',
                'bruto' => $bruto,
                'IDSlip' => $idSlip,
                'Periode' => $periodeSlipLabel,
                'NomorSlip' => $nomorSlip,
                'StatusSlip' => 'Terverifikasi (Bruto)',
                'RemunerasiP1' => $remP1,
                'PenguranganKehadiran' => $pengurangan,
                'JumlahBruto' => $bruto,
            ];
        }

        $daftarPeriode = HasilPerhitungan::where('NIP', $nip)
            ->whereNotNull('slip_terbit_at')
            ->orderByDesc('id')
            ->pluck('periode')
            ->unique()
            ->map(fn ($p) => $this->formatPeriodeLabel((string) $p))
            ->values()
            ->all();

        if (empty($daftarPeriode)) {
            $daftarPeriode = [$periodeAktifLabel];
        }

        $presensiTerbaru = PresensiBulanan::with('presensiReport')
            ->where('NIP', $nip)
            ->orderByDesc('id')
            ->first();

        $rekapAbsensi = null;
        if ($presensiTerbaru && $presensiTerbaru->presensiReport) {
            $rep = $presensiTerbaru->presensiReport;
            $statusApp = $rep->status_approval ?? 'draft';
            $tlTotal = (int) (($presensiTerbaru->s1 ?? 0) + ($presensiTerbaru->s2 ?? 0) + ($presensiTerbaru->s3 ?? 0) + ($presensiTerbaru->s4 ?? 0) + ($presensiTerbaru->s5 ?? 0) + ($presensiTerbaru->s6 ?? 0));
            $pswTotal = (int) (($presensiTerbaru->pw1 ?? 0) + ($presensiTerbaru->pw2 ?? 0) + ($presensiTerbaru->pw3 ?? 0) + ($presensiTerbaru->pw4 ?? 0) + ($presensiTerbaru->pw5 ?? 0) + ($presensiTerbaru->pw6 ?? 0));
            $rekapAbsensi = [
                'periode' => $this->formatPeriodeLabel((string) $rep->periode),
                'periode_kode' => $rep->periode,
                'status_approval' => $statusApp,
                'bisa_pengaduan' => $statusApp !== 'disetujui',
                'hari_kerja' => (int) round((float) $presensiTerbaru->hari_kerja),
                'hadir' => (int) round((float) $presensiTerbaru->hadir),
                'tidak_hadir' => (int) round((float) $presensiTerbaru->tidak_hadir),
                'cuti_izin' => (int) round((float) $presensiTerbaru->cuti_izin),
                'tl_total' => $tlTotal,
                'psw_total' => $pswTotal,
                'jenis' => $profil['JenisPegawai'],
                'daily_cells' => $presensiTerbaru->daily_cells ?? null,
            ];
        }

        return response()->json([
            'pegawai' => $profil,
            'profil' => $profil,
            'periode_aktif' => $periodeAktifLabel,
            'daftar_periode' => $daftarPeriode,
            'slip_terbaru' => $slipFormatted,
            'rekap_absensi' => $rekapAbsensi,
            'pengaduan_aktif' => $pengaduanAktifCount,
        ]);
    }

    public function presensi(Request $request): JsonResponse
    {
        $user = $request->user();
        $nip = $user->NIP;

        if (! $nip) {
            return response()->json(['data' => []]);
        }

        $pegawai = Pegawai::where('NIP', $nip)->first();
        $jenisPegawai = $pegawai?->jenis ?? 'Dosen';

        $records = PresensiBulanan::with('presensiReport')
            ->where('NIP', $nip)
            ->orderByDesc('id')
            ->get()
            ->filter(fn ($pb) => $pb->presensiReport !== null);
        $penanda = app(PresensiHarianService::class)->penandaHarian($records);

        $records = $records
            ->map(function (PresensiBulanan $pb) use ($jenisPegawai, $penanda) {
                $rep = $pb->presensiReport;
                $statusApp = $rep->status_approval ?? 'draft';
                $tlDetail = [
                    (int) round((float) ($pb->s1 ?? 0)),
                    (int) round((float) ($pb->s2 ?? 0)),
                    (int) round((float) ($pb->s3 ?? 0)),
                    (int) round((float) ($pb->s4 ?? 0)),
                    (int) round((float) ($pb->s5 ?? 0)),
                    (int) round((float) ($pb->s6 ?? 0)),
                ];
                $pswDetail = [
                    (int) round((float) ($pb->pw1 ?? 0)),
                    (int) round((float) ($pb->pw2 ?? 0)),
                    (int) round((float) ($pb->pw3 ?? 0)),
                    (int) round((float) ($pb->pw4 ?? 0)),
                    (int) round((float) ($pb->pw5 ?? 0)),
                    (int) round((float) ($pb->pw6 ?? 0)),
                ];

                return [
                    'id' => $pb->id,
                    'periode' => $this->formatPeriodeLabel((string) $rep->periode),
                    'periode_kode' => $rep->periode,
                    'presensi_report_id' => $rep->id,
                    'bulan_absensi' => $rep->periode,
                    'status_approval' => $statusApp,
                    'bisa_pengaduan' => $statusApp !== 'disetujui',
                    'alasan_penolakan' => $rep->alasan_penolakan,
                    'hari_kerja' => (int) round((float) $pb->hari_kerja),
                    'hadir' => (int) round((float) $pb->hadir),
                    'tidak_hadir' => (int) round((float) $pb->tidak_hadir),
                    'cuti_izin' => (int) round((float) $pb->cuti_izin),
                    'cuti_sakit' => (int) round((float) $pb->cuti_sakit),
                    'cuti_tahunan' => (int) round((float) $pb->cuti_tahunan),
                    'izin' => (int) round((float) $pb->izin),
                    'tugas_kedinasan' => (int) round((float) $pb->tugas_kedinasan),
                    'tl_total' => array_sum($tlDetail),
                    'psw_total' => array_sum($pswDetail),
                    'tl_detail' => $tlDetail,
                    'psw_detail' => $pswDetail,
                    'jenis' => $jenisPegawai,
                    'daily_cells' => $pb->daily_cells ?? null,
                    'dikoreksi' => (bool) ($pb->dikoreksi ?? false),
                    'alasan_koreksi' => $pb->alasan_koreksi,
                    'penanda_harian' => (object) ($penanda[$pb->id] ?? []),
                ];
            })
            ->values();

        return response()->json([
            'data' => $records,
        ]);
    }
}
