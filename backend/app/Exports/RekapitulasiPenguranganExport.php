<?php

namespace App\Exports;

use App\Models\ParameterRemunerasi;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class RekapitulasiPenguranganExport
{
    protected Collection $data;

    protected string $unitNama;

    protected string $periode;

    /**
     * Tabel referensi Tukin Per Bulan (Grade -> Nilai Rupiah)
     */
    private const TUKIN_TABLE = [
        [14, 10869000],
        [12, 7542000],
        [11, 6282000],
        [10, 5232000],
        [9, 4575000],
        [8, 3936000],
        [7, 3570000],
        [6, 2991000],
        [5, 2709000],
        [3, 2430000],
    ];

    public function __construct(Collection $data, string $unitNama, string $periode)
    {
        $this->data = $data;
        $this->unitNama = $unitNama;
        $this->periode = $periode;
    }

    /**
     * Persentase potongan status pegawai (desimal) sesuai Peraturan Rektor:
     * CPNS & CPT-PTNBH dibayar 80%, Tugas Belajar 60%, PTT bukan penerima P1.
     *
     * @return array{cpns: float, cpt: float, tubel: float, ptt: float}
     */
    private function potonganStatus(): array
    {
        $param = ParameterRemunerasi::whereIn('kode', ['PERSEN_STATUS_CPNS', 'PERSEN_STATUS_CPT_PTNBH', 'PERSEN_STATUS_TUBEL'])
            ->pluck('nilai', 'kode');
        $potong = fn (string $kode, float $bawaan): float => max(0.0, 100.0 - (float) ($param[$kode] ?? $bawaan)) / 100;

        return [
            'cpns' => $potong('PERSEN_STATUS_CPNS', 80),
            'cpt' => $potong('PERSEN_STATUS_CPT_PTNBH', 80),
            'tubel' => $potong('PERSEN_STATUS_TUBEL', 60),
            'ptt' => 1.0,
        ];
    }

    /**
     * Bangun objek Spreadsheet lengkap sesuai format resmi FORM.xlsx
     */
    public function buildSpreadsheet(): Spreadsheet
    {
        $spreadsheet = new Spreadsheet;
        $spreadsheet->getProperties()
            ->setCreator('SIREMUN-P1')
            ->setTitle('Rekapitulasi Pengurangan Remunerasi P1');

        // 1. Sheet Tukin Per Bulan (hidden)
        $tukinSheet = $spreadsheet->getActiveSheet();
        $this->buildTukinSheet($tukinSheet);

        // 2. Sheet SKP Individu (hidden)
        $skpSheet = $spreadsheet->createSheet();
        $this->buildHiddenPlaceholderSheet($skpSheet, 'SKP Individu', 'Penyetaraan Penilaian SKP / Kinerja Individu');

        // 3. Sheet PNS-PENGURANGAN (visible - utama)
        $mainSheet = $spreadsheet->createSheet();
        $this->buildMainSheet($mainSheet);

        // 4. Sheet Rakaitulasi (hidden)
        $rekapSheet = $spreadsheet->createSheet();
        $this->buildHiddenPlaceholderSheet($rekapSheet, 'Rakaitulasi', 'Rekapitulasi Gabungan Unit');

        // 5. Sheet Laporan (hidden)
        $laporanSheet = $spreadsheet->createSheet();
        $this->buildHiddenPlaceholderSheet($laporanSheet, 'Laporan', 'Laporan Ringkasan Remunerasi P1');

        // Aktifkan sheet PNS-PENGURANGAN
        $spreadsheet->setActiveSheetIndex(2);

        return $spreadsheet;
    }

    private function buildTukinSheet(Worksheet $sheet): void
    {
        $sheet->setTitle('Tukin Per Bulan');
        $sheet->setSheetState(Worksheet::SHEETSTATE_HIDDEN);

        $sheet->setCellValue('B2', 'TABEL TUNJANGAN KINERJA / REMUNERASI PER GRADE');
        $sheet->getStyle('B2')->getFont()->setBold(true)->setSize(11);

        $sheet->setCellValue('C5', 'Grade');
        $sheet->setCellValue('D5', 'Remunerasi Per Grade (Rp)');
        $sheet->getStyle('C5:D5')->applyFromArray([
            'font' => ['bold' => true],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => 'FF92D050']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN]],
        ]);

        $row = 6;
        foreach (self::TUKIN_TABLE as [$grade, $nilai]) {
            $sheet->setCellValue("C{$row}", $grade);
            $sheet->setCellValue("D{$row}", $nilai);
            $sheet->getStyle("D{$row}")->getNumberFormat()->setFormatCode('#,##0');
            $sheet->getStyle("C{$row}:D{$row}")->applyFromArray([
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN]],
            ]);
            $row++;
        }

        $sheet->getColumnDimension('C')->setWidth(12);
        $sheet->getColumnDimension('D')->setWidth(26);
    }

    private function buildHiddenPlaceholderSheet(Worksheet $sheet, string $title, string $heading): void
    {
        $sheet->setTitle($title);
        $sheet->setSheetState(Worksheet::SHEETSTATE_HIDDEN);
        $sheet->setCellValue('B2', $heading);
        $sheet->getStyle('B2')->getFont()->setBold(true);
    }

    private function buildMainSheet(Worksheet $sheet): void
    {
        $sheet->setTitle('PNS-PENGURANGAN');
        $sheet->setSheetState(Worksheet::SHEETSTATE_VISIBLE);

        // Format bulan untuk judul B1 (contoh: Aug 2026)
        $bulanTahun = $this->periode;
        if (preg_match('/^(\d{4})-(\d{2})$/', $this->periode, $m)) {
            $bulanTahun = Carbon::createFromDate((int) $m[1], (int) $m[2], 1)->format('M Y');
        }

        // Row 1: Judul
        $sheet->setCellValue('B1', "Rekapitulasi Pengurangan Remunerasi P1 Bulan {$bulanTahun}");
        $sheet->getStyle('B1')->getFont()->setBold(true)->setSize(12);

        // Row 2-4: Multi-row Header
        $verticalCols = [
            'B' => 'No',
            'C' => 'Nama',
            'D' => 'NIP',
            'E' => 'Pangkat/Gol.',
            'F' => 'Nama Jabatan',
            'G' => 'Grade Jabatan',
            'H' => 'Unit/Fakultas',
            'I' => 'Remunerasi Per Grade Jabatan',
            'BB' => 'Total Pengurangan',
            'BC' => 'Jumlah Bruto',
        ];

        foreach ($verticalCols as $col => $label) {
            $sheet->setCellValue("{$col}2", $label);
            $sheet->mergeCells("{$col}2:{$col}4");
        }

        // J2:J3, K2:K3, AX2:AX3, AY2:AY3
        $sheet->setCellValue('J2', 'Kehadiran (P1)');
        $sheet->mergeCells('J2:J3');
        $sheet->setCellValue('J4', 0.4);
        $sheet->getStyle('J4')->getNumberFormat()->setFormatCode('0%');

        $sheet->setCellValue('K2', 'P1/Bulan (Rp.)');
        $sheet->mergeCells('K2:K3');

        // AX..BA: Potongan status pegawai (Peraturan Rektor: CPNS/CPT-PTNBH 80%, Tugas Belajar 60%, PTT non-penerima P1)
        $potonganStatus = $this->potonganStatus();
        $sheet->setCellValue('AX2', 'Status Pegawai');
        $sheet->mergeCells('AX2:BA2');
        foreach ([
            'AX' => ['CPNS', $potonganStatus['cpns']],
            'AY' => ['CPT-PTNBH', $potonganStatus['cpt']],
            'AZ' => ['Tugas Belajar', $potonganStatus['tubel']],
            'BA' => ['PTT (Non-Penerima P1)', $potonganStatus['ptt']],
        ] as $col => [$label, $tarif]) {
            $sheet->setCellValue("{$col}3", $label);
            $sheet->setCellValue("{$col}4", $tarif);
            $sheet->getStyle("{$col}4")->getNumberFormat()->setFormatCode('0%');
        }

        // Group Headers Row 2
        $sheet->setCellValue('L2', 'Pengurangan Karena Keterlambatan');
        $sheet->mergeCells('L2:W2');

        $sheet->setCellValue('X2', 'Pengurangan Karena Pulang Sebelum Waktunya');
        $sheet->mergeCells('X2:AI2');

        $sheet->setCellValue('AJ2', 'Jenis Ketidakhadiran');
        $sheet->mergeCells('AJ2:AW2');

        // Subheader pairs Row 3 & Row 4
        $subPairs = [
            ['L', 'M', 'TL.1 (0-60)', 0.0025],
            ['N', 'O', 'TL.2 (61-75)', 0.005],
            ['P', 'Q', 'TL.3 (76-90)', 0.01],
            ['R', 'S', 'TL.4 (91-105)', 0.015],
            ['T', 'U', 'TL.5 (106-120)', 0.02],
            ['V', 'W', 'TL.6 (>120)', 0.025],
            ['X', 'Y', 'PSW.1 (0-60)', 0.0025],
            ['Z', 'AA', 'PSW.2 (61-75)', 0.005],
            ['AB', 'AC', 'PSW.3 (76-90)', 0.01],
            ['AD', 'AE', 'PSW.4 (91-105)', 0.015],
            ['AF', 'AG', 'PSW.5 (106-120)', 0.02],
            ['AH', 'AI', 'PSW.6 (>120)', 0.025],
            ['AJ', 'AK', 'Cuti Sakit', 0.01],
            ['AL', 'AM', 'Cuti Bersalin 1 & 2', 0.01],
            ['AN', 'AO', 'Cuti Bersalin Anak ke 3', 0.02],
            ['AP', 'AQ', 'Cuti Bersalin Anak ke 4 dst', 0.03],
            ['AR', 'AS', 'CAP', 0.03],
            ['AT', 'AU', 'Alfa', 0.05],
        ];

        foreach ($subPairs as [$c1, $c2, $label, $rate]) {
            $sheet->setCellValue("{$c1}3", $label);
            $sheet->mergeCells("{$c1}3:{$c2}3");
            $sheet->setCellValue("{$c1}4", 'Jml Hari');
            $sheet->setCellValue("{$c2}4", $rate);
            $sheet->getStyle("{$c2}4")->getNumberFormat()->setFormatCode('0.00%');
        }

        // AV3:AV4 & AW3:AW4
        $sheet->setCellValue('AV3', 'Jumlah Ketidak-hadiran');
        $sheet->mergeCells('AV3:AV4');
        $sheet->setCellValue('AW3', 'Jumlah Pengurangan Ketidakhadiran');
        $sheet->mergeCells('AW3:AW4');

        // Styling Header B2:BC4 (Green #FF92D050)
        $sheet->getStyle('B2:BC4')->applyFromArray([
            'font' => ['bold' => true, 'size' => 9],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => 'FF92D050']],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_CENTER,
                'vertical' => Alignment::VERTICAL_CENTER,
                'wrapText' => true,
            ],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN]],
        ]);

        // Row 5: Nomor Kolom
        $colNum = 1;
        for ($c = 2; $c <= 55; $c++) { // B (2) to BC (55)
            $colStr = Coordinate::stringFromColumnIndex($c);
            $sheet->setCellValue("{$colStr}5", $colNum++);
            $fillColor = ($c >= 12 && $c <= 47 && $c % 2 === 0) ? 'FF00B0F0' : 'FF8EB4E3';
            $sheet->getStyle("{$colStr}5")->applyFromArray([
                'font' => ['bold' => true, 'size' => 9],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => $fillColor]],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN]],
            ]);
        }

        // Populate Data Rows starting at Row 7
        $row = 7;
        $no = 1;
        $tukinGrades = array_column(self::TUKIN_TABLE, 0);

        foreach ($this->data as $h) {
            $p = $h->pegawai;
            $pr = $h->presensiBulanan;
            $rinc = $h->rincian_potongan ?? [];

            $kodeGrade = $rinc['grade_kode'] ?? ($h->usulanJabatan?->jabatan?->grade?->kode_grade ?? '10');
            $gradeNum = (int) preg_replace('/[^0-9]/', '', (string) $kodeGrade) ?: 10;

            $tl = $rinc['tl'] ?? [
                (float) ($pr?->s1 ?? 0),
                (float) ($pr?->s2 ?? 0),
                (float) ($pr?->s3 ?? 0),
                (float) ($pr?->s4 ?? 0),
                (float) ($pr?->s5 ?? 0),
                (float) ($pr?->s6 ?? 0),
            ];
            $psw = $rinc['psw'] ?? [
                (float) ($pr?->pw1 ?? 0),
                (float) ($pr?->pw2 ?? 0),
                (float) ($pr?->pw3 ?? 0),
                (float) ($pr?->pw4 ?? 0),
                (float) ($pr?->pw5 ?? 0),
                (float) ($pr?->pw6 ?? 0),
            ];
            $sakit = (float) ($pr?->cuti_sakit ?? 0);
            $b12 = (float) ($pr?->cuti_bersalin_1_2 ?? 0);
            $b3 = (float) ($pr?->cuti_bersalin_3 ?? 0);
            $b4 = (float) ($pr?->cuti_bersalin_4_plus ?? 0);
            $penting = (float) ($pr?->cuti_alasan_penting ?? 0);
            $alfa = (float) ($pr?->alfa ?? 0);

            $sheet->setCellValue("B{$row}", $no++);
            $sheet->setCellValue("C{$row}", $p?->nama ?? '-');
            $sheet->setCellValueExplicit("D{$row}", (string) $h->NIP, DataType::TYPE_STRING);
            $sheet->setCellValue("E{$row}", $p?->pangkat_golongan ?? '-');
            $sheet->setCellValue("F{$row}", $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai');
            $sheet->setCellValue("G{$row}", $gradeNum);
            $sheet->setCellValue("H{$row}", $this->unitNama);

            // I: Remunerasi Per Grade Jabatan
            if (in_array($gradeNum, $tukinGrades, true)) {
                $sheet->setCellValue("I{$row}", "=VLOOKUP(G{$row},'Tukin Per Bulan'!\$C\$6:\$D\$15,2,0)");
            } else {
                $sheet->setCellValue("I{$row}", (float) $h->nilai_jabatan);
            }

            // J & K
            $sheet->setCellValue("J{$row}", "=I{$row}*\$J\$4");
            $sheet->setCellValue("K{$row}", "=J{$row}");

            // L..AU: Hari & %
            $dayValues = [
                ['L', 'M', $tl[0] ?? 0],
                ['N', 'O', $tl[1] ?? 0],
                ['P', 'Q', $tl[2] ?? 0],
                ['R', 'S', $tl[3] ?? 0],
                ['T', 'U', $tl[4] ?? 0],
                ['V', 'W', $tl[5] ?? 0],
                ['X', 'Y', $psw[0] ?? 0],
                ['Z', 'AA', $psw[1] ?? 0],
                ['AB', 'AC', $psw[2] ?? 0],
                ['AD', 'AE', $psw[3] ?? 0],
                ['AF', 'AG', $psw[4] ?? 0],
                ['AH', 'AI', $psw[5] ?? 0],
                ['AJ', 'AK', $sakit],
                ['AL', 'AM', $b12],
                ['AN', 'AO', $b3],
                ['AP', 'AQ', $b4],
                ['AR', 'AS', $penting],
                ['AT', 'AU', $alfa],
            ];

            foreach ($dayValues as [$cDay, $cPct, $days]) {
                $sheet->setCellValue("{$cDay}{$row}", (float) $days);
                $sheet->setCellValue("{$cPct}{$row}", "=IF({$cDay}{$row}>0,{$cDay}{$row}*\${$cPct}\$4,0)");
                $sheet->getStyle("{$cPct}{$row}")->getNumberFormat()->setFormatCode('0.00%');

                // Yellow input days, beige % columns
                $sheet->getStyle("{$cDay}{$row}")->getFill()
                    ->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFFFFF00');
                $sheet->getStyle("{$cPct}{$row}")->getFill()
                    ->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFDDD9C3');
            }

            // AV: Jumlah Ketidakhadiran (%)
            $sheet->setCellValue(
                "AV{$row}",
                "=M{$row}+O{$row}+Q{$row}+S{$row}+U{$row}+W{$row}+Y{$row}+AA{$row}+AC{$row}+AE{$row}+AG{$row}+AI{$row}+AK{$row}+AM{$row}+AO{$row}+AQ{$row}+AS{$row}+AU{$row}"
            );
            $sheet->getStyle("AV{$row}")->getNumberFormat()->setFormatCode('0.00%');

            // AW: Jumlah Pengurangan Ketidakhadiran
            $sheet->setCellValue("AW{$row}", "=K{$row}*AV{$row}");

            // AX..BA: status pegawai (satu pegawai hanya masuk satu kolom status)
            $isPtt = (bool) ($rinc['is_ptt'] ?? false);
            $statusKolom = [
                'AX' => ! $isPtt && (bool) ($rinc['is_cpns'] ?? false),
                'AY' => ! $isPtt && (bool) ($rinc['is_cpt'] ?? false),
                'AZ' => ! $isPtt && (bool) ($rinc['is_tubel'] ?? false),
                'BA' => $isPtt,
            ];
            foreach ($statusKolom as $col => $kena) {
                $sheet->setCellValue("{$col}{$row}", $kena ? "=K{$row}*\${$col}\$4" : 0);
            }

            // BB: Total Pengurangan (P1 tidak dibayar → seluruh P1 menjadi pengurangan)
            $extraPotongan = (float) ($rinc['skp_pengurangan_rp'] ?? 0) + (float) ($rinc['potong_disiplin_rp'] ?? 0);
            $jumlah = "AW{$row}+AX{$row}+AY{$row}+AZ{$row}+BA{$row}".($extraPotongan > 0 ? "+{$extraPotongan}" : '');
            $sheet->setCellValue("BB{$row}", $h->alasan_nol !== null ? "=K{$row}" : "=MIN(K{$row},{$jumlah})");

            // BC: Jumlah Bruto (hasil akhir SIREMUN-P1)
            $sheet->setCellValue("BC{$row}", "=K{$row}-BB{$row}");

            // Row fills matching FORM.xlsx
            $sheet->getStyle("K{$row}")->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFBFBFBF');
            $sheet->getStyle("AX{$row}:BA{$row}")->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFB3A2C7');
            $sheet->getStyle("BB{$row}")->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFFCD5B5');
            $sheet->getStyle("BC{$row}")->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFB3A2C7');

            // Number formats for currency columns
            foreach (['I', 'J', 'K', 'AW', 'AX', 'AY', 'AZ', 'BA', 'BB', 'BC'] as $currCol) {
                $sheet->getStyle("{$currCol}{$row}")->getNumberFormat()->setFormatCode('#,##0');
            }

            // Borders & Alignment
            $sheet->getStyle("B{$row}:BC{$row}")->applyFromArray([
                'font' => ['size' => 9],
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN]],
                'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
            ]);
            $sheet->getStyle("B{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("E{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("G{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

            $row++;
        }

        $lastDataRow = $row - 1;
        if ($lastDataRow >= 7) {
            // Total Row
            $sheet->setCellValue("B{$row}", 'TOTAL');
            $sheet->mergeCells("B{$row}:H{$row}");
            foreach (['I', 'J', 'K', 'AW', 'AX', 'AY', 'AZ', 'BA', 'BB', 'BC'] as $sumCol) {
                $sheet->setCellValue("{$sumCol}{$row}", "=SUM({$sumCol}7:{$sumCol}{$lastDataRow})");
                $sheet->getStyle("{$sumCol}{$row}")->getNumberFormat()->setFormatCode('#,##0');
            }
            $sheet->getStyle("B{$row}:BC{$row}")->applyFromArray([
                'font' => ['bold' => true, 'size' => 9],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => 'FFD9E1F2']],
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN]],
            ]);
            $sheet->getStyle("B{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $row += 2;
        } else {
            $row += 1;
        }

        // Catatan Footer (tanpa referensi pajak karena pajak dihitung di SAKU)
        $sheet->setCellValue("B{$row}", 'Catatan:');
        $sheet->getStyle("B{$row}")->getFont()->setBold(true)->setSize(9);
        $sheet->setCellValue('C'.($row + 1), '1. Kolom berwarna kuning diisi jumlah hari keterlambatan / pulang cepat / ketidakhadiran.');
        $sheet->setCellValue('C'.($row + 2), '2. Nilai Bruto P1 = Remunerasi P1 dikurangi potongan kehadiran & hukuman disiplin.');
        $sheet->setCellValue('C'.($row + 3), '3. Perhitungan pajak PPh21 dan pencairan Netto dilakukan di sistem SAKU.');
        $sheet->setCellValue('C'.($row + 4), '4. Status pegawai (Peraturan Rektor): PNS & Pegawai Tetap (PT) 100%, CPNS & CPT-PTNBH dibayar 80%, Tugas Belajar meninggalkan tugas 60%, PTT bukan penerima P1.');

        // AutoFilter & Freeze Pane
        $filterEnd = max(11, $lastDataRow);
        $sheet->setAutoFilter("B2:BC{$filterEnd}");
        $sheet->freezePane('E7');

        // Row Heights
        $sheet->getRowDimension(1)->setRowHeight(22);
        $sheet->getRowDimension(2)->setRowHeight(22);
        $sheet->getRowDimension(3)->setRowHeight(26);
        $sheet->getRowDimension(4)->setRowHeight(20);
        $sheet->getRowDimension(5)->setRowHeight(18);

        // Column Widths
        $widths = [
            'A' => 3, 'B' => 6, 'C' => 28, 'D' => 20, 'E' => 13,
            'F' => 28, 'G' => 10, 'H' => 24, 'I' => 16, 'J' => 15, 'K' => 15,
            'AV' => 14, 'AW' => 16, 'AX' => 14, 'AY' => 14,
            'AZ' => 14, 'BA' => 16, 'BB' => 16, 'BC' => 16,
        ];
        foreach ($widths as $col => $w) {
            $sheet->getColumnDimension($col)->setWidth($w);
        }
        for ($c = 12; $c <= 47; $c++) {
            $colStr = Coordinate::stringFromColumnIndex($c);
            $sheet->getColumnDimension($colStr)->setWidth($c % 2 === 0 ? 8 : 9);
        }
    }
}
