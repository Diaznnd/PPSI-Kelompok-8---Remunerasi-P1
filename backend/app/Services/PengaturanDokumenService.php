<?php

namespace App\Services;

use App\Models\Akun;
use App\Models\KonfigurasiSistem;
use Barryvdh\DomPDF\Facade\Pdf;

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
                'nama' => '',
                'nip' => '',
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

        return [
            'nama' => $nama !== '' ? $nama : ($fallbackUser?->nama ?? 'Ketua UPT Remunerasi'),
            'nip' => $nip !== '' ? $nip : ($fallbackUser?->NIP ?? '-'),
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
            'nama' => $nama !== '' ? $nama : 'Pejabat Penanggung Jawab',
            'nip' => $nip !== '' ? $nip : '-',
            'jabatan' => $jabatan !== '' ? $jabatan : 'Wakil Rektor II (Bidang Keuangan & Umum)',
        ];
    }

    public static function kotaTandaTangan(): string
    {
        $kota = trim((string) (self::ambil()['kotaTandaTangan'] ?? ''));

        return $kota !== '' ? $kota : 'Padang';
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
                'kode' => 'TPL-PRESENSI-CSV',
                'nama' => 'Template Impor Rekap Presensi Bulanan (CSV)',
                'tipe' => 'CSV',
                'revisi' => 'v2.0',
                'ukuran' => '2 KB',
                'tanggal' => '2026-01-15',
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

        if ($kode === 'TPL-PRESENSI-CSV') {
            $csv = implode("\n", [
                'NIP,Nama,Hari_Kerja,Hadir,Tidak_Hadir,Cuti_Izin,Terlambat_Menit,Pulang_Cepat_Menit',
                '199001012020121001,Contoh Nama Pegawai,22,22,0,0,0,0',
            ])."\n";

            return [
                'filename' => 'Template_Impor_Presensi_SIREMUN_P1.csv',
                'content' => $csv,
                'mime' => 'text/csv; charset=UTF-8',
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
                .'<h2>Panduan Penomoran & Format Resmi Dokumen P1</h2>'
                .'<p>Universitas Andalas — SIREMUN-P1</p>'
                .'<table>'
                .'<tr><th>Pengaturan</th><th>Nilai Aktif</th></tr>'
                .'<tr><td>Pola Nomor Amprah</td><td>%s (Contoh: %s)</td></tr>'
                .'<tr><td>Pola Nomor Rekap</td><td>%s (Contoh: %s)</td></tr>'
                .'<tr><td>Kota Tanda Tangan</td><td>%s</td></tr>'
                .'<tr><td>Kepala UPT Remunerasi</td><td>%s (NIP. %s) — %s</td></tr>'
                .'<tr><td>Penanggung Jawab</td><td>%s (NIP. %s) — %s</td></tr>'
                .'</table>'
                .'</body></html>',
                e($cfg['formatNomorAmprah']),
                e($contohAmprah),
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
                'filename' => 'Panduan_Format_Amprah_dan_Penomoran_P1.pdf',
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
