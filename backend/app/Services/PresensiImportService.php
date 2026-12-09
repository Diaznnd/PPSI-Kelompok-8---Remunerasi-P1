<?php

namespace App\Services;

use App\Models\Pegawai;
use App\Models\PresensiBulanan;
use App\Models\PresensiReport;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Maatwebsite\Excel\Facades\Excel;
use PhpOffice\PhpSpreadsheet\IOFactory;

class PresensiImportService
{
    /**
     * Import presensi dari file Excel untuk Dosen atau Tendik
     *
     * @param  UploadedFile  $file
     * @param  string  $jenisPegawai  'dosen' atau 'tendik'
     * @param  string  $periode  Format YYYY-MM
     * @param  string  $mode  'replace' atau 'merge'
     * @return array ['success' => bool, 'report_id' => int, 'message' => string]
     */
    public function importPresensi($file, int $unitId, string $jenisPegawai, string $periode, string $nipOperator, string $mode = 'replace'): array
    {
        $startTime = microtime(true);

        try {
            DB::beginTransaction();

            // Parse file Excel
            $parseResult = $this->parseExcelFile($file);

            if (! $parseResult['success']) {
                return [
                    'success' => false,
                    'message' => $parseResult['message'],
                ];
            }

            $rows = $parseResult['rows'];
            $fileHash = md5_file($file->getRealPath());

            // Cek existing report (Draft) untuk unit + jenis + periode yang sama
            $existingReport = PresensiReport::where('unit_id', $unitId)
                ->where('jenis_pegawai', $jenisPegawai)
                ->where('periode', $periode)
                ->where('status_approval', 'draft')
                ->first();

            // Jika mode replace dan ada existing, hapus presensi_bulanan lama
            if ($mode === 'replace' && $existingReport) {
                $existingReport->presensiBulanan()->delete();
            }

            // Simpan bulk data
            $savedResult = $this->saveBulkPresensi($rows, $existingReport, $unitId, $jenisPegawai, $periode, $mode);

            // Create or update report
            $report = $this->createOrUpdateReport(
                $existingReport,
                $unitId,
                $jenisPegawai,
                $periode,
                $nipOperator,
                $file->getClientOriginalName(),
                $fileHash,
                $savedResult
            );

            $duration = round(microtime(true) - $startTime, 2);
            $report->update(['durasi' => $duration.'s', 'dimpor_at' => now()]);

            DB::commit();

            return [
                'success' => true,
                'report_id' => $report->id,
                'message' => "Import berhasil: {$savedResult['valid']} data valid, {$savedResult['gagal']} gagal",
                'jumlah_valid' => $savedResult['valid'],
                'jumlah_gagal' => $savedResult['gagal'],
            ];

        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('PresensiImportService::importPresensi failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return [
                'success' => false,
                'message' => 'Gagal import presensi: '.$e->getMessage(),
            ];
        }
    }

    /**
     * Parse file Excel dan ekstrak data presensi
     *
     * Format expected:
     * - Kolom A: Nomor Pegawai (NIP)
     * - Kolom B: Nama Pegawai
     * - Kolom C dst: Tanggal (01 Nov, 02 Nov, ..., 30 Nov)
     * - Nilai cell: H, WFH H, TD, OFF, atau kosong
     *
     * @param  UploadedFile  $file
     * @return array ['success' => bool, 'rows' => array, 'message' => string]
     */
    private function parseExcelFile($file): array
    {
        try {
            $spreadsheet = IOFactory::load($file->getRealPath());
            $worksheet = $spreadsheet->getActiveSheet();

            $rows = [];
            $headerRow = null;
            $dateColumns = []; // Map kolom index ke tanggal

            foreach ($worksheet->getRowIterator() as $rowIndex => $row) {
                $cellIterator = $row->getCellIterator();
                $cellIterator->setIterateOnlyExistingCells(false);

                $rowData = [];
                foreach ($cellIterator as $colIndex => $cell) {
                    $rowData[$colIndex] = $cell->getValue();
                }

                // Header row (asumsi baris 1 atau baris pertama yang ada "Nomor Pegawai")
                if ($headerRow === null && isset($rowData['A']) && stripos($rowData['A'], 'Nomor') !== false) {
                    $headerRow = $rowIndex;

                    // Parse kolom tanggal (C, D, E, ... dst)
                    foreach ($rowData as $colKey => $colValue) {
                        if (preg_match('/(\d{2})\s+\w+/', $colValue, $matches)) {
                            $dateColumns[$colKey] = (int) $matches[1]; // Simpan tanggal (1-31)
                        }
                    }

                    continue;
                }

                // Skip baris sebelum header atau baris kosong
                if ($headerRow === null || empty($rowData['A'])) {
                    continue;
                }

                // Data rows
                $nip = trim($rowData['A']);
                $nama = trim($rowData['B'] ?? '');

                if (empty($nip)) {
                    continue;
                }

                // Hitung kehadiran dari kolom tanggal
                $hadir = 0;
                $tidakDatang = 0;

                foreach ($dateColumns as $colKey => $tanggal) {
                    $status = trim(strtoupper($rowData[$colKey] ?? ''));
                    $mappedStatus = $this->mapStatusKehadiran($status);

                    if ($mappedStatus === 'hadir') {
                        $hadir += 1;
                    } elseif ($mappedStatus === 'tidak_hadir') {
                        $tidakDatang += 1;
                    }
                    // OFF dan kosong tidak dihitung
                }

                $rows[] = [
                    'NIP' => $nip,
                    'nama' => $nama,
                    'hadir' => $hadir,
                    'tidak_hadir' => $tidakDatang,
                ];
            }

            if (empty($rows)) {
                return [
                    'success' => false,
                    'message' => 'Tidak ada data presensi yang ditemukan dalam file',
                ];
            }

            return [
                'success' => true,
                'rows' => $rows,
            ];

        } catch (\Exception $e) {
            return [
                'success' => false,
                'message' => 'Gagal membaca file Excel: '.$e->getMessage(),
            ];
        }
    }

    /**
     * Map status kehadiran dari file MyUnand ke kategori
     *
     * @return string 'hadir', 'tidak_hadir', 'off', atau 'unknown'
     */
    private function mapStatusKehadiran(string $status): string
    {
        // H atau WFH H = Hadir
        if (in_array($status, ['H', 'WFH H'])) {
            return 'hadir';
        }

        // TD = Tidak Datang
        if ($status === 'TD') {
            return 'tidak_hadir';
        }

        // OFF = Libur
        if ($status === 'OFF') {
            return 'off';
        }

        // Kosong atau tidak dikenal
        return 'unknown';
    }

    /**
     * Simpan bulk data presensi_bulanan
     *
     * @param  PresensiReport|null  $existingReport
     * @return array ['valid' => int, 'gagal' => int, 'baris_gagal' => array]
     */
    private function saveBulkPresensi(array $rows, $existingReport, int $unitId, string $jenisPegawai, string $periode, string $mode): array
    {
        $valid = 0;
        $gagal = 0;
        $barisGagal = [];

        foreach ($rows as $index => $row) {
            $nip = $row['NIP'];

            // Validasi: NIP harus exist di pegawai
            $pegawai = Pegawai::where('NIP', $nip)->first();
            if (! $pegawai) {
                $gagal++;
                $barisGagal[] = [
                    'baris' => $index + 2, // +2 karena index dimulai 0 dan ada header
                    'nip' => $nip,
                    'alasan' => 'NIP tidak ditemukan di database',
                ];

                continue;
            }

            // Jika mode merge dan existing report, cek apakah NIP sudah ada
            if ($mode === 'merge' && $existingReport) {
                $existing = PresensiBulanan::where('presensi_report_id', $existingReport->id)
                    ->where('NIP', $nip)
                    ->first();

                if ($existing) {
                    // Update existing
                    $existing->update([
                        'hadir' => $row['hadir'],
                        'tidak_hadir' => $row['tidak_hadir'],
                    ]);
                    $valid++;

                    continue;
                }
            }

            // Create new (akan di-assign report_id setelah report dibuat)
            $valid++;
        }

        return [
            'valid' => $valid,
            'gagal' => $gagal,
            'baris_gagal' => $barisGagal,
            'rows_to_save' => $rows, // Simpan untuk proses selanjutnya
        ];
    }

    /**
     * Create or update PresensiReport
     *
     * @param  PresensiReport|null  $existingReport
     */
    private function createOrUpdateReport($existingReport, int $unitId, string $jenisPegawai, string $periode, string $nipOperator, string $namaFile, string $fileHash, array $savedResult): PresensiReport
    {
        $masaFile = Carbon::createFromFormat('Y-m', $periode)->locale('id')->translatedFormat('F Y');

        if ($existingReport) {
            // Update existing report
            $existingReport->update([
                'NIP' => $nipOperator,
                'nama_file' => $namaFile,
                'masa_file' => $masaFile,
                'file_hash' => $fileHash,
                'status' => $savedResult['gagal'] > 0 ? 'perlu_koreksi' : 'valid',
                'jumlah_valid' => $savedResult['valid'],
                'jumlah_gagal' => $savedResult['gagal'],
                'baris_gagal' => $savedResult['baris_gagal'],
            ]);

            return $existingReport;
        }

        // Create new report
        $report = PresensiReport::create([
            'unit_id' => $unitId,
            'jenis_pegawai' => $jenisPegawai,
            'NIP' => $nipOperator,
            'periode' => $periode,
            'nama_file' => $namaFile,
            'masa_file' => $masaFile,
            'file_hash' => $fileHash,
            'status' => $savedResult['gagal'] > 0 ? 'perlu_koreksi' : 'valid',
            'status_approval' => 'draft',
            'jumlah_valid' => $savedResult['valid'],
            'jumlah_gagal' => $savedResult['gagal'],
            'baris_gagal' => $savedResult['baris_gagal'],
        ]);

        // Simpan presensi_bulanan dengan report_id yang baru dibuat
        foreach ($savedResult['rows_to_save'] as $row) {
            $pegawai = Pegawai::where('NIP', $row['NIP'])->first();
            if ($pegawai) {
                PresensiBulanan::create([
                    'presensi_report_id' => $report->id,
                    'NIP' => $row['NIP'],
                    'hadir' => $row['hadir'],
                    'tidak_hadir' => $row['tidak_hadir'],
                    'hari_kerja' => $row['hadir'] + $row['tidak_hadir'], // Estimasi awal
                ]);
            }
        }

        return $report;
    }
}
