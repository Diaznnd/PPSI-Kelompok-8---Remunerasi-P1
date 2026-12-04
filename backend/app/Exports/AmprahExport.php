<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\FromCollection;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class AmprahExport implements FromCollection, WithHeadings, WithMapping, WithStyles, WithTitle
{
    protected $daftarPegawai;
    protected $amprahData;

    public function __construct($daftarPegawai, $amprahData)
    {
        $this->daftarPegawai = $daftarPegawai;
        $this->amprahData = $amprahData;
    }

    public function collection(): \Illuminate\Support\Enumerable
    {
        // Convert to collection if it's an array, or keep as collection if already one
        return $this->daftarPegawai instanceof \Illuminate\Support\Collection 
            ? $this->daftarPegawai 
            : collect($this->daftarPegawai);
    }

    public function headings(): array
    {
        return [
            'No',
            'Nama',
            'NIP',
            'Golongan',
            'NPWP',
            'Jabatan',
            'Unit Kerja',
            'Grade',
            'Nilai Grade',
            'Remunerasi P1',
            'Pengurangan Kehadiran',
            'Jumlah Bruto',
            'Pajak PPh 21',
            'Pajak TER',
            'Tab Pajak',
            'Jumlah Netto',
            'No Rekening',
            'Tanda Tangan',
        ];
    }

    public function map($row): array
    {
        static $index = 0;
        $index++;

        return [
            $index,
            $row['nama'] ?? '',
            $row['nip'] ?? '',
            $row['pangkat_golongan'] ?? '-',
            $row['npwp'] ?? '-',
            $row['nama_jabatan'] ?? $row['jabatan'] ?? '-',
            $row['unit'] ?? '-',
            'G' . ($row['grade'] ?? '10'),
            $row['nilai_grade'] ?? 0,
            $row['p1_gross'] ?? 0,
            $row['total_potongan'] ?? 0,
            $row['bruto'] ?? $row['p1_setelah_potongan'] ?? 0,
            $row['pajak'] ?? 0,
            $row['pajak_ter'] ?? $row['pajak'] ?? 0,
            $row['tab_pajak'] ?? 0,
            $row['netto'] ?? $row['p1_netto'] ?? 0,
            $row['rekening'] ?? '-',
            $index . '. ...........',
        ];
    }

    public function styles(Worksheet $sheet): ?array
    {
        // Header styling
        $sheet->getStyle('A1:R1')->applyFromArray([
            'font' => [
                'bold' => true,
                'color' => ['rgb' => 'FFFFFF'],
            ],
            'fill' => [
                'fillType' => \PhpOffice\PhpSpreadsheet\Style\Fill::FILL_SOLID,
                'startColor' => ['rgb' => '065f46'],
            ],
            'alignment' => [
                'horizontal' => \PhpOffice\PhpSpreadsheet\Style\Alignment::HORIZONTAL_CENTER,
                'vertical' => \PhpOffice\PhpSpreadsheet\Style\Alignment::VERTICAL_CENTER,
            ],
        ]);

        // Auto-width untuk semua kolom
        foreach (range('A', 'R') as $col) {
            $sheet->getColumnDimension($col)->setAutoSize(true);
        }

        // Get row count
        $collection = $this->daftarPegawai instanceof \Illuminate\Support\Collection 
            ? $this->daftarPegawai 
            : collect($this->daftarPegawai);
        $lastRow = $collection->count() + 1;

        // Format currency untuk kolom nilai
        if ($lastRow > 1) {
            $sheet->getStyle("J2:P{$lastRow}")->getNumberFormat()
                ->setFormatCode('#,##0');

            // Border untuk seluruh tabel
            $sheet->getStyle("A1:R{$lastRow}")->applyFromArray([
                'borders' => [
                    'allBorders' => [
                        'borderStyle' => \PhpOffice\PhpSpreadsheet\Style\Border::BORDER_THIN,
                        'color' => ['rgb' => 'CCCCCC'],
                    ],
                ],
            ]);
        }

        return []; // Must return array or null
    }

    public function title(): string
    {
        $nomor = preg_replace('/[^A-Za-z0-9\-]/', '', $this->amprahData['nomor'] ?? 'Amprah');
        return substr($nomor, 0, 31); // Excel sheet title max 31 chars
    }
}
