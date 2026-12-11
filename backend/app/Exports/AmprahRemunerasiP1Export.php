<?php

namespace App\Exports;

use App\Models\ParameterRemunerasi;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Spreadsheet;

/**
 * Excel amprah sesuai template resmi "D6 - v3-template-amprah-remun-p1.xlsx".
 *
 * Template dimuat apa adanya (header 2 baris, nomor kolom, sheet Keterangan Kolom)
 * lalu baris data diisi mulai baris 5. Kolom pajak (PPh21, TER, Tabungan Pajak)
 * dan Kode Bank sengaja dikosongkan untuk diisi manual; Netto = Bruto - PPh21.
 * Judul kolom "Nilai P1 x%" mengikuti parameter PERSEN_P1 (Pasal 9 Peraturan Rektor No. 2/2026: 40%).
 */
class AmprahRemunerasiP1Export
{
    public const TEMPLATE = 'templates/amprah-remun-p1.xlsx';

    private const BARIS_AWAL = 5;

    /** Jumlah baris contoh bernomor yang sudah ada di template (baris 5-8). */
    private const BARIS_TEMPLATE = 4;

    /**
     * @param  array<int, array<string, mixed>>  $rows  Baris dari AmprahDokumenService::susunDokumen()['data']
     */
    public function __construct(private array $rows, private ?float $persenP1 = null) {}

    public function buildSpreadsheet(): Spreadsheet
    {
        $spreadsheet = IOFactory::load(resource_path(self::TEMPLATE));
        $sheet = $spreadsheet->getSheetByName('Amprah Remunerasi P1') ?? $spreadsheet->getSheet(0);

        $jumlah = count($this->rows);
        if ($jumlah > self::BARIS_TEMPLATE) {
            $sheet->insertNewRowBefore(self::BARIS_AWAL + self::BARIS_TEMPLATE, $jumlah - self::BARIS_TEMPLATE);
        } elseif ($jumlah < self::BARIS_TEMPLATE) {
            $sheet->removeRow(self::BARIS_AWAL + max($jumlah, 1), self::BARIS_TEMPLATE - max($jumlah, 1));
        }

        foreach (array_values($this->rows) as $i => $row) {
            $r = self::BARIS_AWAL + $i;
            $sheet->setCellValue("A{$r}", $i + 1);
            $sheet->setCellValue("B{$r}", $row['nama'] ?? '');
            $sheet->setCellValueExplicit("C{$r}", (string) ($row['nip'] ?? ''), DataType::TYPE_STRING);
            $sheet->setCellValue("D{$r}", $row['pangkat'] ?? '-');
            $sheet->setCellValue("E{$r}", $row['jabatan'] ?? '-');
            $sheet->setCellValue("F{$r}", $row['grade'] ?? '-');
            $sheet->setCellValue("G{$r}", $row['unit'] ?? '-');
            $sheet->setCellValue("H{$r}", null);
            $sheet->setCellValue("I{$r}", (float) ($row['remGrade'] ?? 0));
            $sheet->setCellValue("J{$r}", (float) ($row['remP1'] ?? 0));
            $sheet->setCellValue("K{$r}", (float) ($row['pengurangan'] ?? 0));
            $sheet->setCellValue("L{$r}", (float) ($row['bruto'] ?? 0));
            $sheet->setCellValue("M{$r}", null);
            $sheet->setCellValue("N{$r}", null);
            $sheet->setCellValue("O{$r}", null);
            $sheet->setCellValue("P{$r}", "=L{$r}-M{$r}");
        }

        if ($jumlah === 0) {
            $sheet->setCellValue('A'.self::BARIS_AWAL, null);
        } else {
            $akhir = self::BARIS_AWAL + $jumlah - 1;
            $sheet->getStyle('I'.self::BARIS_AWAL.":P{$akhir}")->getNumberFormat()->setFormatCode('#,##0');
        }

        $persen = rtrim(rtrim(number_format($this->persenP1 ?? $this->persenP1Parameter(), 2, '.', ''), '0'), '.');
        $sheet->setCellValue('J2', "Nilai P1 {$persen}% (Rp.)");
        $spreadsheet->getSheetByName('Keterangan Kolom')?->setCellValue('B18', "Nilai P1 {$persen}%");

        $spreadsheet->setActiveSheetIndex(0);

        return $spreadsheet;
    }

    private function persenP1Parameter(): float
    {
        return (float) (ParameterRemunerasi::where('kode', 'PERSEN_P1')->value('nilai') ?? 40);
    }
}
