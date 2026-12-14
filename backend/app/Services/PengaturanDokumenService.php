<?php

namespace App\Services;

use App\Models\Akun;
use App\Models\KonfigurasiSistem;
use App\Models\Pegawai;
use App\Models\PengajuanP1;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Carbon;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

class PengaturanDokumenService
{
    public const CONFIG_KEY = 'pengaturan_dokumen';

    public static function defaults(): array
    {
        return [
            'kepalaUpt' => [
                'nama' => '',
                'nip' => '',
                'jabatan' => 'Kepala UPT Remunerasi',
                'pangkatGolongan' => '',
                'nomorSk' => '',
                'berlakuMulai' => null,
            ],
            'penanggungJawab' => [
                'nama' => 'Dr. Hefrizal Handra, M.Soc.Sc',
                'nip' => '196510201993021001',
                'jabatan' => 'Wakil Rektor II (Bidang Keuangan & Umum)',
                'pangkatGolongan' => '',
                'nomorSk' => '',
                'berlakuMulai' => null,
            ],
            'formatNomorAmprah' => 'AMP/P1/{TAHUN}/{BULAN}/{UNIT}/{URUT}',
            'formatNomorRekap' => 'REKAP/P1/{TAHUN}/{BULAN}/{URUT}',
            'kotaTandaTangan' => 'Padang',
        ];
    }

    public static function ambil(): array
    {
        return array_replace_recursive(self::defaults(), (array) KonfigurasiSistem::ambil(self::CONFIG_KEY, []));
    }

    public static function kepalaUpt(?Akun $fallbackUser = null): array
    {
        $cfg = self::ambil()['kepalaUpt'] ?? [];
        $nama = trim((string) ($cfg['nama'] ?? ''));
        $nip = trim((string) ($cfg['nip'] ?? ''));
        $jabatan = trim((string) ($cfg['jabatan'] ?? ''));

        if ($nama === '' && ! $fallbackUser) {
            $fallbackUser = Akun::with('pegawai')
                ->where('aktif', true)
                ->where(function ($q) {
                    $q->where('peran', 'upt_remunerasi')
                        ->orWhereHas('roleUnits', fn ($rq) => $rq->where('peran', 'upt_remunerasi')->where('aktif', true));
                })
                ->first();
        } elseif ($fallbackUser) {
            $fallbackUser->loadMissing('pegawai');
        }

        $namaFallback = trim((string) ($fallbackUser?->nama ?: ($fallbackUser?->pegawai?->nama ?: ($fallbackUser?->username ?? ''))));
        $nipFallback = trim((string) ($fallbackUser?->NIP ?? ''));

        return [
            'nama' => $nama !== '' ? $nama : ($namaFallback !== '' ? $namaFallback : 'Ketua UPT Remunerasi'),
            'nip' => $nip !== '' ? $nip : ($nipFallback !== '' ? $nipFallback : '-'),
            'jabatan' => $jabatan !== '' ? $jabatan : 'Ketua UPT Remunerasi Universitas Andalas',
        ];
    }

    public static function penanggungJawab(): array
    {
        $cfg = self::ambil()['penanggungJawab'] ?? [];
        $nama = trim((string) ($cfg['nama'] ?? ''));
        $nip = trim((string) ($cfg['nip'] ?? ''));
        $jabatan = trim((string) ($cfg['jabatan'] ?? ''));

        return [
            'nama' => $nama !== '' ? $nama : 'Dr. Hefrizal Handra, M.Soc.Sc',
            'nip' => $nip !== '' ? $nip : '196510201993021001',
            'jabatan' => $jabatan !== '' ? $jabatan : 'Wakil Rektor II (Bidang Keuangan & Umum)',
        ];
    }

    public static function kotaTandaTangan(): string
    {
        $kota = trim((string) (self::ambil()['kotaTandaTangan'] ?? ''));

        return $kota !== '' ? $kota : 'Padang';
    }

    public static function logoUnandBase64(): ?string
    {
        $svgPath = public_path('LOGO UNAND.svg');
        if (! file_exists($svgPath)) {
            $svgPath = base_path('../frontend/public/LOGO UNAND.svg');
        }
        if (file_exists($svgPath)) {
            return 'data:image/svg+xml;base64,'.base64_encode((string) file_get_contents($svgPath));
        }

        $pngPath = public_path('LOGO UNAND.png');
        if (file_exists($pngPath)) {
            return 'data:image/png;base64,'.base64_encode((string) file_get_contents($pngPath));
        }

        return null;
    }

    public static function approvalPengajuan(PengajuanP1 $pengajuan): array
    {
        $pengajuan->loadMissing('riwayatStatus');
        $status = strtolower((string) $pengajuan->status);

        $riwayatVerif = $pengajuan->riwayatStatus
            ->sortByDesc('id')
            ->first(fn ($r) => in_array(strtolower((string) $r->ke_status), ['diverifikasi', 'terverifikasi'], true));

        $verifNip = $riwayatVerif?->NIP;
        $verifNama = $verifNip
            ? (Pegawai::where('NIP', $verifNip)->value('nama')
                ?? Akun::where('NIP', $verifNip)->value('nama')
                ?? $verifNip)
            : null;

        $sudahSah = in_array($status, ['disahkan', 'netto_ditetapkan', 'amprah_tersedia', 'disetujui', 'selesai'], true);
        $sudahVerif = $sudahSah || in_array($status, ['diverifikasi', 'terverifikasi'], true);

        $label = $sudahSah
            ? 'DISETUJUI & DISAHKAN'
            : ($sudahVerif ? 'DIVERIFIKASI' : 'MENUNGGU PENGESAHAN');

        $kepala = self::kepalaUpt();

        return [
            'status' => $pengajuan->status,
            'sudah_disetujui' => $sudahSah,
            'sudah_diverifikasi' => $sudahVerif,
            'label' => $label,
            'verifikator_nama' => $verifNama,
            'verifikator_nip' => $verifNip,
            'verifikator_at' => $riwayatVerif?->dicatat_at?->locale('id')->translatedFormat('d F Y, H.i'),
            'pengesah_nama' => $sudahSah ? $kepala['nama'] : null,
            'pengesah_nip' => $sudahSah ? $kepala['nip'] : null,
            'pengesah_at' => $pengajuan->disahkan_at?->locale('id')->translatedFormat('d F Y, H.i'),
        ];
    }

    public static function formatNomorAmprah(string $periode, ?string $unitKode, int $urut): string
    {
        $pola = trim((string) (self::ambil()['formatNomorAmprah'] ?? ''));
        if ($pola === '') {
            $pola = 'AMP/P1/{TAHUN}/{BULAN}/{UNIT}/{URUT}';
        }

        [$tahun, $bulan] = self::pecahPeriode($periode);
        $unit = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($unitKode ?: 'UNIT')) ?: 'UNIT');
        $seq = str_pad((string) max(1, $urut), 3, '0', STR_PAD_LEFT);

        return str_replace(
            ['{TAHUN}', '{BULAN}', '{UNIT}', '{URUT}'],
            [$tahun, $bulan, $unit, $seq],
            $pola
        );
    }

    public static function formatNomorRekap(string $periode, int $urut = 1): string
    {
        $pola = trim((string) (self::ambil()['formatNomorRekap'] ?? ''));
        if ($pola === '') {
            $pola = 'REKAP/P1/{TAHUN}/{BULAN}/{URUT}';
        }

        [$tahun, $bulan] = self::pecahPeriode($periode);
        $seq = str_pad((string) max(1, $urut), 3, '0', STR_PAD_LEFT);

        return str_replace(
            ['{TAHUN}', '{BULAN}', '{URUT}'],
            [$tahun, $bulan, $seq],
            $pola
        );
    }

    /**
     * @return array{0: string, 1: string}
     */
    private static function pecahPeriode(string $periode): array
    {
        if (preg_match('/^(\d{4})-(\d{2})$/', $periode, $m)) {
            return [$m[1], $m[2]];
        }

        return [now()->format('Y'), now()->format('m')];
    }

    public static function daftarTemplate(): array
    {
        return [
            [
                'kode' => 'TPL-PRESENSI-DOSEN',
                'nama' => 'Template Impor Rekap Presensi Dosen (Excel)',
                'tipe' => 'XLSX',
                'revisi' => 'v2.0',
                'ukuran' => '8 KB',
                'tanggal' => '2026-02-01',
            ],
            [
                'kode' => 'TPL-PRESENSI-TENDIK',
                'nama' => 'Template Impor Rekap Presensi Tendik (Excel)',
                'tipe' => 'XLSX',
                'revisi' => 'v2.0',
                'ukuran' => '9 KB',
                'tanggal' => '2026-02-01',
            ],
            [
                'kode' => 'TPL-VERIF-PDF',
                'nama' => 'Contoh Format Lembar Verifikasi Resmi UPT Remunerasi',
                'tipe' => 'PDF',
                'revisi' => 'v1.2',
                'ukuran' => '45 KB',
                'tanggal' => '2026-02-01',
            ],
            [
                'kode' => 'TPL-AMPRAH-PDF',
                'nama' => 'Panduan Penomoran & Format Resmi Amprah P1',
                'tipe' => 'PDF',
                'revisi' => 'v1.1',
                'ukuran' => '42 KB',
                'tanggal' => '2026-02-01',
            ],
            [
                'kode' => 'REG-P1-2026',
                'nama' => 'Ringkasan Ketentuan Perhitungan P1 (Peraturan Rektor No. 2/2026)',
                'tipe' => 'PDF',
                'revisi' => '2026',
                'ukuran' => '52 KB',
                'tanggal' => '2026-01-02',
            ],
        ];
    }

    /**
     * @return array{filename: string, content: string, mime: string}|null
     */
    public static function buatFileTemplate(string $kode): ?array
    {
        $cfg = self::ambil();
        $kepala = self::kepalaUpt();
        $pj = self::penanggungJawab();
        $kota = self::kotaTandaTangan();
        $periode = PeriodeLockService::periodeBerjalan();
        $contohAmprah = self::formatNomorAmprah($periode, 'FTI', 1);
        $contohRekap = self::formatNomorRekap($periode, 1);

        if ($kode === 'TPL-PRESENSI-DOSEN' || $kode === 'TPL-PRESENSI-TENDIK') {
            $isTendik = $kode === 'TPL-PRESENSI-TENDIK';
            $bulanAbsensi = Carbon::createFromFormat('Y-m-d', $periode.'-01');
            $year = (int) $bulanAbsensi->year;
            $month = (int) $bulanAbsensi->month;
            $monthName = $bulanAbsensi->copy()->locale('id')->translatedFormat('M');
            $daysInMonth = $bulanAbsensi->daysInMonth;

            $spreadsheet = new Spreadsheet;
            $spreadsheet->getProperties()
                ->setCreator('SIREMUN-P1 Universitas Andalas')
                ->setTitle('Template Presensi '.($isTendik ? 'Tendik' : 'Dosen'));

            $sheet = $spreadsheet->getActiveSheet();
            $sheet->setTitle($isTendik ? 'Presensi Tendik' : 'Presensi Dosen');
            $sheet->getColumnDimension('A')->setWidth(20);
            $sheet->getColumnDimension('B')->setWidth(32);
            $sheet->getColumnDimension('C')->setWidth(28);
            $sheet->getColumnDimension('D')->setWidth(20);

            $sheet->setCellValue('A1', 'Nomor Pegawai');
            $sheet->setCellValue('B1', 'Nama Pegawai');
            $sheet->setCellValue('C1', 'Unit');
            $sheet->setCellValue('D1', 'Status Kepegawaian');

            for ($day = 1; $day <= $daysInMonth; $day++) {
                $col = Coordinate::stringFromColumnIndex(4 + $day);
                $sheet->getColumnDimension($col)->setWidth($isTendik ? 15 : 8);
                $sheet->setCellValue($col.'1', sprintf('%02d %s', $day, $monthName));
            }

            $lastCol = Coordinate::stringFromColumnIndex(4 + $daysInMonth);
            $sheet->getStyle('A1:'.$lastCol.'1')->applyFromArray([
                'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 10],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '4472C4']],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => '000000']]],
            ]);

            $sheet->setCellValueExplicit('A2', '199001012020121001', DataType::TYPE_STRING);
            $sheet->setCellValue('B2', $isTendik ? 'Contoh Tendik, S.Kom.' : 'Contoh Dosen, M.T.');
            $sheet->setCellValue('C2', 'Fakultas Teknologi Informasi');
            $sheet->setCellValue('D2', 'PNS');

            $weekdayNo = 0;
            for ($day = 1; $day <= $daysInMonth; $day++) {
                $col = Coordinate::stringFromColumnIndex(4 + $day);
                $dayOfWeek = Carbon::create($year, $month, $day)->dayOfWeek;
                if ($dayOfWeek === 0 || $dayOfWeek === 6) {
                    $sheet->setCellValue($col.'2', 'OFF');
                } else {
                    $weekdayNo++;
                    if ($isTendik) {
                        $val = match ($weekdayNo) {
                            3 => "H(3X)\nWFH\nIN 07:30\nOUT 16:00",
                            5 => 'C',
                            7 => 'DL',
                            9 => 'TD',
                            default => "H(4X)\nWFO\nIN 07:30\nOUT 16:00",
                        };
                    } else {
                        $val = match ($weekdayNo) {
                            5 => 'C',
                            7 => 'DL',
                            9 => 'TD',
                            default => 'H(4X)',
                        };
                    }
                    $sheet->setCellValue($col.'2', $val);
                }
                $sheet->getStyle($col.'2')->getAlignment()->setWrapText(true)->setHorizontal(Alignment::HORIZONTAL_CENTER);
            }
            if ($isTendik) {
                $sheet->getRowDimension(2)->setRowHeight(60);
            }

            ob_start();
            (new Xlsx($spreadsheet))->save('php://output');
            $binary = (string) ob_get_clean();

            return [
                'filename' => $isTendik
                    ? 'Template_Impor_Presensi_Tendik_SIREMUN_P1.xlsx'
                    : 'Template_Impor_Presensi_Dosen_SIREMUN_P1.xlsx',
                'content' => $binary,
                'mime' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            ];
        }

        if ($kode === 'TPL-VERIF-PDF') {
            $logoBase64 = null;
            $logoPng = public_path('LOGO UNAND.png');
            $logoSvg = base_path('../frontend/public/LOGO UNAND.svg');
            if (file_exists($logoPng)) {
                $logoBase64 = 'data:image/png;base64,'.base64_encode(file_get_contents($logoPng));
            } elseif (file_exists($logoSvg)) {
                $logoBase64 = 'data:image/svg+xml;base64,'.base64_encode(file_get_contents($logoSvg));
            }

            $pdf = Pdf::loadView('pdf.lembar-verifikasi', [
                'kop' => [
                    'kementerian' => 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI',
                    'universitas' => 'UNIVERSITAS ANDALAS',
                    'upt' => 'UPT REMUNERASI',
                    'alamat' => 'Gedung Rektorat, Limau Manis Padang Kode Pos 25163',
                    'kontak' => 'Telepon : 0751-71181,71175,71086,71087,71699 Faksimile : 0751-71085',
                    'web_email' => 'Website: www.unand.ac.id  e-mail : sekretariatrektor@unand.ac.id',
                ],
                'pejabat' => $kepala,
                'pengajuan' => [
                    'nomor_pengajuan' => $contohRekap,
                    'unit' => 'Contoh Unit Kerja (FTI)',
                    'periode' => $periode,
                    'jumlah_penerima' => 25,
                    'jumlah_kotor' => 125000000,
                    'kelompok' => 'Dosen / Tenaga Kependidikan',
                ],
                'titimangsa' => [
                    'tempat' => $kota,
                    'tanggal' => now()->locale('id')->translatedFormat('d F Y'),
                ],
                'logoBase64' => $logoBase64,
            ])->setPaper('a4', 'portrait');

            return [
                'filename' => 'Contoh_Lembar_Verifikasi_UPT.pdf',
                'content' => $pdf->output(),
                'mime' => 'application/pdf',
            ];
        }

        if ($kode === 'TPL-AMPRAH-PDF') {
            $html = sprintf(
                '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:12px;line-height:1.5;margin:28px;}h2{margin:0 0 6px;color:#065f46;}table{width:100%%;border-collapse:collapse;margin-top:14px;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;}th{background:#f1f5f9;}</style></head><body>'
                .'<h2>Panduan Format Resmi Dokumen P1 Bruto</h2>'
                .'<p>Universitas Andalas — SIREMUN-P1</p>'
                .'<table>'
                .'<tr><th>Pengaturan Aktif</th><th>Nilai</th></tr>'
                .'<tr><td>Pola Nomor Rekapitulasi</td><td>%s (Contoh: %s)</td></tr>'
                .'<tr><td>Kota Tanda Tangan</td><td>%s</td></tr>'
                .'<tr><td>Penandatangan 1 (Kepala UPT Remunerasi)</td><td>%s (NIP. %s) — %s</td></tr>'
                .'<tr><td>Penandatangan 2 (Rekapitulasi)</td><td>%s (NIP. %s) — %s</td></tr>'
                .'<tr><td>Dokumen Terbit Otomatis</td><td>Lembar Verifikasi Resmi (PDF), Amprah P1 Bruto (PDF/Excel SAKU), Slip P1 Bruto (PDF)</td></tr>'
                .'</table>'
                .'</body></html>',
                e($cfg['formatNomorRekap']),
                e($contohRekap),
                e($kota),
                e($kepala['nama']),
                e($kepala['nip']),
                e($kepala['jabatan']),
                e($pj['nama']),
                e($pj['nip']),
                e($pj['jabatan'])
            );

            return [
                'filename' => 'Panduan_Format_Dokumen_P1.pdf',
                'content' => Pdf::loadHTML($html)->setPaper('a4', 'portrait')->output(),
                'mime' => 'application/pdf',
            ];
        }

        if ($kode === 'REG-P1-2026') {
            $html = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:12px;line-height:1.6;margin:28px;}h2{color:#065f46;}ul{padding-left:18px;}</style></head><body>'
                .'<h2>Ringkasan Ketentuan Perhitungan P1 (Peraturan Rektor No. 2 Tahun 2026)</h2>'
                .'<ul>'
                .'<li>P1 Gross = 40% x Nilai Jabatan x Pengali Status Kepegawaian (PNS/Tetap 100%, CPNS/CPT-PTNBH 80%, Tugas Belajar 60%).</li>'
                .'<li>Potongan ketidakhadiran harian dihitung sesuai tabel keterlambatan, pulang cepat, cuti/izin, dan alpa; ketidakhadiran lebih dari 50% hari kerja menyebabkan P1 = Rp 0.</li>'
                .'<li>Hukuman disiplin: Ringan 0%, Sedang 25%, Berat 100% (atau mengikuti jabatan baru untuk penurunan/pembebasan jabatan).</li>'
                .'<li>Sistem SIREMUN-P1 mengelola perhitungan P1 Bruto sebelum pajak; pemotongan pajak dan pencairan dilakukan di sistem keuangan universitas.</li>'
                .'</ul></body></html>';

            return [
                'filename' => 'Ringkasan_Ketentuan_P1_Peraturan_Rektor_2_2026.pdf',
                'content' => Pdf::loadHTML($html)->setPaper('a4', 'portrait')->output(),
                'mime' => 'application/pdf',
            ];
        }

        return null;
    }
}
