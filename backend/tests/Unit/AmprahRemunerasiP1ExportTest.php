<?php

namespace Tests\Unit;

use App\Exports\AmprahRemunerasiP1Export;
use Tests\TestCase;

class AmprahRemunerasiP1ExportTest extends TestCase
{
    /**
     * @return array<string, mixed>
     */
    private function baris(string $nip, string $nama): array
    {
        return [
            'nip' => $nip, 'nama' => $nama, 'pangkat' => 'Penata III/c', 'jabatan' => 'Lektor',
            'grade' => 12, 'unit' => 'Fakultas Teknologi Informasi',
            'remGrade' => 7_542_000, 'remP1' => 2_262_600, 'pengurangan' => 100_000, 'bruto' => 2_162_600,
        ];
    }

    public function test_mengisi_template_resmi_dan_mengosongkan_kolom_pajak(): void
    {
        $rows = array_map(fn (int $i) => $this->baris('19810120150110'.str_pad((string) $i, 2, '0', STR_PAD_LEFT), "Pegawai {$i}"), range(1, 6));

        $spreadsheet = (new AmprahRemunerasiP1Export($rows))->buildSpreadsheet();
        $sheet = $spreadsheet->getSheet(0);

        $this->assertSame('Amprah Remunerasi P1', $sheet->getTitle());
        $this->assertNotNull($spreadsheet->getSheetByName('Keterangan Kolom'));
        $this->assertSame('Nilai P1 40% (Rp.)', $sheet->getCell('J2')->getValue());
        $this->assertSame('Nilai P1 40%', $spreadsheet->getSheetByName('Keterangan Kolom')->getCell('B18')->getValue());
        $this->assertSame('DAFTAR AMPRAH REMUNERASI P1', $sheet->getCell('A1')->getValue());
        $this->assertSame('Pungutan Pajak PPh21 (Rp.)', $sheet->getCell('M2')->getValue());

        $this->assertSame(1, $sheet->getCell('A5')->getValue());
        $this->assertSame('1981012015011001', $sheet->getCell('C5')->getValue());
        $this->assertSame(6, $sheet->getCell('A10')->getValue());
        $this->assertNull($sheet->getCell('A11')->getValue());

        $this->assertEquals(2_162_600, $sheet->getCell('L10')->getValue());
        $this->assertNull($sheet->getCell('H10')->getValue());
        $this->assertNull($sheet->getCell('M10')->getValue());
        $this->assertNull($sheet->getCell('O10')->getValue());
        $this->assertEquals(2_162_600, $sheet->getCell('P10')->getCalculatedValue());
    }

    public function test_baris_contoh_template_dibuang_bila_pegawai_lebih_sedikit(): void
    {
        $sheet = (new AmprahRemunerasiP1Export([$this->baris('1981012015011001', 'Tunggal')]))->buildSpreadsheet()->getSheet(0);

        $this->assertSame('Tunggal', $sheet->getCell('B5')->getValue());
        $this->assertSame(5, $sheet->getHighestRow());
    }
}
