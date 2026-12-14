<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\UnitKerja;
use App\Services\PengaturanDokumenService;
use App\Services\StatusKepegawaianService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\Drawing;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LaporanController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    public function rekapitulasiUniversitas(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode' => 'nullable|string',
            'format' => 'nullable|string|in:json,excel,pdf',
        ]);

        $periode = $this->normalizePeriode($validated['periode'] ?? $request->query('periode'));

        $pengajuanList = PengajuanP1::with(['unitKerja'])
            ->where('periode', $periode)
            ->get();

        $rekapPerUnit = $pengajuanList->map(function ($pengajuan) {
            $hasilList = HasilPerhitungan::where('pengajuan_id', $pengajuan->id)->get();

            return [
                'id' => (string) $pengajuan->id,
                'pengajuan_id' => $pengajuan->id,
                'nomor_pengajuan' => $pengajuan->nomor_pengajuan ?? ('P1-'.$pengajuan->id),
                'unit_id' => $pengajuan->unit_id,
                'unit' => $pengajuan->unitKerja?->nama ?? 'Unit',
                'jenis_unit' => $pengajuan->unitKerja?->jenis ?? '-',
                'periode' => $this->formatPeriodeLabel((string) $pengajuan->periode),
                'jumlah_pegawai' => $hasilList->count(),
                'total_remunerasi' => (float) ($pengajuan->total_remunerasi ?? $hasilList->sum('p1_gross')),
                'total_pengurangan' => (float) ($pengajuan->total_pengurangan ?? $hasilList->sum('pengurangan_rp')),
                'total_bruto' => (float) $pengajuan->total_bruto,
                'status' => $pengajuan->status,
                'diajukan_pada' => $pengajuan->diajukan_at?->translatedFormat('d F Y') ?? '-',
                'tanggal_pengajuan' => $pengajuan->diajukan_at?->format('Y-m-d H:i:s'),
            ];
        });

        $totalUniversitas = [
            'total_unit' => $pengajuanList->count(),
            'total_pegawai' => HasilPerhitungan::whereIn('pengajuan_id', $pengajuanList->pluck('id'))->count(),
            'total_remunerasi' => $rekapPerUnit->sum('total_remunerasi'),
            'total_pengurangan' => $rekapPerUnit->sum('total_pengurangan'),
            'total_bruto' => $rekapPerUnit->sum('total_bruto'),
        ];

        $hasilPeriode = HasilPerhitungan::with('pegawai')
            ->whereIn('pengajuan_id', $pengajuanList->pluck('id'))
            ->get();

        $kelompokMap = [
            'Pejabat Pengelola & PNS (100%)' => fn ($h) => (int) round((float) ($h->persen_status ?? 100)) === 100 && ! ($h->pegawai && StatusKepegawaianService::calon($h->pegawai)),
            'CPNS & CPT-PTNBH (80%)' => fn ($h) => (int) round((float) ($h->persen_status ?? 100)) === 80 || ($h->pegawai && StatusKepegawaianService::calon($h->pegawai)),
            'Tugas Belajar' => fn ($h) => (int) round((float) ($h->persen_status ?? 100)) <= 75 || ($h->pegawai?->status_tugas_belajar === 'tugas_belajar'),
        ];

        $rekapPerKelompok = collect($kelompokMap)->map(function ($filterFn, $label) use ($hasilPeriode) {
            $rows = $hasilPeriode->filter($filterFn);

            return [
                'kelompok' => $label,
                'jumlah_pegawai' => $rows->count(),
                'total_remunerasi' => (float) $rows->sum('p1_gross'),
                'total_pengurangan' => (float) $rows->sum('pengurangan_rp'),
                'total_bruto' => (float) $rows->sum('p1_setelah_potongan'),
            ];
        })->values();

        $tahun = substr($periode, 0, 4) ?: date('Y');
        $namaBulan = [
            '01' => 'Jan', '02' => 'Feb', '03' => 'Mar', '04' => 'Apr',
            '05' => 'Mei', '06' => 'Jun', '07' => 'Jul', '08' => 'Agu',
            '09' => 'Sep', '10' => 'Okt', '11' => 'Nov', '12' => 'Des',
        ];
        $hasilTahunan = HasilPerhitungan::where('periode', 'like', "{$tahun}-%")
            ->select('periode', DB::raw('SUM(p1_gross) as gross'), DB::raw('SUM(p1_setelah_potongan) as bruto'), DB::raw('COUNT(*) as pegawai'))
            ->groupBy('periode')
            ->get()
            ->keyBy('periode');

        $trenBulanan = collect($namaBulan)->map(function ($label, $mm) use ($tahun, $hasilTahunan) {
            $kode = "{$tahun}-{$mm}";
            $row = $hasilTahunan->get($kode);

            return [
                'kode' => $kode,
                'bulan' => "{$label} {$tahun}",
                'pegawai' => (int) ($row->pegawai ?? 0),
                'gross' => (float) ($row->gross ?? 0),
                'bruto' => (float) ($row->bruto ?? 0),
            ];
        })->values();

        return response()->json([
            'periode' => $periode,
            'tahun' => $tahun,
            'nomor_rekap' => PengaturanDokumenService::formatNomorRekap($periode, 1),
            'dokumen_config' => [
                'kota_tanda_tangan' => PengaturanDokumenService::kotaTandaTangan(),
                'kepala_upt' => PengaturanDokumenService::kepalaUpt($request->user()),
                'penanggung_jawab' => PengaturanDokumenService::penanggungJawab(),
            ],
            'total_universitas' => $totalUniversitas,
            'per_unit' => $rekapPerUnit->values(),
            'per_kelompok' => $rekapPerKelompok,
            'tren_bulanan' => $trenBulanan,
            'dibuat_pada' => now()->translatedFormat('d F Y, H:i'),
            'oleh' => $request->user()->pegawai?->nama ?? $request->user()->NIP,
        ]);
    }

    public function eksporRekapitulasiExcel(Request $request): StreamedResponse
    {
        $this->authorizeUpt($request);

        $periode = $this->normalizePeriode($request->query('periode'));
        $pengajuanList = PengajuanP1::with(['unitKerja'])->where('periode', $periode)->get();

        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Rekapitulasi P1');

        $widths = ['A' => 6, 'B' => 34, 'C' => 18, 'D' => 12, 'E' => 20, 'F' => 18, 'G' => 20, 'H' => 18];
        foreach ($widths as $col => $w) {
            $sheet->getColumnDimension($col)->setWidth($w);
        }

        $logoPath = public_path('images/logo_unand.png');
        if (! file_exists($logoPath)) {
            $logoPath = public_path('logo_unand.png');
        }
        if (file_exists($logoPath)) {
            $drawing = new Drawing;
            $drawing->setPath($logoPath);
            $drawing->setHeight(68);
            $drawing->setCoordinates('A1');
            $drawing->setWorksheet($sheet);
        }

        $kop = [
            1 => ['KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI', 10, false],
            2 => ['UNIVERSITAS ANDALAS', 13, true],
            3 => ['SISTEM REMUNERASI P1 (SIREMUN-P1) — UPT REMUNERASI', 10, true],
            4 => ['Gedung Rektorat, Limau Manis Padang Kode Pos 25163 • Website: www.unand.ac.id', 8.5, false],
        ];
        foreach ($kop as $r => [$txt, $sz, $bold]) {
            $sheet->mergeCells("B{$r}:H{$r}");
            $sheet->setCellValue("B{$r}", $txt);
            $sheet->getStyle("B{$r}")->getFont()->setName('Calibri')->setSize($sz)->setBold($bold);
            $sheet->getStyle("B{$r}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        }
        $sheet->getStyle('A4:H4')->getBorders()->getBottom()->setBorderStyle(Border::BORDER_MEDIUM)->getColor()->setRGB('065F46');

        $nomorRekap = PengaturanDokumenService::formatNomorRekap($periode, 1);
        $periodeLabel = $this->formatPeriodeLabel($periode);
        $sheet->mergeCells('A6:H6');
        $sheet->setCellValue('A6', 'REKAPITULASI REMUNERASI P1 PER UNIT KERJA');
        $sheet->getStyle('A6')->getFont()->setBold(true)->setSize(12)->getColor()->setRGB('065F46');
        $sheet->getStyle('A6')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

        $sheet->mergeCells('A7:H7');
        $sheet->setCellValue('A7', "Nomor: {$nomorRekap}  •  Periode: {$periodeLabel}");
        $sheet->getStyle('A7')->getFont()->setSize(9.5);
        $sheet->getStyle('A7')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

        $headers = ['A' => 'No', 'B' => 'Unit Kerja', 'C' => 'Jenis Unit', 'D' => 'Pegawai', 'E' => 'P1 Gross (Rp)', 'F' => 'Potongan (Rp)', 'G' => 'Total P1 Bruto (Rp)', 'H' => 'Status'];
        $headerRow = 9;
        foreach ($headers as $col => $title) {
            $sheet->setCellValue("{$col}{$headerRow}", $title);
        }
        $sheet->getStyle("A{$headerRow}:H{$headerRow}")->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 10],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '065F46']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN]],
        ]);
        $sheet->getRowDimension($headerRow)->setRowHeight(24);

        $row = 10;
        $totPeg = 0;
        $totGross = 0.0;
        $totPot = 0.0;
        $totBruto = 0.0;

        foreach ($pengajuanList as $idx => $p) {
            $hasil = HasilPerhitungan::where('pengajuan_id', $p->id)->get();
            $peg = $hasil->count();
            $gross = (float) ($p->total_remunerasi ?? $hasil->sum('p1_gross'));
            $pot = (float) ($p->total_pengurangan ?? $hasil->sum('pengurangan_rp'));
            $bruto = (float) $p->total_bruto;

            $totPeg += $peg;
            $totGross += $gross;
            $totPot += $pot;
            $totBruto += $bruto;

            $sheet->setCellValue("A{$row}", $idx + 1);
            $sheet->setCellValue("B{$row}", $p->unitKerja?->nama ?? 'Unit');
            $sheet->setCellValue("C{$row}", $p->unitKerja?->jenis ?? '-');
            $sheet->setCellValue("D{$row}", $peg);
            $sheet->setCellValue("E{$row}", $gross);
            $sheet->setCellValue("F{$row}", $pot);
            $sheet->setCellValue("G{$row}", $bruto);
            $sheet->setCellValue("H{$row}", strtoupper(str_replace('_', ' ', (string) $p->status)));
            $sheet->getStyle("E{$row}:G{$row}")->getNumberFormat()->setFormatCode('#,##0');
            $sheet->getStyle("A{$row}:H{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("D{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
            $sheet->getStyle("H{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $row++;
        }

        $sheet->mergeCells("A{$row}:C{$row}");
        $sheet->setCellValue("A{$row}", 'TOTAL UNIVERSITAS');
        $sheet->setCellValue("D{$row}", $totPeg);
        $sheet->setCellValue("E{$row}", $totGross);
        $sheet->setCellValue("F{$row}", $totPot);
        $sheet->setCellValue("G{$row}", $totBruto);
        $sheet->setCellValue("H{$row}", '');
        $sheet->getStyle("E{$row}:G{$row}")->getNumberFormat()->setFormatCode('#,##0');
        $sheet->getStyle("A{$row}:H{$row}")->applyFromArray([
            'font' => ['bold' => true],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'E2E8F0']],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN]],
        ]);

        $ttdRow = $row + 3;
        $pj = PengaturanDokumenService::penanggungJawab();
        $kepala = PengaturanDokumenService::kepalaUpt($request->user());
        $kota = PengaturanDokumenService::kotaTandaTangan();
        $tgl = Carbon::now()->locale('id')->translatedFormat('d F Y');

        $sheet->mergeCells("A{$ttdRow}:C{$ttdRow}");
        $sheet->setCellValue("A{$ttdRow}", 'Menyetujui,');
        $sheet->mergeCells('A'.($ttdRow + 1).':C'.($ttdRow + 1));
        $sheet->setCellValue('A'.($ttdRow + 1), $pj['jabatan']);
        $sheet->mergeCells('A'.($ttdRow + 2).':C'.($ttdRow + 2));
        $sheet->setCellValue('A'.($ttdRow + 2), '[Disetujui Secara Elektronik — SIREMUN-P1]');
        $sheet->getStyle('A'.($ttdRow + 2))->getFont()->setItalic(true)->setSize(9)->getColor()->setRGB('065F46');
        $sheet->mergeCells('A'.($ttdRow + 4).':C'.($ttdRow + 4));
        $sheet->setCellValue('A'.($ttdRow + 4), $pj['nama']);
        $sheet->getStyle('A'.($ttdRow + 4))->getFont()->setBold(true)->setUnderline(true);
        $sheet->mergeCells('A'.($ttdRow + 5).':C'.($ttdRow + 5));
        $sheet->setCellValue('A'.($ttdRow + 5), 'NIP. '.$pj['nip']);

        $sheet->mergeCells("F{$ttdRow}:H{$ttdRow}");
        $sheet->setCellValue("F{$ttdRow}", "{$kota}, {$tgl}");
        $sheet->mergeCells('F'.($ttdRow + 1).':H'.($ttdRow + 1));
        $sheet->setCellValue('F'.($ttdRow + 1), $kepala['jabatan']);
        $sheet->mergeCells('F'.($ttdRow + 2).':H'.($ttdRow + 2));
        $sheet->setCellValue('F'.($ttdRow + 2), '[Disahkan oleh '.$kepala['nama'].']');
        $sheet->getStyle('F'.($ttdRow + 2))->getFont()->setItalic(true)->setSize(9)->getColor()->setRGB('065F46');
        $sheet->mergeCells('F'.($ttdRow + 4).':H'.($ttdRow + 4));
        $sheet->setCellValue('F'.($ttdRow + 4), $kepala['nama']);
        $sheet->getStyle('F'.($ttdRow + 4))->getFont()->setBold(true)->setUnderline(true);
        $sheet->mergeCells('F'.($ttdRow + 5).':H'.($ttdRow + 5));
        $sheet->setCellValue('F'.($ttdRow + 5), 'NIP. '.$kepala['nip']);

        $writer = new Xlsx($spreadsheet);
        $filename = "Rekapitulasi_P1_Universitas_{$periode}.xlsx";

        return response()->streamDownload(function () use ($writer) {
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'max-age=0',
        ]);
    }

    public function distribusiGrade(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $distribusi = DB::table('pegawai')
            ->join('jabatan', 'pegawai.jabatan_id', '=', 'jabatan.id')
            ->join('grade', 'jabatan.grade_id', '=', 'grade.id')
            ->join('unit_kerja', 'pegawai.unit_id', '=', 'unit_kerja.id')
            ->select(
                'grade.kode_grade',
                'grade.nilai',
                DB::raw('COUNT(pegawai.NIP) as jumlah_pegawai'),
                DB::raw('GROUP_CONCAT(DISTINCT unit_kerja.nama) as unit_list')
            )
            ->groupBy('grade.id', 'grade.kode_grade', 'grade.nilai')
            ->orderBy('grade.kode_grade')
            ->get()
            ->map(fn ($item) => [
                'grade' => $item->kode_grade,
                'nilai' => (float) $item->nilai,
                'jumlah_pegawai' => (int) $item->jumlah_pegawai,
                'unit_terkait' => explode(',', $item->unit_list ?? ''),
            ]);

        return response()->json([
            'distribusi' => $distribusi,
            'total_pegawai' => $distribusi->sum('jumlah_pegawai'),
        ]);
    }

    public function trenRemunerasi(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode_awal' => 'required|string|regex:/^\d{4}-\d{2}$/',
            'periode_akhir' => 'required|string|regex:/^\d{4}-\d{2}$/',
        ]);

        $tren = PengajuanP1::selectRaw('
                periode,
                COUNT(DISTINCT unit_id) as jumlah_unit,
                SUM(total_remunerasi) as total_remunerasi,
                SUM(total_bruto) as total_bruto,
                AVG(total_bruto) as rata_rata_per_unit
            ')
            ->whereBetween('periode', [$validated['periode_awal'], $validated['periode_akhir']])
            ->groupBy('periode')
            ->orderBy('periode')
            ->get()
            ->map(fn ($item) => [
                'periode' => $item->periode,
                'jumlah_unit' => (int) $item->jumlah_unit,
                'total_remunerasi' => (float) $item->total_remunerasi,
                'total_bruto' => (float) $item->total_bruto,
                'rata_rata_per_unit' => (float) $item->rata_rata_per_unit,
            ]);

        return response()->json([
            'periode_awal' => $validated['periode_awal'],
            'periode_akhir' => $validated['periode_akhir'],
            'data_tren' => $tren,
        ]);
    }

    public function laporanKeterlambatan(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode' => 'required|string|regex:/^\d{4}-\d{2}$/',
            'batas_tanggal' => 'required|date',
        ]);

        $periode = $validated['periode'];
        $batasTanggal = $validated['batas_tanggal'];

        $pengajuanList = PengajuanP1::with('unitKerja')
            ->where('periode', $periode)
            ->get();

        $unitMengajukan = $pengajuanList->pluck('unit_id');
        $unitBelumMengajukan = UnitKerja::where('aktif', true)
            ->whereNotIn('id', $unitMengajukan)
            ->get();

        $tepatWaktu = $pengajuanList->filter(fn ($p) => $p->diajukan_at && $p->diajukan_at->lte($batasTanggal)
        );

        $terlambat = $pengajuanList->filter(fn ($p) => $p->diajukan_at && $p->diajukan_at->gt($batasTanggal)
        );

        return response()->json([
            'periode' => $periode,
            'batas_tanggal' => $batasTanggal,
            'statistik' => [
                'total_unit' => UnitKerja::where('aktif', true)->count(),
                'sudah_mengajukan' => $pengajuanList->count(),
                'belum_mengajukan' => $unitBelumMengajukan->count(),
                'tepat_waktu' => $tepatWaktu->count(),
                'terlambat' => $terlambat->count(),
            ],
            'unit_tepat_waktu' => $tepatWaktu->map(fn ($p) => [
                'unit' => $p->unitKerja->nama,
                'tanggal_pengajuan' => $p->diajukan_at?->format('Y-m-d H:i:s'),
            ])->values(),
            'unit_terlambat' => $terlambat->map(fn ($p) => [
                'unit' => $p->unitKerja->nama,
                'tanggal_pengajuan' => $p->diajukan_at?->format('Y-m-d H:i:s'),
                'hari_terlambat' => $p->diajukan_at?->diffInDays($batasTanggal),
            ])->values(),
            'unit_belum_mengajukan' => $unitBelumMengajukan->map(fn ($u) => [
                'unit' => $u->nama,
                'jenis' => $u->jenis,
            ])->values(),
        ]);
    }
}
