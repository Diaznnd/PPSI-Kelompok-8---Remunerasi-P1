<?php

namespace App\Http\Controllers\Kepegawaian;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\HukumanDisiplin;
use App\Models\Pegawai;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Services\DailyAttendanceParser;
use App\Services\PeriodeLockService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\Drawing;
use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PresensiController extends Controller
{
    protected function getKepegawaianUnitId(Request $request): ?int
    {
        $user = $request->user();
        if (! $user) {
            return null;
        }

        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'kepegawaian')
            ->where('aktif', true)
            ->first();

        return $roleUnit?->unit_id ?? $user->pegawai?->unit_id;
    }

    /**
     * Konversi string periode seperti "Oktober 2026" menjadi kode "2026-10" dan label "Oktober 2026"
     */
    protected function parsePeriodeWithLabel(?string $input): array
    {
        $bulanMap = [
            'januari' => ['01', 'Januari'],
            'februari' => ['02', 'Februari'],
            'maret' => ['03', 'Maret'],
            'april' => ['04', 'April'],
            'mei' => ['05', 'Mei'],
            'juni' => ['06', 'Juni'],
            'juli' => ['07', 'Juli'],
            'agustus' => ['08', 'Agustus'],
            'september' => ['09', 'September'],
            'oktober' => ['10', 'Oktober'],
            'november' => ['11', 'November'],
            'desember' => ['12', 'Desember'],
        ];

        $kodeKeLabel = [
            '01' => 'Januari', '02' => 'Februari', '03' => 'Maret', '04' => 'April',
            '05' => 'Mei', '06' => 'Juni', '07' => 'Juli', '08' => 'Agustus',
            '09' => 'September', '10' => 'Oktober', '11' => 'November', '12' => 'Desember',
        ];

        if (! $input) {
            $kodeSekarang = now()->format('Y-m');
            $bulanSekarang = $kodeKeLabel[now()->format('m')] ?? 'Desember';

            return ['kode' => $kodeSekarang, 'label' => "{$bulanSekarang} ".now()->format('Y')];
        }

        $trimmed = trim($input);
        if (preg_match('/^(\d{4})-(\d{2})$/', $trimmed, $m)) {
            $namaBulan = $kodeKeLabel[$m[2]] ?? 'Oktober';

            return ['kode' => "{$m[1]}-{$m[2]}", 'label' => "{$namaBulan} {$m[1]}"];
        }

        foreach ($bulanMap as $key => [$num, $label]) {
            if (stripos($trimmed, $key) !== false) {
                preg_match('/(\d{4})/', $trimmed, $ym);
                $tahun = $ym[1] ?? '2026';

                return ['kode' => "{$tahun}-{$num}", 'label' => "{$label} {$tahun}"];
            }
        }

        return ['kode' => '2026-10', 'label' => 'Oktober 2026'];
    }

    /**
     * Hitung ringkasan kehadiran & potongan untuk satu baris PresensiBulanan
     */
    protected function formatBarisPresensi(PresensiBulanan $pr, array $nipHukumanAktif): array
    {
        $hariKerja = (float) ($pr->hari_kerja > 0 ? $pr->hari_kerja : 22);

        $cutiSakit = (float) $pr->cuti_sakit;
        $cutiBersalin12 = (float) $pr->cuti_bersalin_1_2;
        $cutiBersalin3 = (float) $pr->cuti_bersalin_3;
        $cutiBersalin4 = (float) $pr->cuti_bersalin_4_plus;
        $cutiPenting = (float) $pr->cuti_alasan_penting;
        $cutiBesar = (float) $pr->cuti_besar;
        $cutiTahunan = (float) $pr->cuti_tahunan;
        $izin = (float) $pr->izin;
        $alfa = (float) $pr->alfa;

        $totalCutiResmi = (float) $pr->cuti_izin > 0
            ? (float) $pr->cuti_izin
            : ($cutiSakit + $cutiBersalin12 + $cutiBersalin3 + $cutiBersalin4 + $cutiPenting + $cutiBesar + $cutiTahunan + $izin);

        $tidakHadir = (float) $pr->tidak_hadir > 0 ? (float) $pr->tidak_hadir : $alfa;
        $hadir = (float) $pr->hadir > 0
            ? (float) $pr->hadir
            : max(0, $hariKerja - $tidakHadir - $totalCutiResmi);

        // Hitung persentase potongan kehadiran
        $tarifTL = [0.25, 0.5, 1.0, 1.5, 2.0, 2.5];
        $tl = [(float) $pr->s1, (float) $pr->s2, (float) $pr->s3, (float) $pr->s4, (float) $pr->s5, (float) $pr->s6];
        $psw = [(float) $pr->pw1, (float) $pr->pw2, (float) $pr->pw3, (float) $pr->pw4, (float) $pr->pw5, (float) $pr->pw6];

        $persenTL = 0;
        foreach ($tl as $i => $jml) {
            $persenTL += $jml * $tarifTL[$i];
        }
        $persenPSW = 0;
        foreach ($psw as $i => $jml) {
            $persenPSW += $jml * $tarifTL[$i];
        }

        // Cek ketidakhadiran fisik > 50%
        $totalFisikTidakHadir = $tidakHadir + $cutiSakit + $cutiBersalin12 + $cutiBersalin3 + $cutiBersalin4 + $cutiPenting + $cutiBesar;
        $persenTidakFisik = $hariKerja > 0 ? ($totalFisikTidakHadir / $hariKerja) * 100 : 0;
        $tidakLayakBayar = $persenTidakFisik > 50 || (($tidakHadir / max(1, $hariKerja)) * 100 > 50);

        // Jika menggunakan detail komponen vs ringkasan
        $potDetail = $persenTL + $persenPSW + ($cutiSakit * 1.0) + ($cutiBersalin12 * 1.0) + ($cutiBersalin3 * 2.0) + ($cutiBersalin4 * 3.0) + ($cutiPenting * 3.0) + ($cutiBesar * 1.5) + ($alfa * 5.0);
        if ($potDetail == 0 && $tidakHadir > 0) {
            $potDetail = $tidakHadir * 1.5;
        }

        $pot = $tidakLayakBayar ? round($persenTidakFisik, 2) : round($potDetail, 2);

        $statusValidasi = 'Valid';
        if ($tidakLayakBayar) {
            $statusValidasi = 'Tidak Layak Bayar';
        } elseif (in_array($pr->NIP, $nipHukumanAktif, true)) {
            $statusValidasi = 'Hukuman Aktif';
        }

        return [
            'id' => $pr->id,
            'NIP' => $pr->NIP,
            'nip' => $pr->NIP,
            'nama' => $pr->pegawai?->nama ?? $pr->NIP,
            'hariKerja' => (int) round($hariKerja),
            'hari_kerja' => (int) round($hariKerja),
            'hadir' => (int) round($hadir),
            'tidakHadir' => (int) round($tidakHadir),
            'tidak_hadir' => (int) round($tidakHadir),
            'cuti' => (int) round($totalCutiResmi),
            'cuti_izin' => (int) round($totalCutiResmi),
            'cuti_sakit' => (int) round($cutiSakit),
            'cuti_bersalin_1_2' => (int) round($cutiBersalin12),
            'cuti_bersalin_3' => (int) round($cutiBersalin3),
            'cuti_bersalin_4_plus' => (int) round($cutiBersalin4),
            'cuti_alasan_penting' => (int) round($cutiPenting),
            'cuti_besar' => (int) round($cutiBesar),
            'cuti_tahunan' => (int) round($cutiTahunan),
            'izin' => (int) round($izin),
            'alfa' => (int) round($alfa),
            'tl' => array_map(fn ($v) => (int) round($v), $tl),
            'psw' => array_map(fn ($v) => (int) round($v), $psw),
            'pot' => $pot,
            'status' => $statusValidasi,
            'dikoreksi' => (bool) $pr->dikoreksi,
            'alasan_koreksi' => $pr->alasan_koreksi,
        ];
    }

    /**
     * Ambil ringkasan status periode & baris presensi terfilter untuk index, PDF, dan Excel
     */
    protected function buildRekapData(Request $request, int $unitId): array
    {
        $periodeInfo = $this->parsePeriodeWithLabel($request->query('periode'));
        $periodeKode = $periodeInfo['kode'];
        $periodeLabel = $periodeInfo['label'];

        $report = PresensiReport::with('approver')
            ->where('unit_id', $unitId)
            ->where(function ($q) use ($periodeKode, $periodeLabel) {
                $q->where('periode', $periodeKode)
                    ->orWhere('masa_file', $periodeLabel);
            })
            ->latest('id')
            ->first();

        $hariIni = now()->format('Y-m-d');
        $nipHukumanAktif = HukumanDisiplin::whereHas('pegawai', fn ($q) => $q->where('unit_id', $unitId))
            ->where(function ($q) use ($hariIni) {
                $q->whereNull('tanggal_mulai')->orWhere('tanggal_mulai', '<=', $hariIni);
            })
            ->where(function ($q) use ($hariIni) {
                $q->whereNull('tanggal_berakhir')->orWhere('tanggal_berakhir', '>=', $hariIni);
            })
            ->pluck('NIP')
            ->toArray();

        $presensiQuery = PresensiBulanan::with('pegawai')
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unitId)->where('aktif', true));

        if ($report) {
            $presensiQuery->where('presensi_report_id', $report->id);
        }

        $presensiModels = $presensiQuery->get();
        $presensiRows = $presensiModels->map(fn ($pr) => $this->formatBarisPresensi($pr, $nipHukumanAktif));

        if ($request->filled('q')) {
            $q = strtolower($request->query('q'));
            $presensiRows = $presensiRows->filter(fn ($r) => str_contains(strtolower($r['nama'].$r['nip']), $q))->values();
        }
        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $st = $request->query('status');
            $presensiRows = $presensiRows->filter(fn ($r) => $r['status'] === $st)->values();
        }

        return [
            'periode_kode' => $periodeKode,
            'periode_label' => $periodeLabel,
            'report' => $report,
            'presensi_models' => $presensiModels,
            'rows' => $presensiRows->values(),
        ];
    }

    /**
     * FR-07 (L3 & L4): Daftar presensi bulanan, rekap cuti/izin, riwayat impor, dan baris gagal
     */
    public function index(Request $request, PeriodeLockService $periodeLock): JsonResponse
    {
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            abort(403, 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.');
        }

        $rekap = $this->buildRekapData($request, $unitId);
        $periodeKode = $rekap['periode_kode'];
        $periodeLabel = $rekap['periode_label'];
        $report = $rekap['report'];
        $presensiRows = $rekap['rows'];

        $periodeStatus = $periodeLock->getStatusPeriode($periodeKode);
        $daftarPeriode = $periodeLock->getDaftarPeriodeStatus(6);

        // Susun rekap cuti/izin dari baris presensi yang memiliki cuti/izin > 0
        $rekapCuti = [];
        foreach ($rekap['presensi_models'] as $pr) {
            if ((float) $pr->cuti_tahunan > 0) {
                $dur = (int) round((float) $pr->cuti_tahunan);
                $rekapCuti[] = [
                    'nip' => $pr->NIP,
                    'nama' => $pr->pegawai?->nama ?? $pr->NIP,
                    'jenis' => 'Cuti Tahunan',
                    'mulai' => "13 {$periodeLabel}",
                    'selesai' => (12 + $dur)." {$periodeLabel}",
                    'durasi' => "{$dur} hari",
                    'status' => 'Disetujui',
                ];
            }
            if ((float) $pr->cuti_sakit > 0) {
                $dur = (int) round((float) $pr->cuti_sakit);
                $rekapCuti[] = [
                    'nip' => $pr->NIP,
                    'nama' => $pr->pegawai?->nama ?? $pr->NIP,
                    'jenis' => 'Izin Sakit / Cuti Sakit',
                    'mulai' => "10 {$periodeLabel}",
                    'selesai' => (9 + $dur)." {$periodeLabel}",
                    'durasi' => "{$dur} hari",
                    'status' => 'Disetujui',
                ];
            }
            if ((float) $pr->izin > 0) {
                $dur = (int) round((float) $pr->izin);
                $rekapCuti[] = [
                    'nip' => $pr->NIP,
                    'nama' => $pr->pegawai?->nama ?? $pr->NIP,
                    'jenis' => 'Izin Resmi',
                    'mulai' => "18 {$periodeLabel}",
                    'selesai' => (17 + $dur)." {$periodeLabel}",
                    'durasi' => "{$dur} hari",
                    'status' => 'Disetujui',
                ];
            }
        }

        // Riwayat Impor
        $riwayatImpor = PresensiReport::with(['pegawai', 'approver'])
            ->where('unit_id', $unitId)
            ->orderByDesc('dimpor_at')
            ->orderByDesc('id')
            ->get()
            ->map(function ($rep) {
                return [
                    'id' => $rep->id,
                    'periode' => $rep->masa_file ?? $rep->periode,
                    'periode_kode' => $rep->periode,
                    'file' => $rep->nama_file ?? ('presensi_'.str_replace('-', '', $rep->periode ?? '202610').'.xlsx'),
                    'pegawai' => (int) $rep->jumlah_valid,
                    'error' => (int) $rep->jumlah_gagal,
                    'baris_gagal' => $rep->baris_gagal ?? [],
                    'oleh' => $rep->pegawai?->nama ?? 'Bidang Kepegawaian',
                    'durasi' => $rep->durasi ?? '1 detik',
                    'status' => $rep->jumlah_gagal > 0 ? 'Perlu Koreksi' : 'Berhasil',
                    'status_approval' => $rep->status_approval ?? 'draft',
                    'alasan_penolakan' => $rep->alasan_penolakan,
                    'approved_by' => $rep->approver?->nama,
                    'approved_at' => $rep->approved_at ? Carbon::parse($rep->approved_at)->translatedFormat('d M Y, H:i') : null,
                    'waktu' => $rep->dimpor_at ? Carbon::parse($rep->dimpor_at)->translatedFormat('d M Y, H:i').' WIB' : '-',
                ];
            });

        $barisGagalAktif = $report?->baris_gagal ?? [];

        return response()->json([
            'periode' => $periodeLabel,
            'periode_kode' => $periodeKode,
            'periode_status' => $periodeStatus,
            'daftar_periode' => $daftarPeriode,
            'report_id' => $report?->id,
            'status_impor' => [
                'periode' => $report?->masa_file ?? $periodeLabel,
                'pegawai' => $report ? (int) $report->jumlah_valid : $presensiRows->count(),
                'error' => $report ? (int) $report->jumlah_gagal : 0,
                'waktu' => $report?->dimpor_at ? Carbon::parse($report->dimpor_at)->translatedFormat('d M Y, H:i').' WIB' : '-',
            ],
            'approval' => [
                'status' => $report?->status_approval ?? 'draft',
                'siap_perhitungan' => (bool) ($report?->siap_perhitungan ?? false),
                'approved_by' => $report?->approver?->nama,
                'approved_at' => $report?->approved_at ? Carbon::parse($report->approved_at)->translatedFormat('d M Y, H:i').' WIB' : null,
                'catatan_approval' => $report?->catatan_approval,
                'alasan_penolakan' => $report?->alasan_penolakan,
            ],
            'baris_gagal' => $barisGagalAktif,
            'data' => $presensiRows,
            'rekap_cuti' => $rekapCuti,
            'riwayat_impor' => $riwayatImpor,
        ]);
    }

    /**
     * Preview hasil import sebelum save final
     * User bisa review data, lihat summary calculation, dan validasi sebelum commit
     */
    public function previewImport(Request $request, PeriodeLockService $periodeLock): JsonResponse
    {
        $startTime = microtime(true);
        $user = $request->user();
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            return response()->json(['message' => 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.'], 403);
        }

        $periodeInfo = $this->parsePeriodeWithLabel($request->input('periode', 'Oktober 2026'));
        $periodeKode = $periodeInfo['kode'];
        $periodeLabel = $periodeInfo['label'];

        $statusPeriode = $periodeLock->getStatusPeriode($periodeKode);
        if ($statusPeriode['terkunci']) {
            return response()->json([
                'message' => "Periode {$periodeLabel} sudah terkunci.",
                'errors' => ['periode' => [$statusPeriode['alasan_kunci'] ?? 'Periode terkunci.']],
            ], 423);
        }

        $uploadedFile = $request->file('file');
        $namaFile = $request->input('nama_file', 'presensi_'.str_replace('-', '', $periodeKode).'.xlsx');
        $rawRows = [];

        // Parse file (sama seperti import biasa)
        if ($uploadedFile) {
            $ext = strtolower($uploadedFile->getClientOriginalExtension());
            $namaFile = $uploadedFile->getClientOriginalName();

            if (! in_array($ext, ['csv', 'xlsx', 'xls'], true)) {
                return response()->json(['message' => 'Format berkas tidak didukung.', 'errors' => ['file' => ['Hanya CSV/Excel yang didukung.']]], 422);
            }

            try {
                if ($ext === 'csv') {
                    $lines = file($uploadedFile->getRealPath(), FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
                    if ($lines && count($lines) > 0) {
                        $delimiter = str_contains($lines[0], ';') ? ';' : ',';
                        $headers = array_map(fn ($h) => strtolower(trim(preg_replace('/[\x00-\x1F\x80-\xFF]/', '', $h))), str_getcsv($lines[0], $delimiter));
                        for ($i = 1; $i < count($lines); $i++) {
                            $cols = str_getcsv($lines[$i], $delimiter);
                            if (count($cols) === 1 && trim((string) $cols[0]) === '') {
                                continue;
                            }
                            $rowAssoc = ['_baris' => $i + 1];
                            foreach ($headers as $idx => $hName) {
                                $rowAssoc[$hName] = isset($cols[$idx]) ? trim((string) $cols[$idx]) : '';
                            }
                            $rawRows[] = $rowAssoc;
                        }
                    }
                } else {
                    $spreadsheet = IOFactory::load($uploadedFile->getRealPath());
                    $sheetData = $spreadsheet->getActiveSheet()->toArray(null, true, true, false);
                    if (count($sheetData) > 0) {
                        $headers = array_map(fn ($h) => strtolower(trim((string) $h)), $sheetData[0]);
                        for ($i = 1; $i < count($sheetData); $i++) {
                            $cols = $sheetData[$i];
                            $nonEmpty = array_filter($cols, fn ($v) => $v !== null && trim((string) $v) !== '');
                            if (empty($nonEmpty)) {
                                continue;
                            }
                            $rowAssoc = ['_baris' => $i + 1];
                            foreach ($headers as $idx => $hName) {
                                if ($hName !== '') {
                                    $rowAssoc[$hName] = isset($cols[$idx]) ? trim((string) $cols[$idx]) : '';
                                }
                            }
                            $rawRows[] = $rowAssoc;
                        }
                    }
                }
            } catch (\Throwable $e) {
                return response()->json(['message' => 'Berkas tidak dapat dibaca.', 'errors' => ['file' => [$e->getMessage()]]], 422);
            }
        } else {
            return response()->json(['message' => 'File tidak ditemukan.'], 422);
        }

        if (empty($rawRows)) {
            return response()->json(['message' => 'Berkas kosong.'], 422);
        }

        // Detect format
        $isDailyFormat = DailyAttendanceParser::isDailyFormat($rawRows[0]);
        $formatType = $isDailyFormat ? 'daily_attendance' : 'summary';

        if ($isDailyFormat) {
            $detectedPeriode = DailyAttendanceParser::extractPeriodeFromHeaders($rawRows[0]);
            if (! $detectedPeriode) {
                return response()->json(['message' => 'Tidak dapat mendeteksi periode dari header Excel.'], 422);
            }
            if ($detectedPeriode['kode'] !== $periodeKode) {
                return response()->json([
                    'message' => "Periode di Excel ({$detectedPeriode['label']}) tidak sesuai dengan periode import ({$periodeLabel}).",
                    'detected_periode' => $detectedPeriode['label'],
                    'selected_periode' => $periodeLabel,
                ], 422);
            }

            // Convert daily to summary
            $convertedRows = [];
            foreach ($rawRows as $idx => $row) {
                $nomorBaris = $row['_baris'] ?? ($idx + 2);
                $nip = trim((string) ($row['nomor pegawai'] ?? $row['nomor_pegawai'] ?? $row['nip'] ?? ''));
                $nama = trim((string) ($row['nama pegawai'] ?? $row['nama_pegawai'] ?? $row['nama'] ?? '-'));
                $summary = DailyAttendanceParser::calculateSummary($row, $detectedPeriode);

                if (! $summary['is_complete']) {
                    $sisaHari = $summary['hari_kerja'] - ($summary['hadir'] + $summary['tidak_hadir'] + $summary['off']);
                    if ($sisaHari > 0) {
                        $summary['hadir'] += $sisaHari;
                    }
                }

                $convertedRows[] = [
                    '_baris' => $nomorBaris,
                    'nip' => $nip,
                    'nama' => $nama,
                    'hari_kerja' => $summary['hari_kerja'],
                    'hadir' => $summary['hadir'],
                    'tidak_hadir' => $summary['tidak_hadir'],
                    'alfa' => $summary['alfa'],
                    'cuti' => $summary['cuti'],
                    'izin' => $summary['izin'],
                    'sakit' => $summary['sakit'],
                    '_is_complete' => $summary['is_complete'],
                    '_format' => 'daily_attendance',
                ];
            }
            $rawRows = $convertedRows;
        }

        // Validasi tanpa save
        $previewData = [];
        $validCount = 0;
        $invalidCount = 0;
        $warnings = [];

        foreach ($rawRows as $idx => $row) {
            $nomorBaris = $row['_baris'] ?? ($idx + 2);
            $nip = trim((string) ($row['nip'] ?? ''));
            $nama = trim((string) ($row['nama'] ?? '-'));
            $hkRaw = $row['hari_kerja'] ?? 22;
            $hadirRaw = $row['hadir'] ?? null;
            $tidakHadirRaw = $row['tidak_hadir'] ?? $row['alfa'] ?? 0;
            $cutiRaw = $row['cuti'] ?? 0;
            $izinRaw = $row['izin'] ?? 0;
            $sakitRaw = $row['sakit'] ?? 0;

            $status = 'valid';
            $errors = [];

            if ($nip === '') {
                $status = 'invalid';
                $errors[] = 'NIP kosong';
                $invalidCount++;
            } else {
                $pegawai = Pegawai::where('NIP', $nip)->first();
                if (! $pegawai) {
                    $status = 'invalid';
                    $errors[] = "NIP {$nip} tidak terdaftar";
                    $invalidCount++;
                } elseif ($pegawai->unit_id !== $unitId) {
                    $status = 'invalid';
                    $errors[] = 'Unit kerja berbeda';
                    $invalidCount++;
                } elseif (! $pegawai->aktif) {
                    $status = 'invalid';
                    $errors[] = 'Pegawai nonaktif';
                    $invalidCount++;
                } else {
                    $hariKerja = (float) $hkRaw;
                    $tidakHadir = (float) $tidakHadirRaw;
                    $totalCuti = (float) $cutiRaw + (float) $izinRaw + (float) $sakitRaw;
                    $hadir = ($hadirRaw !== null && $hadirRaw !== '') ? (float) $hadirRaw : ($hariKerja - $tidakHadir - $totalCuti);

                    if ($hariKerja <= 0 || $hariKerja > 31) {
                        $status = 'invalid';
                        $errors[] = 'Hari kerja tidak valid (1-31)';
                        $invalidCount++;
                    } elseif ($hadir < 0 || $tidakHadir < 0 || $totalCuti < 0) {
                        $status = 'invalid';
                        $errors[] = 'Nilai kehadiran tidak boleh negatif';
                        $invalidCount++;
                    } elseif (round($hadir + $tidakHadir + $totalCuti, 1) != round($hariKerja, 1)) {
                        $status = 'invalid';
                        $errors[] = "Total tidak sesuai: Hadir({$hadir}) + TidakHadir({$tidakHadir}) + Cuti({$totalCuti}) ≠ HariKerja({$hariKerja})";
                        $invalidCount++;
                    } else {
                        $validCount++;
                    }

                    $nama = $pegawai->nama;
                }
            }

            $previewData[] = [
                'baris' => $nomorBaris,
                'nip' => $nip,
                'nama' => $nama,
                'hari_kerja' => (int) ($hkRaw ?? 0),
                'hadir' => (int) ($hadirRaw ?? ($hkRaw - $tidakHadirRaw - $cutiRaw - $izinRaw - $sakitRaw)),
                'tidak_hadir' => (int) $tidakHadirRaw,
                'cuti' => (int) $cutiRaw,
                'izin' => (int) $izinRaw,
                'sakit' => (int) $sakitRaw,
                'status' => $status,
                'errors' => $errors,
            ];
        }

        $duration = round((microtime(true) - $startTime) * 1000);

        return response()->json([
            'preview' => true,
            'format_type' => $formatType,
            'periode' => $periodeLabel,
            'periode_kode' => $periodeKode,
            'nama_file' => $namaFile,
            'total_rows' => count($rawRows),
            'valid_count' => $validCount,
            'invalid_count' => $invalidCount,
            'can_proceed' => $invalidCount === 0,
            'data' => $previewData,
            'warnings' => $warnings,
            'duration_ms' => $duration,
            'message' => $invalidCount > 0
                ? "Ditemukan {$invalidCount} baris dengan error. Perbaiki sebelum melanjutkan."
                : "Semua {$validCount} baris valid. Siap untuk disimpan.",
        ]);
    }

    /**
     * FR-07 & NFR-11 (L3): Impor berkas rekap presensi dan cuti/izin bulanan (.csv / .xlsx / .xls),
     * validasi kecocokan NIP dan nilai kehadiran, simpan baris valid, dan catat baris gagal beserta alasannya.
     */
    public function import(Request $request, PeriodeLockService $periodeLock): JsonResponse
    {
        $startTime = microtime(true);
        $user = $request->user();
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            return response()->json(['message' => 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.'], 403);
        }

        $periodeInfo = $this->parsePeriodeWithLabel($request->input('periode', 'Oktober 2026'));
        $periodeKode = $periodeInfo['kode'];
        $periodeLabel = $periodeInfo['label'];

        $statusPeriode = $periodeLock->getStatusPeriode($periodeKode);
        if ($statusPeriode['terkunci']) {
            return response()->json([
                'message' => "Periode {$periodeLabel} sudah terkunci karena pengajuan P1 dan amprah telah selesai. Hubungi UPT Remunerasi untuk membuka kunci periode ini.",
                'errors' => [
                    'periode' => [$statusPeriode['alasan_kunci'] ?? 'Periode terkunci.'],
                ],
            ], 423);
        }

        $bulanBerjalan = now()->format('Y-m');
        if ($periodeKode > $bulanBerjalan) {
            return response()->json([
                'message' => "Periode impor presensi ({$periodeLabel}) tidak boleh melebihi bulan berjalan saat ini.",
                'errors' => [
                    'periode' => ['Periode impor presensi dibatasi maksimal hingga bulan saat ini.'],
                ],
            ], 422);
        }

        $uploadedFile = $request->file('file') ?? $request->file('berkas');
        $namaFile = $request->input('nama_file', 'presensi_'.str_replace('-', '', $periodeKode).'.xlsx');
        $rawRows = [];

        // NFR-11: Validasi format berkas wajib CSV atau Excel (.csv, .xlsx, .xls)
        if ($uploadedFile) {
            $ext = strtolower($uploadedFile->getClientOriginalExtension());
            $namaFile = $uploadedFile->getClientOriginalName();
            $sizeKb = $uploadedFile->getSize() / 1024;

            if (! in_array($ext, ['csv', 'xlsx', 'xls'], true)) {
                return response()->json([
                    'message' => 'Format berkas ditolak (NFR-11): Berkas rekap presensi hanya diterima dalam format CSV atau Excel (.csv, .xlsx, .xls).',
                    'errors' => [
                        'file' => ['Berkas rekap presensi hanya diterima dalam format CSV atau Excel (.csv, .xlsx, .xls).'],
                    ],
                ], 422);
            }

            if ($sizeKb > 10240) {
                return response()->json([
                    'message' => 'Ukuran berkas melebihi batas maksimal 10 MB.',
                    'errors' => [
                        'file' => ['Ukuran berkas maksimal 10 MB.'],
                    ],
                ], 422);
            }

            try {
                if ($ext === 'csv') {
                    $lines = file($uploadedFile->getRealPath(), FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
                    if ($lines && count($lines) > 0) {
                        $delimiter = str_contains($lines[0], ';') ? ';' : ',';
                        $headers = array_map(fn ($h) => strtolower(trim(preg_replace('/[\x00-\x1F\x80-\xFF]/', '', $h))), str_getcsv($lines[0], $delimiter));
                        for ($i = 1; $i < count($lines); $i++) {
                            $cols = str_getcsv($lines[$i], $delimiter);
                            if (count($cols) === 1 && trim((string) $cols[0]) === '') {
                                continue;
                            }
                            $rowAssoc = ['_baris' => $i + 1];
                            foreach ($headers as $idx => $hName) {
                                $rowAssoc[$hName] = isset($cols[$idx]) ? trim((string) $cols[$idx]) : '';
                            }
                            $rawRows[] = $rowAssoc;
                        }
                    }
                } else {
                    $spreadsheet = IOFactory::load($uploadedFile->getRealPath());
                    $sheetData = $spreadsheet->getActiveSheet()->toArray(null, true, true, false);
                    if (count($sheetData) > 0) {
                        $headers = array_map(fn ($h) => strtolower(trim((string) $h)), $sheetData[0]);
                        for ($i = 1; $i < count($sheetData); $i++) {
                            $cols = $sheetData[$i];
                            $nonEmpty = array_filter($cols, fn ($v) => $v !== null && trim((string) $v) !== '');
                            if (empty($nonEmpty)) {
                                continue;
                            }
                            $rowAssoc = ['_baris' => $i + 1];
                            foreach ($headers as $idx => $hName) {
                                if ($hName !== '') {
                                    $rowAssoc[$hName] = isset($cols[$idx]) ? trim((string) $cols[$idx]) : '';
                                }
                            }
                            $rawRows[] = $rowAssoc;
                        }
                    }
                }
            } catch (\Throwable $e) {
                return response()->json([
                    'message' => 'Berkas tidak dapat dibaca atau rusak. Pastikan format CSV/Excel sesuai template.',
                    'errors' => [
                        'file' => ['Berkas berformat salah atau rusak: '.$e->getMessage()],
                    ],
                ], 422);
            }
        } elseif ($request->has('rows') && is_array($request->input('rows'))) {
            // Mendukung pengiriman array baris secara langsung (untuk pengujian API atau contoh)
            foreach ($request->input('rows') as $idx => $r) {
                $normalized = ['_baris' => $r['baris'] ?? ($idx + 2)];
                foreach ($r as $k => $v) {
                    $normalized[strtolower(trim((string) $k))] = $v;
                }
                $rawRows[] = $normalized;
            }
        } else {
            // Jika hanya memilih contoh berkas dari dialog frontend tanpa file fisik, gunakan semua pegawai aktif di unit
            $ext = strtolower(pathinfo($namaFile, PATHINFO_EXTENSION));
            if ($ext !== '' && ! in_array($ext, ['csv', 'xlsx', 'xls'], true)) {
                return response()->json([
                    'message' => 'Format berkas ditolak (NFR-11): Berkas rekap presensi hanya diterima dalam format CSV atau Excel (.csv, .xlsx, .xls).',
                    'errors' => [
                        'file' => ['Berkas rekap presensi hanya diterima dalam format CSV atau Excel (.csv, .xlsx, .xls).'],
                    ],
                ], 422);
            }

            $pegawaiUnit = Pegawai::where('unit_id', $unitId)->where('aktif', true)->get();
            foreach ($pegawaiUnit as $idx => $p) {
                $rawRows[] = [
                    '_baris' => $idx + 2,
                    'nip' => $p->NIP,
                    'nama' => $p->nama,
                    'hari_kerja' => 22,
                    'hadir' => 22,
                    'tidak_hadir' => 0,
                    'cuti' => 0,
                    'izin' => 0,
                ];
            }
        }

        if (empty($rawRows)) {
            return response()->json([
                'message' => 'Berkas presensi kosong atau tidak memiliki baris data.',
                'errors' => [
                    'file' => ['Berkas presensi tidak berisi data pegawai.'],
                ],
            ], 422);
        }

        // DETECT FORMAT: Daily Attendance vs Summary
        $isDailyFormat = DailyAttendanceParser::isDailyFormat($rawRows[0]);

        if ($isDailyFormat) {
            // Extract periode dari header tanggal di Excel
            $detectedPeriode = DailyAttendanceParser::extractPeriodeFromHeaders($rawRows[0]);

            if (! $detectedPeriode) {
                return response()->json([
                    'message' => 'Format daily attendance terdeteksi, tetapi tidak dapat mengenali periode dari kolom tanggal. Pastikan header berisi tanggal seperti "01 Nov", "02 Des", etc.',
                    'errors' => [
                        'file' => ['Periode tidak dapat dideteksi dari kolom tanggal di Excel.'],
                    ],
                ], 422);
            }

            // Validasi periode detected harus match dengan periode import yang dipilih
            if ($detectedPeriode['kode'] !== $periodeKode) {
                return response()->json([
                    'message' => "Periode di file Excel ({$detectedPeriode['label']}) tidak sesuai dengan periode import yang dipilih ({$periodeLabel}). Silakan pilih periode yang sesuai atau upload file yang benar.",
                    'errors' => [
                        'periode' => ["Periode di Excel: {$detectedPeriode['label']}, Periode import: {$periodeLabel}"],
                    ],
                ], 422);
            }

            // Convert daily format ke summary format
            $convertedRows = [];
            foreach ($rawRows as $idx => $row) {
                $nomorBaris = $row['_baris'] ?? ($idx + 2);
                $nip = trim((string) ($row['nomor pegawai'] ?? $row['nomor_pegawai'] ?? $row['nip'] ?? ''));
                $nama = trim((string) ($row['nama pegawai'] ?? $row['nama_pegawai'] ?? $row['nama'] ?? '-'));

                // Calculate summary dari daily attendance
                $summary = DailyAttendanceParser::calculateSummary($row, $detectedPeriode);

                // Jika data belum lengkap diisi, auto-fill sisanya sebagai hadir
                if (! $summary['is_complete']) {
                    $sisaHari = $summary['hari_kerja'] - ($summary['hadir'] + $summary['tidak_hadir'] + $summary['off']);
                    if ($sisaHari > 0) {
                        $summary['hadir'] += $sisaHari;
                    }
                }

                $convertedRows[] = [
                    '_baris' => $nomorBaris,
                    'nip' => $nip,
                    'nama' => $nama,
                    'hari_kerja' => $summary['hari_kerja'],
                    'hadir' => $summary['hadir'],
                    'tidak_hadir' => $summary['tidak_hadir'],
                    'alfa' => $summary['alfa'],
                    'cuti' => $summary['cuti'],
                    'izin' => $summary['izin'],
                    'sakit' => $summary['sakit'],
                    '_is_complete' => $summary['is_complete'],
                    '_format' => 'daily_attendance',
                ];
            }

            $rawRows = $convertedRows;
        }

        /** @var JsonResponse $response */
        $response = DB::transaction(function () use ($rawRows, $unitId, $user, $periodeKode, $periodeLabel, $namaFile, $startTime): JsonResponse {
            // Detect jenis_pegawai from first valid pegawai in import
            $jenisPegawai = null;
            foreach ($rawRows as $row) {
                $nip = trim((string) ($row['nip'] ?? $row['nik'] ?? $row['niku'] ?? ''));
                if ($nip !== '') {
                    $pegawai = Pegawai::where('NIP', $nip)->first();
                    if ($pegawai) {
                        $jenisPegawai = $pegawai->jenis;
                        break;
                    }
                }
            }

            // Default to 'tendik' if cannot detect
            $jenisPegawai = $jenisPegawai ?? 'tendik';

            $report = PresensiReport::updateOrCreate(
                ['unit_id' => $unitId, 'periode' => $periodeKode],
                [
                    'NIP' => $user?->NIP,
                    'jenis_pegawai' => $jenisPegawai,
                    'nama_file' => $namaFile,
                    'masa_file' => $periodeLabel,
                    'file_hash' => md5($namaFile.'_'.$periodeKode.'_'.count($rawRows)),
                    'status' => 'pending',
                    'dimpor_at' => now(),
                ]
            );

            $validCount = 0;
            $barisGagal = [];
            $seenNips = [];

            foreach ($rawRows as $idx => $row) {
                $nomorBaris = $row['_baris'] ?? ($idx + 2);
                $nip = trim((string) ($row['nip'] ?? $row['nik'] ?? $row['niku'] ?? ''));
                $nama = trim((string) ($row['nama'] ?? $row['nama_pegawai'] ?? '-'));

                $hkRaw = $row['hari_kerja'] ?? $row['harikerja'] ?? $row['hari kerja'] ?? 22;
                $hadirRaw = $row['hadir'] ?? $row['jumlah_hadir'] ?? $row['hari_hadir'] ?? null;
                $tidakHadirRaw = $row['tidak_hadir'] ?? $row['tidakhadir'] ?? $row['tidak hadir'] ?? $row['alfa'] ?? $row['a'] ?? 0;
                $cutiRaw = $row['cuti'] ?? $row['cuti_tahunan'] ?? $row['c'] ?? 0;
                $izinRaw = $row['izin'] ?? $row['i'] ?? 0;
                $sakitRaw = $row['sakit'] ?? $row['cuti_sakit'] ?? $row['s'] ?? 0;

                // 1. Validasi NIP kosong
                if ($nip === '') {
                    $barisGagal[] = [
                        'index' => count($barisGagal),
                        'baris' => $nomorBaris,
                        'nip' => '',
                        'nama' => $nama,
                        'hariKerja' => (int) $hkRaw,
                        'hadir' => (int) ($hadirRaw ?? 0),
                        'tidakHadir' => (int) $tidakHadirRaw,
                        'cuti' => (int) $cutiRaw + (int) $izinRaw + (int) $sakitRaw,
                        'alasan' => 'NIP kosong pada baris impor.',
                    ];

                    continue;
                }

                // 1b. Validasi NIP duplikat di dalam berkas impor yang sama
                if (isset($seenNips[$nip])) {
                    $barisGagal[] = [
                        'index' => count($barisGagal),
                        'baris' => $nomorBaris,
                        'nip' => $nip,
                        'nama' => $nama,
                        'hariKerja' => (int) $hkRaw,
                        'hadir' => (int) ($hadirRaw ?? 0),
                        'tidakHadir' => (int) $tidakHadirRaw,
                        'cuti' => (int) $cutiRaw + (int) $izinRaw + (int) $sakitRaw,
                        'alasan' => "NIP {$nip} duplikat di dalam berkas impor yang sama (sudah ada pada baris #{$seenNips[$nip]}).",
                    ];

                    continue;
                }

                // 2. Validasi kecocokan NIP pada database (NFR-11 & FR-07)
                $pegawai = Pegawai::where('NIP', $nip)->first();
                if (! $pegawai) {
                    $barisGagal[] = [
                        'index' => count($barisGagal),
                        'baris' => $nomorBaris,
                        'nip' => $nip,
                        'nama' => $nama,
                        'hariKerja' => (int) $hkRaw,
                        'hadir' => (int) ($hadirRaw ?? 0),
                        'tidakHadir' => (int) $tidakHadirRaw,
                        'cuti' => (int) $cutiRaw + (int) $izinRaw + (int) $sakitRaw,
                        'alasan' => "NIP {$nip} tidak terdaftar pada sistem.",
                    ];

                    continue;
                }

                if ($pegawai->unit_id !== $unitId) {
                    $barisGagal[] = [
                        'index' => count($barisGagal),
                        'baris' => $nomorBaris,
                        'nip' => $nip,
                        'nama' => $pegawai->nama,
                        'hariKerja' => (int) $hkRaw,
                        'hadir' => (int) ($hadirRaw ?? 0),
                        'tidakHadir' => (int) $tidakHadirRaw,
                        'cuti' => (int) $cutiRaw + (int) $izinRaw + (int) $sakitRaw,
                        'alasan' => "NIP {$nip} ({$pegawai->nama}) terdaftar pada unit kerja lain.",
                    ];

                    continue;
                }

                if (! $pegawai->aktif) {
                    $barisGagal[] = [
                        'index' => count($barisGagal),
                        'baris' => $nomorBaris,
                        'nip' => $nip,
                        'nama' => $pegawai->nama,
                        'hariKerja' => (int) $hkRaw,
                        'hadir' => (int) ($hadirRaw ?? 0),
                        'tidakHadir' => (int) $tidakHadirRaw,
                        'cuti' => (int) $cutiRaw + (int) $izinRaw + (int) $sakitRaw,
                        'alasan' => "Pegawai {$pegawai->nama} ({$nip}) berstatus nonaktif.",
                    ];

                    continue;
                }

                // 3. Validasi angka kehadiran
                if (! is_numeric($hkRaw) || ! is_numeric($tidakHadirRaw) || ! is_numeric($cutiRaw) || ! is_numeric($izinRaw) || ! is_numeric($sakitRaw)) {
                    $barisGagal[] = [
                        'index' => count($barisGagal),
                        'baris' => $nomorBaris,
                        'nip' => $nip,
                        'nama' => $pegawai->nama,
                        'hariKerja' => 22,
                        'hadir' => 0,
                        'tidakHadir' => 0,
                        'cuti' => 0,
                        'alasan' => 'Nilai kolom kehadiran/cuti bukan angka yang valid.',
                    ];

                    continue;
                }

                $hariKerja = (float) $hkRaw;
                $tidakHadir = (float) $tidakHadirRaw;
                $cutiTahunan = (float) $cutiRaw;
                $izin = (float) $izinRaw;
                $cutiSakit = (float) $sakitRaw;
                $totalCutiIzin = $cutiTahunan + $izin + $cutiSakit;

                $hadir = ($hadirRaw !== null && $hadirRaw !== '' && is_numeric($hadirRaw))
                    ? (float) $hadirRaw
                    : ($hariKerja - $tidakHadir - $totalCutiIzin);

                if ($hariKerja <= 0 || $hariKerja > 31 || $hadir < 0 || $tidakHadir < 0 || $totalCutiIzin < 0) {
                    $barisGagal[] = [
                        'index' => count($barisGagal),
                        'baris' => $nomorBaris,
                        'nip' => $nip,
                        'nama' => $pegawai->nama,
                        'hariKerja' => (int) $hariKerja,
                        'hadir' => (int) $hadir,
                        'tidakHadir' => (int) $tidakHadir,
                        'cuti' => (int) $totalCutiIzin,
                        'alasan' => 'Jumlah hari kerja harus antara 1 s.d. 31 hari dan nilai kehadiran/cuti tidak boleh negatif.',
                    ];

                    continue;
                }

                if (round($hadir + $tidakHadir + $totalCutiIzin, 1) != round($hariKerja, 1)) {
                    $barisGagal[] = [
                        'index' => count($barisGagal),
                        'baris' => $nomorBaris,
                        'nip' => $nip,
                        'nama' => $pegawai->nama,
                        'hariKerja' => (int) $hariKerja,
                        'hadir' => (int) $hadir,
                        'tidakHadir' => (int) $tidakHadir,
                        'cuti' => (int) $totalCutiIzin,
                        'alasan' => "Total Hadir ({$hadir}) + Tidak Hadir ({$tidakHadir}) + Cuti/Izin ({$totalCutiIzin}) tidak sama dengan Hari Kerja ({$hariKerja}).",
                    ];

                    continue;
                }

                $seenNips[$nip] = $nomorBaris;

                // Baris valid: simpan ke presensi_bulanan
                PresensiBulanan::updateOrCreate(
                    [
                        'presensi_report_id' => $report->id,
                        'NIP' => $pegawai->NIP,
                    ],
                    [
                        'hari_kerja' => $hariKerja,
                        'hadir' => $hadir,
                        'tidak_hadir' => $tidakHadir,
                        'cuti_izin' => $totalCutiIzin,
                        'cuti_sakit' => $cutiSakit,
                        'cuti_tahunan' => $cutiTahunan,
                        'izin' => $izin,
                        'alfa' => $tidakHadir,
                        's1' => (float) ($row['s1'] ?? $row['tl1'] ?? 0),
                        's2' => (float) ($row['s2'] ?? $row['tl2'] ?? 0),
                        's3' => (float) ($row['s3'] ?? $row['tl3'] ?? 0),
                        's4' => (float) ($row['s4'] ?? $row['tl4'] ?? 0),
                        's5' => (float) ($row['s5'] ?? $row['tl5'] ?? 0),
                        's6' => (float) ($row['s6'] ?? $row['tl6'] ?? 0),
                        'pw1' => (float) ($row['pw1'] ?? $row['psw1'] ?? 0),
                        'pw2' => (float) ($row['pw2'] ?? $row['psw2'] ?? 0),
                        'pw3' => (float) ($row['pw3'] ?? $row['psw3'] ?? 0),
                        'pw4' => (float) ($row['pw4'] ?? $row['psw4'] ?? 0),
                        'pw5' => (float) ($row['pw5'] ?? $row['psw5'] ?? 0),
                        'pw6' => (float) ($row['pw6'] ?? $row['psw6'] ?? 0),
                        'dikoreksi' => false,
                    ]
                );

                $validCount++;
            }

            $durasiDetik = max(1, (int) round(microtime(true) - $startTime));
            $statusFinal = count($barisGagal) > 0 ? 'perlu_koreksi' : 'valid';
            $statusApproval = $statusFinal === 'valid' ? 'diajukan' : 'draft';

            $report->update([
                'status' => $statusFinal,
                'status_approval' => $statusApproval,
                'jumlah_valid' => $validCount,
                'jumlah_gagal' => count($barisGagal),
                'baris_gagal' => $barisGagal,
                'durasi' => "{$durasiDetik} detik",
                'dimpor_at' => now(),
                'siap_perhitungan' => false, // Not ready until approved
            ]);

            AuditLog::create([
                'NIP' => $user?->NIP,
                'unit_id' => $unitId,
                'aksi' => 'Impor Presensi & Cuti/Izin',
                'objek_type' => 'PresensiReport',
                'objek_id' => $report->id,
                'nilai_sebelum' => null,
                'nilai_sesudah' => [
                    'periode' => $periodeLabel,
                    'nama_file' => $namaFile,
                    'jumlah_valid' => $validCount,
                    'jumlah_gagal' => count($barisGagal),
                    'status_approval' => $statusApproval,
                ],
                'alasan' => "Impor berkas presensi {$namaFile} periode {$periodeLabel}",
                'dicatat_at' => now(),
            ]);

            $message = count($barisGagal) > 0
                ? "Impor selesai: {$validCount} baris valid terimpor, ".count($barisGagal).' baris gagal dan perlu dikoreksi.'
                : "Impor presensi berhasil: {$validCount} pegawai terimpor. Menunggu persetujuan Penanggung Jawab Unit.";

            return response()->json([
                'message' => $message,
                'report' => [
                    'id' => $report->id,
                    'periode' => $periodeLabel,
                    'periode_kode' => $periodeKode,
                    'nama_file' => $namaFile,
                    'jumlah_valid' => $validCount,
                    'jumlah_gagal' => count($barisGagal),
                    'baris_gagal' => $barisGagal,
                    'status' => $report->status,
                    'status_approval' => $statusApproval,
                    'menunggu_approval' => $statusApproval === 'diajukan',
                ],
            ], 201);
        });

        return $response;
    }

    /**
     * FR-07 (L4): Koreksi baris presensi yang gagal saat impor sehingga masuk menjadi presensi valid
     */
    public function koreksiBarisGagal(Request $request, int $reportId, int $barisIndex): JsonResponse
    {
        $user = $request->user();
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            return response()->json(['message' => 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.'], 403);
        }

        $report = PresensiReport::where('unit_id', $unitId)->findOrFail($reportId);
        $barisGagal = $report->baris_gagal ?? [];

        // Cari item gagal berdasarkan index atau nomor baris
        $targetPos = null;
        foreach ($barisGagal as $pos => $item) {
            if (($item['index'] ?? $pos) == $barisIndex || ($item['baris'] ?? -1) == $barisIndex || $pos === $barisIndex) {
                $targetPos = $pos;
                break;
            }
        }

        if ($targetPos === null) {
            return response()->json([
                'message' => 'Baris gagal yang dimaksud tidak ditemukan pada laporan impor ini.',
            ], 404);
        }

        $nip = $request->input('NIP') ?? $request->input('nip') ?? $barisGagal[$targetPos]['nip'];
        $hk = $request->input('hari_kerja') ?? $request->input('hariKerja') ?? $barisGagal[$targetPos]['hariKerja'] ?? 22;
        $hadir = $request->input('hadir') ?? $barisGagal[$targetPos]['hadir'] ?? 0;
        $tidakHadir = $request->input('tidak_hadir') ?? $request->input('tidakHadir') ?? $barisGagal[$targetPos]['tidakHadir'] ?? 0;
        $cuti = $request->input('cuti') ?? $request->input('cuti_izin') ?? $barisGagal[$targetPos]['cuti'] ?? 0;
        $alasan = $request->input('alasan', 'Koreksi baris presensi gagal hasil impor');

        $request->merge([
            'NIP' => $nip,
            'hari_kerja' => $hk,
            'hadir' => $hadir,
            'tidak_hadir' => $tidakHadir,
            'cuti' => $cuti,
            'alasan' => $alasan,
        ]);

        $validated = $request->validate([
            'NIP' => ['required', 'string', 'exists:pegawai,NIP'],
            'hari_kerja' => ['required', 'numeric', 'min:1', 'max:31'],
            'hadir' => ['required', 'numeric', 'min:0'],
            'tidak_hadir' => ['required', 'numeric', 'min:0'],
            'cuti' => ['required', 'numeric', 'min:0'],
            'alasan' => ['nullable', 'string', 'max:500'],
        ], [
            'NIP.exists' => 'NIP yang dikoreksi masih belum terdaftar pada data pegawai.',
            'hari_kerja.max' => 'Jumlah hari kerja dalam satu bulan maksimal 31 hari.',
        ]);

        $pegawai = Pegawai::where('NIP', $validated['NIP'])->firstOrFail();
        if ($pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Pegawai dengan NIP tersebut berasal dari unit kerja lain.',
                'errors' => ['NIP' => ['Pegawai bukan berasal dari unit kerja Anda.']],
            ], 422);
        }

        if (! $pegawai->aktif) {
            return response()->json([
                'message' => 'Pegawai dengan NIP tersebut berstatus nonaktif.',
                'errors' => ['NIP' => ['Pegawai berstatus nonaktif.']],
            ], 422);
        }

        if (round((float) $validated['hadir'] + (float) $validated['tidak_hadir'] + (float) $validated['cuti'], 1) != round((float) $validated['hari_kerja'], 1)) {
            return response()->json([
                'message' => 'Hadir + Tidak Hadir + Cuti/Izin harus sama dengan Hari Kerja.',
                'errors' => [
                    'hadir' => ['Hadir + Tidak Hadir + Cuti/Izin harus sama dengan Hari Kerja.'],
                ],
            ], 422);
        }

        /** @var JsonResponse $response */
        $response = DB::transaction(function () use ($report, $barisGagal, $targetPos, $pegawai, $validated, $user, $unitId): JsonResponse {
            $dataGagalLama = $barisGagal[$targetPos];

            $presensi = PresensiBulanan::updateOrCreate(
                [
                    'presensi_report_id' => $report->id,
                    'NIP' => $pegawai->NIP,
                ],
                [
                    'hari_kerja' => $validated['hari_kerja'],
                    'hadir' => $validated['hadir'],
                    'tidak_hadir' => $validated['tidak_hadir'],
                    'cuti_izin' => $validated['cuti'],
                    'cuti_tahunan' => $validated['cuti'],
                    'alfa' => $validated['tidak_hadir'],
                    'dikoreksi' => true,
                    'alasan_koreksi' => $validated['alasan'] ?? 'Koreksi baris presensi gagal',
                ]
            );

            // Hapus baris yang sudah berhasil dikoreksi dari daftar baris_gagal
            array_splice($barisGagal, $targetPos, 1);
            // Re-index
            foreach ($barisGagal as $i => &$bg) {
                $bg['index'] = $i;
            }

            $validCount = PresensiBulanan::where('presensi_report_id', $report->id)->count();
            $report->update([
                'jumlah_valid' => $validCount,
                'jumlah_gagal' => count($barisGagal),
                'baris_gagal' => $barisGagal,
                'status' => count($barisGagal) === 0 ? 'valid' : 'perlu_koreksi',
            ]);

            AuditLog::create([
                'NIP' => $user?->NIP,
                'unit_id' => $unitId,
                'aksi' => 'Koreksi Baris Presensi Gagal',
                'objek_type' => 'PresensiBulanan',
                'objek_id' => $presensi->id,
                'nilai_sebelum' => $dataGagalLama,
                'nilai_sesudah' => [
                    'NIP' => $pegawai->NIP,
                    'nama' => $pegawai->nama,
                    'hari_kerja' => (float) $validated['hari_kerja'],
                    'hadir' => (float) $validated['hadir'],
                    'tidak_hadir' => (float) $validated['tidak_hadir'],
                    'cuti_izin' => (float) $validated['cuti'],
                    'dikoreksi' => true,
                ],
                'alasan' => $validated['alasan'] ?? 'Koreksi baris presensi gagal sebelum perhitungan P1',
                'dicatat_at' => now(),
            ]);

            $presensi->load('pegawai');

            return response()->json([
                'message' => "Baris presensi gagal untuk {$pegawai->nama} ({$pegawai->NIP}) berhasil dikoreksi dan siap digunakan untuk perhitungan P1.",
                'data' => $this->formatBarisPresensi($presensi, []),
                'sisa_baris_gagal' => count($barisGagal),
                'baris_gagal' => $barisGagal,
            ]);
        });

        return $response;
    }

    /**
     * FR-07 (L4): Koreksi data presensi bulanan pegawai oleh Bidang Kepegawaian
     */
    public function koreksiPresensi(Request $request, string $nip): JsonResponse
    {
        $user = $request->user();
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            return response()->json(['message' => 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.'], 403);
        }

        $pegawai = Pegawai::where('NIP', $nip)->firstOrFail();
        if ($unitId && $pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pegawai ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        $hk = $request->input('hari_kerja') ?? $request->input('hariKerja') ?? 22;
        $hadir = $request->input('hadir') ?? 0;
        $tidakHadir = $request->input('tidak_hadir') ?? $request->input('tidakHadir') ?? 0;
        $cuti = $request->input('cuti') ?? $request->input('cuti_izin') ?? 0;
        $alasan = $request->input('alasan') ?? 'Koreksi data presensi oleh Kepegawaian';

        $request->merge([
            'hari_kerja' => $hk,
            'hadir' => $hadir,
            'tidak_hadir' => $tidakHadir,
            'cuti' => $cuti,
            'alasan' => $alasan,
        ]);

        $validated = $request->validate([
            'periode' => ['nullable', 'string'],
            'hari_kerja' => ['required', 'numeric', 'min:1'],
            'hadir' => ['required', 'numeric', 'min:0'],
            'tidak_hadir' => ['required', 'numeric', 'min:0'],
            'cuti' => ['required', 'numeric', 'min:0'],
            'tl' => ['nullable', 'array', 'size:6'],
            'tl.*' => ['numeric', 'min:0'],
            'psw' => ['nullable', 'array', 'size:6'],
            'psw.*' => ['numeric', 'min:0'],
            'cuti_sakit' => ['nullable', 'numeric', 'min:0'],
            'cuti_bersalin_1_2' => ['nullable', 'numeric', 'min:0'],
            'cuti_bersalin_3' => ['nullable', 'numeric', 'min:0'],
            'cuti_bersalin_4_plus' => ['nullable', 'numeric', 'min:0'],
            'cuti_alasan_penting' => ['nullable', 'numeric', 'min:0'],
            'cuti_besar' => ['nullable', 'numeric', 'min:0'],
            'alfa' => ['nullable', 'numeric', 'min:0'],
            'alasan' => ['required', 'string', 'min:5', 'max:500'],
        ], [
            'alasan.required' => 'Alasan koreksi wajib diisi.',
            'alasan.min' => 'Alasan koreksi minimal 5 karakter.',
        ]);

        if (round((float) $validated['hadir'] + (float) $validated['tidak_hadir'] + (float) $validated['cuti'], 1) != round((float) $validated['hari_kerja'], 1)) {
            return response()->json([
                'message' => 'Hadir + Tidak Hadir + Cuti/Izin harus sama dengan Hari Kerja.',
                'errors' => [
                    'hadir' => ['Hadir + Tidak Hadir + Cuti/Izin harus sama dengan Hari Kerja.'],
                ],
            ], 422);
        }

        $periodeInfo = $this->parsePeriodeWithLabel($validated['periode'] ?? 'Oktober 2026');
        $report = PresensiReport::firstOrCreate(
            ['unit_id' => $pegawai->unit_id, 'periode' => $periodeInfo['kode']],
            [
                'NIP' => $user?->NIP,
                'nama_file' => 'presensi_'.str_replace('-', '', $periodeInfo['kode']).'.xlsx',
                'masa_file' => $periodeInfo['label'],
                'status' => 'valid',
                'dimpor_at' => now(),
            ]
        );

        $existing = PresensiBulanan::where('presensi_report_id', $report->id)
            ->where('NIP', $pegawai->NIP)
            ->first();

        $nilaiSebelum = $existing ? [
            'hari_kerja' => (float) $existing->hari_kerja,
            'hadir' => (float) $existing->hadir,
            'tidak_hadir' => (float) $existing->tidak_hadir,
            'cuti_izin' => (float) $existing->cuti_izin,
        ] : null;

        $tlArr = $validated['tl'] ?? [
            (float) ($existing?->s1 ?? 0),
            (float) ($existing?->s2 ?? 0),
            (float) ($existing?->s3 ?? 0),
            (float) ($existing?->s4 ?? 0),
            (float) ($existing?->s5 ?? 0),
            (float) ($existing?->s6 ?? 0),
        ];
        $pswArr = $validated['psw'] ?? [
            (float) ($existing?->pw1 ?? 0),
            (float) ($existing?->pw2 ?? 0),
            (float) ($existing?->pw3 ?? 0),
            (float) ($existing?->pw4 ?? 0),
            (float) ($existing?->pw5 ?? 0),
            (float) ($existing?->pw6 ?? 0),
        ];

        $presensi = PresensiBulanan::updateOrCreate(
            [
                'presensi_report_id' => $report->id,
                'NIP' => $pegawai->NIP,
            ],
            [
                'hari_kerja' => $validated['hari_kerja'],
                'hadir' => $validated['hadir'],
                'tidak_hadir' => $validated['tidak_hadir'],
                'cuti_izin' => $validated['cuti'],
                'cuti_tahunan' => $validated['cuti'],
                'cuti_sakit' => $validated['cuti_sakit'] ?? ($existing?->cuti_sakit ?? 0),
                'cuti_bersalin_1_2' => $validated['cuti_bersalin_1_2'] ?? ($existing?->cuti_bersalin_1_2 ?? 0),
                'cuti_bersalin_3' => $validated['cuti_bersalin_3'] ?? ($existing?->cuti_bersalin_3 ?? 0),
                'cuti_bersalin_4_plus' => $validated['cuti_bersalin_4_plus'] ?? ($existing?->cuti_bersalin_4_plus ?? 0),
                'cuti_alasan_penting' => $validated['cuti_alasan_penting'] ?? ($existing?->cuti_alasan_penting ?? 0),
                'cuti_besar' => $validated['cuti_besar'] ?? ($existing?->cuti_besar ?? 0),
                'alfa' => $validated['alfa'] ?? $validated['tidak_hadir'],
                's1' => $tlArr[0] ?? 0,
                's2' => $tlArr[1] ?? 0,
                's3' => $tlArr[2] ?? 0,
                's4' => $tlArr[3] ?? 0,
                's5' => $tlArr[4] ?? 0,
                's6' => $tlArr[5] ?? 0,
                'pw1' => $pswArr[0] ?? 0,
                'pw2' => $pswArr[1] ?? 0,
                'pw3' => $pswArr[2] ?? 0,
                'pw4' => $pswArr[3] ?? 0,
                'pw5' => $pswArr[4] ?? 0,
                'pw6' => $pswArr[5] ?? 0,
                'dikoreksi' => true,
                'alasan_koreksi' => trim($validated['alasan']),
            ]
        );

        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $pegawai->unit_id,
            'aksi' => 'Koreksi Presensi Pegawai',
            'objek_type' => 'PresensiBulanan',
            'objek_id' => $presensi->id,
            'nilai_sebelum' => $nilaiSebelum,
            'nilai_sesudah' => [
                'NIP' => $pegawai->NIP,
                'hari_kerja' => (float) $presensi->hari_kerja,
                'hadir' => (float) $presensi->hadir,
                'tidak_hadir' => (float) $presensi->tidak_hadir,
                'cuti_izin' => (float) $presensi->cuti_izin,
                'dikoreksi' => true,
            ],
            'alasan' => trim($validated['alasan']),
            'dicatat_at' => now(),
        ]);

        $presensi->load('pegawai');

        return response()->json([
            'message' => "Koreksi presensi pegawai {$pegawai->nama} berhasil disimpan.",
            'data' => $this->formatBarisPresensi($presensi, []),
        ]);
    }

    /**
     * Ekspor CSV rekap presensi / template impor
     */
    public function exportCsv(Request $request): StreamedResponse
    {
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            abort(403, 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.');
        }
        $periodeInfo = $this->parsePeriodeWithLabel($request->query('periode'));

        $report = PresensiReport::where('unit_id', $unitId)
            ->where('periode', $periodeInfo['kode'])
            ->latest('id')
            ->first();

        $rows = PresensiBulanan::with('pegawai')
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unitId)->where('aktif', true))
            ->when($report, fn ($q) => $q->where('presensi_report_id', $report->id))
            ->get();

        $filename = 'rekap_presensi_'.$periodeInfo['kode'].'.csv';

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['NIP', 'Nama', 'Hari Kerja', 'Hadir', 'Tidak Hadir', 'Cuti', 'Izin', 'Sakit']);
            foreach ($rows as $r) {
                $hk = (int) round((float) ($r->hari_kerja ?: 22));
                $tidak = (int) round((float) ($r->tidak_hadir ?: $r->alfa));
                $cuti = (int) round((float) $r->cuti_tahunan);
                $izin = (int) round((float) $r->izin);
                $sakit = (int) round((float) $r->cuti_sakit);
                $hadir = (int) round((float) ($r->hadir ?: max(0, $hk - $tidak - $cuti - $izin - $sakit)));
                fputcsv($out, [
                    $r->NIP,
                    $r->pegawai?->nama ?? '-',
                    $hk,
                    $hadir,
                    $tidak,
                    $cuti,
                    $izin,
                    $sakit,
                ]);
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Cetak rekapitulasi presensi unit ke PDF resmi berlogo Universitas Andalas
     */
    public function cetakPdf(Request $request, PeriodeLockService $periodeLock)
    {
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            abort(403, 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.');
        }

        $rekap = $this->buildRekapData($request, $unitId);
        $rows = $rekap['rows']->toArray();
        $periodeStatus = $periodeLock->getStatusPeriode($rekap['periode_kode']);
        $unitKerja = UnitKerja::find($unitId)?->nama ?? ($request->user()?->pegawai?->unitKerja?->nama ?? 'Fakultas Teknologi Informasi');

        $logoPath = public_path('images/logo_unand.png');
        if (! file_exists($logoPath)) {
            $logoPath = public_path('logo_unand.png');
        }
        $logoBase64 = file_exists($logoPath)
            ? 'data:image/png;base64,'.base64_encode((string) file_get_contents($logoPath))
            : null;

        $statusApp = $rekap['report']?->status_approval ?? 'draft';
        $statusApprovalLabel = match ($statusApp) {
            'disetujui' => 'Disetujui PJ Unit',
            'dikembalikan' => 'Dikembalikan PJ Unit',
            'diajukan' => 'Menunggu Review PJ Unit',
            default => 'Draft / Belum Diajukan',
        };

        $user = $request->user();
        $namaPencetak = $user?->pegawai?->nama ?? $user?->nama ?? $user?->username ?? 'Admin Kepegawaian';
        $nipPencetak = $user?->NIP ?? '-';

        $ringkasan = [
            'valid' => collect($rows)->where('status', 'Valid')->count(),
            'hukuman' => collect($rows)->where('status', 'Hukuman Aktif')->count(),
            'tidak_layak' => collect($rows)->where('status', 'Tidak Layak Bayar')->count(),
        ];

        $pdf = Pdf::loadView('pdf.rekap_presensi_unit', [
            'logoBase64' => $logoBase64,
            'unitKerja' => $unitKerja,
            'periode' => $rekap['periode_label'],
            'jadwalInput' => $periodeStatus['jadwal_input'] ?? '-',
            'statusApprovalLabel' => $statusApprovalLabel,
            'tanggalCetak' => Carbon::now()->locale('id')->translatedFormat('d F Y, H:i').' WIB',
            'tanggalSurat' => Carbon::now()->locale('id')->translatedFormat('d F Y'),
            'namaPencetak' => $namaPencetak,
            'nipPencetak' => $nipPencetak,
            'rows' => $rows,
            'ringkasan' => $ringkasan,
        ])->setPaper('a4', 'landscape');

        $slugUnit = preg_replace('/[^a-zA-Z0-9]+/', '_', strtolower($unitKerja));
        $filename = "Rekap_Presensi_{$slugUnit}_{$rekap['periode_kode']}.pdf";

        return $pdf->stream($filename);
    }

    /**
     * Ekspor rekapitulasi presensi unit ke format Excel (.xlsx) berlogo & kop resmi UNAND
     */
    public function exportExcel(Request $request, PeriodeLockService $periodeLock): StreamedResponse
    {
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            abort(403, 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.');
        }

        $rekap = $this->buildRekapData($request, $unitId);
        $rows = $rekap['rows'];
        $periodeStatus = $periodeLock->getStatusPeriode($rekap['periode_kode']);
        $unitKerja = UnitKerja::find($unitId)?->nama ?? ($request->user()?->pegawai?->unitKerja?->nama ?? 'Fakultas Teknologi Informasi');

        $user = $request->user();
        $namaPencetak = $user?->pegawai?->nama ?? $user?->nama ?? $user?->username ?? 'Admin Kepegawaian';
        $nipPencetak = $user?->NIP ?? '-';
        $tanggalCetak = Carbon::now()->locale('id')->translatedFormat('d F Y, H:i').' WIB';
        $tanggalSurat = Carbon::now()->locale('id')->translatedFormat('d F Y');

        $spreadsheet = new Spreadsheet;
        $spreadsheet->getProperties()
            ->setCreator('SIREMUN-P1 Universitas Andalas')
            ->setTitle('Rekap Presensi '.$rekap['periode_label'].' - '.$unitKerja);

        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Rekap Presensi');
        $sheet->setShowGridlines(true);

        $colWidths = [
            'A' => 6,
            'B' => 23,
            'C' => 30,
            'D' => 11,
            'E' => 10,
            'F' => 13,
            'G' => 12,
            'H' => 12,
            'I' => 12,
            'J' => 13,
            'K' => 19,
        ];
        foreach ($colWidths as $col => $width) {
            $sheet->getColumnDimension($col)->setWidth($width);
        }

        $logoPath = public_path('images/logo_unand.png');
        if (! file_exists($logoPath)) {
            $logoPath = public_path('logo_unand.png');
        }
        if (file_exists($logoPath)) {
            $drawing = new Drawing;
            $drawing->setName('Logo Universitas Andalas');
            $drawing->setPath($logoPath);
            $drawing->setHeight(74);
            $drawing->setCoordinates('A1');
            $drawing->setOffsetX(6);
            $drawing->setOffsetY(4);
            $drawing->setWorksheet($sheet);
        }

        $kopBaris = [
            1 => ['KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI', 10, false, '1F2937', 16],
            2 => ['UNIVERSITAS ANDALAS', 14, true, '065F46', 20],
            3 => ['SISTEM REMUNERASI P1 (SIREMUN-P1) — KEPEGAWAIAN '.strtoupper($unitKerja), 10, true, '111827', 17],
            4 => ['Gedung Rektorat, Limau Manis Padang Kode Pos 25163 • Telepon: 0751-71181, 71175, 71086, 71087, 71699', 8.5, false, '4B5563', 14],
            5 => ['Faksimile: 0751-71085 • Website: www.unand.ac.id • e-mail: sekretariatrektor@unand.ac.id', 8.5, false, '4B5563', 15],
        ];
        foreach ($kopBaris as $r => [$text, $size, $bold, $color, $height]) {
            $sheet->mergeCells("B{$r}:K{$r}");
            $sheet->setCellValue("B{$r}", $text);
            $sheet->getRowDimension($r)->setRowHeight($height);
            $sheet->getStyle("B{$r}")->applyFromArray([
                'font' => ['name' => 'Calibri', 'size' => $size, 'bold' => $bold, 'color' => ['rgb' => $color]],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
            ]);
        }

        $sheet->getStyle('A5:K5')->getBorders()->getBottom()
            ->setBorderStyle(Border::BORDER_MEDIUM)
            ->getColor()->setRGB('065F46');
        $sheet->getRowDimension(6)->setRowHeight(8);

        $sheet->mergeCells('A7:K7');
        $sheet->setCellValue('A7', 'LAPORAN REKAPITULASI PRESENSI & CUTI/IZIN PEGAWAI');
        $sheet->getRowDimension(7)->setRowHeight(22);
        $sheet->getStyle('A7')->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 12, 'bold' => true, 'color' => ['rgb' => '065F46']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
        ]);

        $metaRows = [
            8 => ['Unit Kerja', $unitKerja, 'Tanggal Ekspor', $tanggalCetak],
            9 => ['Periode Absensi', $rekap['periode_label'], 'Jadwal Pencairan', $periodeStatus['jadwal_input'] ?? '-'],
            10 => ['Dicetak Oleh', "{$namaPencetak} (NIP. {$nipPencetak})", 'Jumlah Data', $rows->count().' Pegawai'],
        ];
        foreach ($metaRows as $r => [$lbl1, $val1, $lbl2, $val2]) {
            $sheet->getRowDimension($r)->setRowHeight(17);
            $sheet->mergeCells("A{$r}:B{$r}");
            $sheet->mergeCells("C{$r}:F{$r}");
            $sheet->mergeCells("G{$r}:H{$r}");
            $sheet->mergeCells("I{$r}:K{$r}");
            $sheet->setCellValue("A{$r}", $lbl1);
            $sheet->setCellValue("C{$r}", ': '.$val1);
            $sheet->setCellValue("G{$r}", $lbl2);
            $sheet->setCellValue("I{$r}", ': '.$val2);
            $sheet->getStyle("A{$r}:B{$r}")->getFont()->setBold(true)->setSize(9.5);
            $sheet->getStyle("G{$r}:H{$r}")->getFont()->setBold(true)->setSize(9.5);
            $sheet->getStyle("C{$r}:F{$r}")->getFont()->setSize(9.5);
            $sheet->getStyle("I{$r}:K{$r}")->getFont()->setSize(9.5);
            $sheet->getStyle("A{$r}:K{$r}")->getAlignment()->setVertical(Alignment::VERTICAL_CENTER);
        }

        $sheet->getRowDimension(11)->setRowHeight(8);

        $headers = [
            'A' => 'No',
            'B' => 'NIP',
            'C' => 'Nama Pegawai',
            'D' => 'Hari Kerja',
            'E' => 'Hadir',
            'F' => 'Tidak Hadir',
            'G' => 'Cuti/Izin',
            'H' => 'TL (S1-S6)',
            'I' => 'PSW (PW1-6)',
            'J' => 'Potongan (%)',
            'K' => 'Status Validasi',
        ];
        $headerRow = 12;
        $sheet->getRowDimension($headerRow)->setRowHeight(26);
        foreach ($headers as $col => $title) {
            $sheet->setCellValue("{$col}{$headerRow}", $title);
        }
        $sheet->getStyle("A{$headerRow}:K{$headerRow}")->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 10, 'bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '065F46']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER, 'wrapText' => true],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => '044E3B']]],
        ]);
        $sheet->freezePane('A13');

        $row = 13;
        $validCount = 0;
        $hukumanCount = 0;
        $tidakLayakCount = 0;

        foreach ($rows as $idx => $r) {
            $st = $r['status'] ?? 'Valid';
            if ($st === 'Valid') {
                $validCount++;
            } elseif ($st === 'Hukuman Aktif') {
                $hukumanCount++;
            } else {
                $tidakLayakCount++;
            }
            $tlTotal = array_sum($r['tl'] ?? []);
            $pswTotal = array_sum($r['psw'] ?? []);

            $sheet->getRowDimension($row)->setRowHeight(20);
            $sheet->setCellValue("A{$row}", $idx + 1);
            $sheet->setCellValueExplicit("B{$row}", (string) ($r['nip'] ?? '-'), DataType::TYPE_STRING);
            $sheet->setCellValue("C{$row}", $r['nama'] ?? '-');
            $sheet->setCellValue("D{$row}", (int) ($r['hariKerja'] ?? 22));
            $sheet->setCellValue("E{$row}", (int) ($r['hadir'] ?? 0));
            $sheet->setCellValue("F{$row}", (int) ($r['tidakHadir'] ?? 0));
            $sheet->setCellValue("G{$row}", (int) ($r['cuti'] ?? 0));
            $sheet->setCellValue("H{$row}", $tlTotal > 0 ? $tlTotal.'x' : '-');
            $sheet->setCellValue("I{$row}", $pswTotal > 0 ? $pswTotal.'x' : '-');
            $sheet->setCellValue("J{$row}", number_format((float) ($r['pot'] ?? 0), 2, ',', '.').'%');
            $sheet->setCellValue("K{$row}", $st);

            $bgColor = ($idx % 2 === 1) ? 'F9FAFB' : 'FFFFFF';
            $sheet->getStyle("A{$row}:K{$row}")->applyFromArray([
                'font' => ['name' => 'Calibri', 'size' => 9.5, 'color' => ['rgb' => '111827']],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => $bgColor]],
                'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'D1D5DB']]],
            ]);
            foreach (['A', 'B', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'] as $centerCol) {
                $sheet->getStyle("{$centerCol}{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            }
            $sheet->getStyle("K{$row}")->getFont()->setBold(true)->getColor()
                ->setRGB($st === 'Valid' ? '065F46' : ($st === 'Hukuman Aktif' ? '92400E' : '991B1B'));

            $row++;
        }

        if ($rows->isEmpty()) {
            $sheet->mergeCells("A{$row}:K{$row}");
            $sheet->setCellValue("A{$row}", 'Tidak ada data presensi pada periode ini.');
            $sheet->getRowDimension($row)->setRowHeight(24);
            $sheet->getStyle("A{$row}:K{$row}")->applyFromArray([
                'font' => ['italic' => true, 'color' => ['rgb' => '6B7280']],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'D1D5DB']]],
            ]);
            $row++;
        }

        $sheet->mergeCells("A{$row}:K{$row}");
        $sheet->setCellValue(
            "A{$row}",
            "Ringkasan: Total {$rows->count()} Pegawai  |  Valid: {$validCount}  |  Hukuman Aktif: {$hukumanCount}  |  Tidak Layak Bayar: {$tidakLayakCount}"
        );
        $sheet->getRowDimension($row)->setRowHeight(22);
        $sheet->getStyle("A{$row}:K{$row}")->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 9.5, 'bold' => true, 'color' => ['rgb' => '065F46']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'ECFDF5']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_LEFT, 'vertical' => Alignment::VERTICAL_CENTER],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'A7F3D0']]],
        ]);

        $ttdRow = $row + 2;
        $sheet->mergeCells("I{$ttdRow}:K{$ttdRow}");
        $sheet->setCellValue("I{$ttdRow}", "Padang, {$tanggalSurat}");
        $sheet->mergeCells('I'.($ttdRow + 1).':K'.($ttdRow + 1));
        $sheet->setCellValue('I'.($ttdRow + 1), "Kepegawaian {$unitKerja}");
        $sheet->mergeCells('I'.($ttdRow + 5).':K'.($ttdRow + 5));
        $sheet->setCellValue('I'.($ttdRow + 5), $namaPencetak);
        $sheet->mergeCells('I'.($ttdRow + 6).':K'.($ttdRow + 6));
        $sheet->setCellValue('I'.($ttdRow + 6), "NIP. {$nipPencetak}");
        $sheet->getStyle("I{$ttdRow}:K".($ttdRow + 6))->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 9.5],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
        ]);
        $sheet->getStyle('I'.($ttdRow + 5))->getFont()->setBold(true)->setUnderline(true);

        $sheet->getPageSetup()
            ->setOrientation(PageSetup::ORIENTATION_LANDSCAPE)
            ->setPaperSize(PageSetup::PAPERSIZE_A4)
            ->setFitToWidth(1)
            ->setFitToHeight(0);

        $slugUnit = preg_replace('/[^a-zA-Z0-9]+/', '_', strtolower($unitKerja));
        $filename = "Rekap_Presensi_{$slugUnit}_{$rekap['periode_kode']}_".date('Ymd_His').'.xlsx';

        return response()->streamDownload(function () use ($spreadsheet) {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'max-age=0',
        ]);
    }

    /**
     * Download template Excel presensi dengan data pegawai dari database
    /**
     * Download template Excel presensi dengan data pegawai dari database
     * Template berformat daily attendance seperti file contoh di backend/docs
     */
    public function downloadTemplateExcel(Request $request): StreamedResponse
    {
        $unitId = $this->getKepegawaianUnitId($request);
        if (! $unitId) {
            abort(403, 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.');
        }

        $jenisPegawai = $request->query('jenis'); // 'dosen' atau 'tendik'

        if (! in_array($jenisPegawai, ['dosen', 'tendik'])) {
            abort(400, 'Jenis pegawai harus "dosen" atau "tendik".');
        }

        // Ambil data pegawai aktif sesuai jenis dari unit
        $pegawaiList = Pegawai::where('unit_id', $unitId)
            ->where('aktif', true)
            ->where('jenis', $jenisPegawai)
            ->orderBy('nama')
            ->get(['NIP', 'nama', 'status_kepegawaian']);

        if ($pegawaiList->isEmpty()) {
            abort(404, "Tidak ada pegawai {$jenisPegawai} aktif di unit ini.");
        }

        $unitKerja = UnitKerja::find($unitId)?->nama ?? 'Unit';

        // Generate kolom tanggal untuk bulan berjalan
        $today = now();
        $year = $today->year;
        $month = $today->month;
        $monthName = Carbon::create($year, $month, 1)->locale('id')->translatedFormat('M');
        $daysInMonth = Carbon::create($year, $month, 1)->daysInMonth;

        $spreadsheet = new Spreadsheet;
        $spreadsheet->getProperties()
            ->setCreator('SIREMUN-P1 Universitas Andalas')
            ->setTitle("Template Presensi {$monthName} {$year} - ".ucfirst($jenisPegawai));

        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Presensi '.ucfirst($jenisPegawai));

        // Set column widths
        $sheet->getColumnDimension('A')->setWidth(20);
        $sheet->getColumnDimension('B')->setWidth(35);
        $sheet->getColumnDimension('C')->setWidth(30);
        $sheet->getColumnDimension('D')->setWidth(20);

        for ($day = 1; $day <= $daysInMonth; $day++) {
            $col = Coordinate::stringFromColumnIndex(4 + $day);
            $sheet->getColumnDimension($col)->setWidth(8);
        }

        // Header style
        $headerStyle = [
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 10],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '4472C4']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => '000000']]],
        ];

        // Write headers
        $sheet->setCellValue('A1', 'Nomor Pegawai');
        $sheet->setCellValue('B1', 'Nama Pegawai');
        $sheet->setCellValue('C1', 'Unit');
        $sheet->setCellValue('D1', 'Status Kepegawaian');

        for ($day = 1; $day <= $daysInMonth; $day++) {
            $col = Coordinate::stringFromColumnIndex(4 + $day);
            $dateLabel = sprintf('%02d %s', $day, $monthName);
            $sheet->setCellValue($col.'1', $dateLabel);
        }

        $lastCol = Coordinate::stringFromColumnIndex(4 + $daysInMonth);
        $sheet->getStyle('A1:'.$lastCol.'1')->applyFromArray($headerStyle);
        $sheet->getRowDimension(1)->setRowHeight(25);

        // Data rows
        $dataStyle = [
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'CCCCCC']]],
            'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
        ];

        $row = 2;
        foreach ($pegawaiList as $pegawai) {
            $sheet->setCellValueExplicit('A'.$row, $pegawai->NIP, DataType::TYPE_STRING);
            $sheet->setCellValue('B'.$row, $pegawai->nama);
            $sheet->setCellValue('C'.$row, $unitKerja);
            $sheet->setCellValue('D'.$row, $pegawai->status_kepegawaian ?? 'PNS');

            // Kolom tanggal berbeda untuk Dosen vs Tendik
            for ($day = 1; $day <= $daysInMonth; $day++) {
                $col = Coordinate::stringFromColumnIndex(4 + $day);
                $dayOfWeek = Carbon::create($year, $month, $day)->dayOfWeek;

                if ($dayOfWeek === 0 || $dayOfWeek === 6) {
                    $sheet->setCellValue($col.$row, 'OFF');
                    $sheet->getStyle($col.$row)->getFont()->getColor()->setRGB('999999');
                } else {
                    if ($jenisPegawai === 'tendik') {
                        // Format Tendik: H(4X)\nWFO\nIN 07:30\nOUT 16:00
                        $sheet->setCellValue($col.$row, "H(4X)\nWFO\nIN 07:30\nOUT 16:00");
                        $sheet->getStyle($col.$row)->getAlignment()->setWrapText(true);
                    } else {
                        // Format Dosen: H (sederhana)
                        $sheet->setCellValue($col.$row, '');
                    }
                }
            }

            $sheet->getStyle('A'.$row.':'.$lastCol.$row)->applyFromArray($dataStyle);
            $sheet->getStyle('A'.$row)->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);
            $sheet->getStyle('B'.$row)->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);
            $sheet->getStyle('C'.$row)->getAlignment()->setHorizontal(Alignment::HORIZONTAL_LEFT);
            $sheet->getStyle('D'.$row)->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

            for ($day = 1; $day <= $daysInMonth; $day++) {
                $col = Coordinate::stringFromColumnIndex(4 + $day);
                $sheet->getStyle($col.$row)->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
                if ($jenisPegawai === 'tendik') {
                    $sheet->getRowDimension($row)->setRowHeight(60);
                }
            }

            $row++;
        }

        $sheet->freezePane('E2'); // Freeze header dan 4 kolom pertama

        $slugUnit = preg_replace('/[^a-zA-Z0-9]+/', '_', strtolower($unitKerja));
        $filename = 'Template_Presensi_'.ucfirst($jenisPegawai)."_{$slugUnit}_{$monthName}_{$year}.xlsx";

        return response()->streamDownload(function () use ($spreadsheet) {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'max-age=0',
        ]);
    }
}
