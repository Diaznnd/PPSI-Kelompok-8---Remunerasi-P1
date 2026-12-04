<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Exports\AmprahExport;
use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Maatwebsite\Excel\Facades\Excel;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Worksheet\Drawing;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;

class AmprahUniversitasController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Daftar dokumen amprah pembayaran P1 tingkat universitas
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periode = $this->normalizePeriode($request->query('periode'));

        $amprahList = Amprah::with('pengajuanP1.unitKerja')
            ->whereHas('pengajuanP1', fn ($q) => $q->where('periode', $periode))
            ->get();

        $formatted = $amprahList->map(fn ($a) => [
            'id' => (string) $a->id,
            'pengajuan_id' => $a->pengajuan_id,
            'unit' => $a->pengajuanP1?->unitKerja?->nama ?? 'Universitas',
            'periode' => $this->formatPeriodeLabel((string) ($a->pengajuanP1?->periode ?? $periode)),
            'nomor' => $a->nomor_amprah ?? '—',
            'kelompok' => $a->kelompok ?? 'Semua Pegawai',
            'jumlah' => $a->jumlah_pegawai,
            'total_bruto' => (float) $a->total_bruto,
            'total_pajak' => (float) $a->total_pajak,
            'netto' => (float) $a->total_netto,
            'terbit' => $a->tanggal_terbit?->translatedFormat('d F Y') ?? '—',
            'status' => $a->status,
        ]);

        return response()->json([
            'periode' => $periode,
            'data' => $formatted,
        ]);
    }

    /**
     * Menyusun dan menerbitkan dokumen amprah universitas per kelompok
     */
    public function generate(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'periode' => 'required|string',
            'kelompok' => 'required|string',
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $periode = $this->normalizePeriode($validated['periode']);
            $kelompok = $validated['kelompok'];
            $user = $request->user();

            $query = HasilPerhitungan::where('periode', $periode);
            if ($kelompok === 'Tugas Belajar') {
                $query->where('persen_status', 60);
            } elseif ($kelompok === 'CPNS dan CPT-PTNBH') {
                $query->where('persen_status', 80);
            } else {
                $query->where('persen_status', 100);
            }

            $hasilList = $query->get();
            $jumlahPegawai = $hasilList->count();
            $totalBruto = (float) $hasilList->sum('p1_setelah_potongan');
            $totalPajak = (float) $hasilList->sum('pajak_pph21');
            $totalNetto = (float) $hasilList->sum('p1_netto');

            $nomorAmprah = 'AMP' . str_replace('-', '', $periode) . str_pad(mt_rand(100, 999), 6, '0', STR_PAD_LEFT);

            $amprah = Amprah::updateOrCreate(
                [
                    'kelompok' => $kelompok,
                    'nomor_amprah' => $nomorAmprah,
                ],
                [
                    'status' => 'terbit',
                    'total_bruto' => $totalBruto,
                    'total_pajak' => $totalPajak,
                    'total_netto' => $totalNetto,
                    'jumlah_pegawai' => $jumlahPegawai,
                    'tanggal_terbit' => Carbon::now(),
                    'psk_nama' => 'Wakil Rektor II / PPK Universitas',
                    'bendahara_nama' => $user->nama ?? $user->username,
                    'bendahara_nip' => $user->NIP,
                ]
            );

            // Audit log
            AuditLog::create([
                'NIP' => $user->NIP,
                'aksi' => 'Penyusunan Amprah Universitas',
                'objek_type' => 'Amprah',
                'objek_id' => $amprah->id,
                'nilai_sesudah' => ['nomor' => $nomorAmprah, 'kelompok' => $kelompok, 'netto' => $totalNetto],
                'alasan' => 'Penerbitan dokumen amprah resmi universitas',
                'dicatat_at' => Carbon::now(),
            ]);

            return response()->json([
                'message' => 'Dokumen amprah ' . $kelompok . ' berhasil disusun dan diterbitkan.',
                'amprah' => [
                    'id' => $amprah->id,
                    'nomor' => $amprah->nomor_amprah,
                    'kelompok' => $amprah->kelompok,
                    'jumlah' => $amprah->jumlah_pegawai,
                    'netto' => (float) $amprah->total_netto,
                ],
            ]);
        });
    }

    /**
     * Susun payload detail amprah untuk API JSON maupun ekspor PDF/CSV
     */
    protected function buildAmprahData(Request $request, string $id): array
    {
        $amprah = Amprah::with('pengajuanP1.unitKerja')->find($id);
        $periodeKode = $amprah?->pengajuanP1?->periode ?? now()->format('Y-m');
        $unitNama = $amprah?->pengajuanP1?->unitKerja?->nama ?? 'Universitas Andalas';

        $hasilQuery = HasilPerhitungan::with(['pegawai.unitKerja', 'usulanJabatan.jabatan.grade'])
            ->where('periode', $periodeKode);

        if ($amprah?->pengajuan_id) {
            $hasilQuery->where('pengajuan_id', $amprah->pengajuan_id);
        }

        if ($amprah && $amprah->kelompok === 'Tugas Belajar') {
            $hasilQuery->where('persen_status', 60);
        }

        $daftarPegawai = $hasilQuery->get()->map(function ($h) use ($unitNama) {
            $kodeGrade = $h->usulanJabatan?->jabatan?->grade?->kode_grade ?? '10';
            $gradeNum = (int) preg_replace('/[^0-9]/', '', (string) $kodeGrade) ?: 10;

            return [
                'nip' => $h->NIP,
                'NIP' => $h->NIP,
                'nama' => $h->pegawai?->nama ?? $h->NIP,
                'unit' => $h->pegawai?->unitKerja?->nama ?? $unitNama,
                'pangkat' => $h->pegawai?->pangkat_golongan ?? '-',
                'pangkat_golongan' => $h->pegawai?->pangkat_golongan ?? '-',
                'npwp' => $h->pegawai?->npwp ?? '-',
                'jabatan' => $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai',
                'nama_jabatan' => $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai',
                'grade' => $gradeNum,
                'kode_grade' => $kodeGrade,
                'nilai_grade' => (float) ($h->nilai_jabatan ?? $h->usulanJabatan?->jabatan?->grade?->nilai ?? 0),
                'p1_gross' => (float) $h->p1_gross,
                'total_potongan' => (float) $h->potongan_total,
                'p1_setelah_potongan' => (float) $h->p1_setelah_potongan,
                'bruto' => (float) $h->p1_setelah_potongan,
                'pajak' => (float) $h->pajak_pph21,
                'pajak_ter' => (float) $h->pajak_pph21,
                'tab_pajak' => 0,
                'p1_netto' => (float) $h->p1_netto,
                'netto' => (float) $h->p1_netto,
                'rekening' => $h->pegawai?->no_rekening ?? '-',
            ];
        });

        $periodeLabel = $this->formatPeriodeLabel($periodeKode);
        $nomorAmprah = $amprah?->nomor_amprah ?? ('AMP-' . $id);
        $totalBruto = (float) ($amprah?->total_bruto ?? $daftarPegawai->sum('bruto'));
        $totalPajak = (float) ($amprah?->total_pajak ?? $daftarPegawai->sum('pajak'));
        $totalNetto = (float) ($amprah?->total_netto ?? $daftarPegawai->sum('netto'));

        $payloadData = [
            'id' => (string) ($amprah?->id ?? $id),
            'pengajuan_id' => $amprah?->pengajuan_id ?? $id,
            'nomor' => $nomorAmprah,
            'nomor_amprah' => $nomorAmprah,
            'kelompok' => $amprah?->kelompok ?? 'Semua Pegawai',
            'periode' => $periodeLabel,
            'unit_id' => $amprah?->pengajuanP1?->unit_id ?? 0,
            'unit_nama' => $unitNama,
            'status' => $amprah?->status ?? 'terbit',
            'tanggal_terbit' => $amprah?->tanggal_terbit?->translatedFormat('d F Y') ?? '-',
            'created_at' => $amprah?->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'total_bruto' => $totalBruto,
            'total_pajak' => $totalPajak,
            'total_netto' => $totalNetto,
            'jumlah_pegawai' => $daftarPegawai->count(),
            'pegawai' => $daftarPegawai->values()->all(),
            'penanggung_jawab' => [
                'nama' => $amprah?->bendahara_nama ?? 'Bendahara Unit',
                'nip' => $amprah?->bendahara_nip ?? '-',
                'jabatan' => 'Bendahara Pengeluaran Pembantu',
            ],
            'kepala_upt' => [
                'nama' => $amprah?->psk_nama ?? ($request->user()?->nama ?? 'Ketua UPT Remunerasi'),
                'nip' => $amprah?->psk_nip ?? ($request->user()?->NIP ?? '-'),
                'jabatan' => 'Ketua UPT Remunerasi Universitas Andalas',
            ],
        ];

        return [$payloadData, $daftarPegawai];
    }

    /**
     * Detail satu dokumen amprah universitas
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        [$payloadData, $daftarPegawai] = $this->buildAmprahData($request, $id);

        return response()->json([
            'status' => 'success',
            'data' => $payloadData,
            'amprah' => $payloadData,
            'daftar_pegawai' => $daftarPegawai,
        ]);
    }

    /**
     * Unduh berkas Amprah dalam format PDF
     */
    public function downloadPdf(Request $request, string $id)
    {
        $this->authorizeUpt($request);

        [$payloadData, $daftarPegawai] = $this->buildAmprahData($request, $id);

        $totals = [
            'gross' => (float) $daftarPegawai->sum('p1_gross'),
            'potongan' => (float) $daftarPegawai->sum('total_potongan'),
            'bruto' => (float) $daftarPegawai->sum('bruto'),
            'pajak' => (float) $daftarPegawai->sum('pajak'),
            'netto' => (float) $daftarPegawai->sum('netto'),
        ];

        $logoPath = public_path('LOGO UNAND.png');
        if (!file_exists($logoPath)) {
            $logoPath = public_path('logo_unand.png');
        }
        $logoBase64 = file_exists($logoPath)
            ? 'data:image/png;base64,' . base64_encode((string) file_get_contents($logoPath))
            : null;

        $actor = $request->user();
        $pdf = Pdf::loadView('pdf.amprah', [
            'amprah' => $payloadData,
            'totals' => $totals,
            'logoBase64' => $logoBase64,
            'tanggalCetak' => Carbon::now()->locale('id')->translatedFormat('d F Y, H:i') . ' WIB',
            'namaPencetak' => $actor?->nama ?? $actor?->username ?? 'Admin UPT Remunerasi',
            'nipPencetak' => $actor?->NIP ?? '-',
        ])->setPaper('a4', 'landscape');

        $nomor = preg_replace('/[^A-Za-z0-9\-_]/', '_', (string) $payloadData['nomor']);
        return $pdf->download("Amprah-{$nomor}.pdf");
    }

    /**
     * Unduh berkas Amprah dalam format Excel (.xlsx) dengan kop surat resmi
     */
    public function downloadExcel(Request $request, string $id)
    {
        $this->authorizeUpt($request);

        [$payloadData, $daftarPegawai] = $this->buildAmprahData($request, $id);
        $nomor = preg_replace('/[^A-Za-z0-9\-_]/', '_', (string) $payloadData['nomor']);

        $user = $request->user();
        $namaPencetak = $user?->nama ?? $user?->username ?? 'Admin UPT Remunerasi';
        $nipPencetak = $user?->NIP ?? '-';
        $tanggalCetak = Carbon::now()->locale('id')->translatedFormat('d F Y, H:i') . ' WIB';
        $tanggalTerbit = $payloadData['tanggal_terbit'] ?? Carbon::now()->locale('id')->translatedFormat('d F Y');

        $spreadsheet = new Spreadsheet();
        $spreadsheet->getProperties()
            ->setCreator('SIREMUN-P1 Universitas Andalas')
            ->setTitle('Amprah ' . $payloadData['nomor'] . ' - ' . $payloadData['periode']);

        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle(substr($nomor, 0, 31));
        $sheet->setShowGridlines(true);

        // Set column widths
        $colWidths = [
            'A' => 5,   // No
            'B' => 25,  // Nama
            'C' => 16,  // NIP
            'D' => 16,  // Golongan
            'E' => 18,  // NPWP
            'F' => 28,  // Jabatan
            'G' => 25,  // Unit Kerja
            'H' => 8,   // Grade
            'I' => 14,  // Nilai Grade
            'J' => 15,  // Remunerasi P1
            'K' => 15,  // Pengurangan
            'L' => 15,  // Jumlah Bruto
            'M' => 13,  // Pajak PPh 21
            'N' => 13,  // Pajak TER
            'O' => 10,  // Tab Pajak
            'P' => 15,  // Jumlah Netto
            'Q' => 16,  // No Rekening
            'R' => 16,  // TTD
        ];
        foreach ($colWidths as $col => $width) {
            $sheet->getColumnDimension($col)->setWidth($width);
        }

        // Add logo
        $logoPath = public_path('images/logo_unand.png');
        if (!file_exists($logoPath)) {
            $logoPath = public_path('logo_unand.png');
        }
        if (!file_exists($logoPath)) {
            $logoPath = public_path('LOGO UNAND.png');
        }
        if (file_exists($logoPath)) {
            $drawing = new Drawing();
            $drawing->setName('Logo Universitas Andalas');
            $drawing->setPath($logoPath);
            $drawing->setHeight(74);
            $drawing->setCoordinates('A1');
            $drawing->setOffsetX(6);
            $drawing->setOffsetY(4);
            $drawing->setWorksheet($sheet);
        }

        // Kop surat
        $kopBaris = [
            1 => ['KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI', 10, false, '1F2937', 16],
            2 => ['UNIVERSITAS ANDALAS', 14, true, '065F46', 20],
            3 => ['SISTEM REMUNERASI P1 (SIREMUN-P1) — UNIT PELAKSANA TEKNIS (UPT) REMUNERASI', 10, true, '111827', 17],
            4 => ['Gedung Rektorat, Limau Manis Padang Kode Pos 25163 • Telepon: 0751-71181, 71175, 71086', 8.5, false, '4B5563', 14],
            5 => ['Website: www.unand.ac.id • e-mail: sekretariatrektor@unand.ac.id', 8.5, false, '4B5563', 15],
        ];
        foreach ($kopBaris as $r => [$text, $size, $bold, $color, $height]) {
            $sheet->mergeCells("B{$r}:R{$r}");
            $sheet->setCellValue("B{$r}", $text);
            $sheet->getRowDimension($r)->setRowHeight($height);
            $sheet->getStyle("B{$r}")->applyFromArray([
                'font' => ['name' => 'Calibri', 'size' => $size, 'bold' => $bold, 'color' => ['rgb' => $color]],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
            ]);
        }

        // Border bawah kop
        $sheet->getStyle('A5:R5')->getBorders()->getBottom()
            ->setBorderStyle(Border::BORDER_MEDIUM)
            ->getColor()->setRGB('065F46');
        $sheet->getRowDimension(6)->setRowHeight(8);

        // Judul dokumen
        $sheet->mergeCells('A7:R7');
        $sheet->setCellValue('A7', 'DAFTAR AMPRAH PEMBAYARAN REMUNERASI P1');
        $sheet->getRowDimension(7)->setRowHeight(22);
        $sheet->getStyle('A7')->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 12, 'bold' => true, 'color' => ['rgb' => '065F46']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
        ]);

        // Metadata
        $metaRows = [
            8 => ['Nomor Amprah', $payloadData['nomor'], 'Tanggal Terbit', $tanggalTerbit],
            9 => ['Unit Kerja', $payloadData['unit_nama'], 'Jenis Amprah', $payloadData['kelompok']],
            10 => ['Periode', $payloadData['periode'], 'Jumlah Penerima', $daftarPegawai->count() . ' Pegawai'],
            11 => ['Dicetak Oleh', "{$namaPencetak} (NIP. {$nipPencetak})", 'Tanggal Ekspor', $tanggalCetak],
        ];
        foreach ($metaRows as $r => [$lbl1, $val1, $lbl2, $val2]) {
            $sheet->getRowDimension($r)->setRowHeight(17);
            $sheet->mergeCells("A{$r}:C{$r}");
            $sheet->mergeCells("D{$r}:I{$r}");
            $sheet->mergeCells("J{$r}:L{$r}");
            $sheet->mergeCells("M{$r}:R{$r}");
            $sheet->setCellValue("A{$r}", $lbl1);
            $sheet->setCellValue("D{$r}", ': ' . $val1);
            $sheet->setCellValue("J{$r}", $lbl2);
            $sheet->setCellValue("M{$r}", ': ' . $val2);
            $sheet->getStyle("A{$r}:C{$r}")->getFont()->setBold(true)->setSize(9.5);
            $sheet->getStyle("J{$r}:L{$r}")->getFont()->setBold(true)->setSize(9.5);
            $sheet->getStyle("D{$r}:I{$r}")->getFont()->setSize(9.5);
            $sheet->getStyle("M{$r}:R{$r}")->getFont()->setSize(9.5);
            $sheet->getStyle("A{$r}:R{$r}")->getAlignment()->setVertical(Alignment::VERTICAL_CENTER);
        }

        $sheet->getRowDimension(12)->setRowHeight(8);

        // Header tabel
        $headers = [
            'A' => 'No',
            'B' => 'Nama',
            'C' => 'NIP',
            'D' => 'Golongan',
            'E' => 'NPWP',
            'F' => 'Jabatan',
            'G' => 'Unit Kerja',
            'H' => 'Grade',
            'I' => 'Nilai Grade',
            'J' => 'Remunerasi P1',
            'K' => 'Pengurangan Kehadiran',
            'L' => 'Jumlah Bruto',
            'M' => 'Pajak PPh 21',
            'N' => 'Pajak TER',
            'O' => 'Tab Pajak',
            'P' => 'Jumlah Netto',
            'Q' => 'No Rekening',
            'R' => 'Tanda Tangan',
        ];
        $headerRow = 13;
        $sheet->getRowDimension($headerRow)->setRowHeight(26);
        foreach ($headers as $col => $title) {
            $sheet->setCellValue("{$col}{$headerRow}", $title);
        }
        $sheet->getStyle("A{$headerRow}:R{$headerRow}")->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 10, 'bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '065F46']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER, 'wrapText' => true],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => '044E3B']]],
        ]);
        $sheet->freezePane('A14');

        // Data rows
        $row = 14;
        $collection = $daftarPegawai instanceof \Illuminate\Support\Collection ? $daftarPegawai : collect($daftarPegawai);
        
        foreach ($collection as $idx => $p) {
            $sheet->getRowDimension($row)->setRowHeight(16);
            
            $sheet->setCellValue("A{$row}", $idx + 1);
            $sheet->setCellValue("B{$row}", $p['nama'] ?? '');
            $sheet->setCellValue("C{$row}", $p['nip'] ?? '');
            $sheet->setCellValue("D{$row}", $p['pangkat_golongan'] ?? '-');
            $sheet->setCellValue("E{$row}", $p['npwp'] ?? '-');
            $sheet->setCellValue("F{$row}", $p['nama_jabatan'] ?? $p['jabatan'] ?? '-');
            $sheet->setCellValue("G{$row}", $p['unit'] ?? '-');
            $sheet->setCellValue("H{$row}", 'G' . ($p['grade'] ?? '10'));
            $sheet->setCellValue("I{$row}", $p['nilai_grade'] ?? 0);
            $sheet->setCellValue("J{$row}", $p['p1_gross'] ?? 0);
            $sheet->setCellValue("K{$row}", $p['total_potongan'] ?? 0);
            $sheet->setCellValue("L{$row}", $p['bruto'] ?? $p['p1_setelah_potongan'] ?? 0);
            $sheet->setCellValue("M{$row}", $p['pajak'] ?? 0);
            $sheet->setCellValue("N{$row}", $p['pajak_ter'] ?? $p['pajak'] ?? 0);
            $sheet->setCellValue("O{$row}", $p['tab_pajak'] ?? 0);
            $sheet->setCellValue("P{$row}", $p['netto'] ?? $p['p1_netto'] ?? 0);
            $sheet->setCellValue("Q{$row}", $p['rekening'] ?? '-');
            $sheet->setCellValue("R{$row}", ($idx + 1) . '. ...........');

            // Styling
            $sheet->getStyle("A{$row}:R{$row}")->applyFromArray([
                'font' => ['name' => 'Calibri', 'size' => 9],
                'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'CCCCCC']]],
            ]);
            
            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("H{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("I{$row}:P{$row}")->getNumberFormat()->setFormatCode('#,##0');
            $sheet->getStyle("I{$row}:P{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);

            if ($row % 2 == 0) {
                $sheet->getStyle("A{$row}:R{$row}")->getFill()
                    ->setFillType(Fill::FILL_SOLID)
                    ->getStartColor()->setRGB('F9FAFB');
            }

            $row++;
        }

        // Total row
        $totals = [
            'p1_gross' => $collection->sum('p1_gross'),
            'total_potongan' => $collection->sum('total_potongan'),
            'bruto' => $collection->sum(fn($p) => $p['bruto'] ?? $p['p1_setelah_potongan'] ?? 0),
            'pajak' => $collection->sum('pajak'),
            'pajak_ter' => $collection->sum(fn($p) => $p['pajak_ter'] ?? $p['pajak'] ?? 0),
            'tab_pajak' => $collection->sum('tab_pajak'),
            'netto' => $collection->sum(fn($p) => $p['netto'] ?? $p['p1_netto'] ?? 0),
        ];

        $sheet->getRowDimension($row)->setRowHeight(20);
        $sheet->mergeCells("A{$row}:I{$row}");
        $sheet->setCellValue("A{$row}", 'TOTAL PEMBAYARAN (' . $collection->count() . ' Pegawai)');
        $sheet->setCellValue("J{$row}", $totals['p1_gross']);
        $sheet->setCellValue("K{$row}", $totals['total_potongan']);
        $sheet->setCellValue("L{$row}", $totals['bruto']);
        $sheet->setCellValue("M{$row}", $totals['pajak']);
        $sheet->setCellValue("N{$row}", $totals['pajak_ter']);
        $sheet->setCellValue("O{$row}", $totals['tab_pajak']);
        $sheet->setCellValue("P{$row}", $totals['netto']);
        $sheet->mergeCells("Q{$row}:R{$row}");

        $sheet->getStyle("A{$row}:R{$row}")->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 10, 'bold' => true],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'E5E7EB']],
            'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_MEDIUM, 'color' => ['rgb' => '065F46']]],
        ]);
        $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
        $sheet->getStyle("J{$row}:P{$row}")->getNumberFormat()->setFormatCode('#,##0');
        $sheet->getStyle("J{$row}:P{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);

        // Terbilang
        $row++;
        $sheet->getRowDimension($row)->setRowHeight(8);
        $row++;
        $sheet->mergeCells("A{$row}:R{$row}");
        $terbilang = $this->terbilang($totals['netto']);
        $sheet->setCellValue("A{$row}", "Terbilang: # {$terbilang} Rupiah #");
        $sheet->getStyle("A{$row}")->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 10, 'bold' => true, 'italic' => true],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'F3F4F6']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
            'borders' => ['outline' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'D1D5DB']]],
        ]);
        $sheet->getRowDimension($row)->setRowHeight(20);

        // TTD section
        $row += 2;
        $ttdRow = $row;
        $sheet->mergeCells("A{$ttdRow}:F{$ttdRow}");
        $sheet->mergeCells("M{$ttdRow}:R{$ttdRow}");
        $sheet->setCellValue("A{$ttdRow}", "Mengetahui / Menyetujui,");
        $sheet->setCellValue("M{$ttdRow}", "Padang, {$tanggalTerbit}");
        
        $ttdRow++;
        $sheet->mergeCells("A{$ttdRow}:F{$ttdRow}");
        $sheet->mergeCells("M{$ttdRow}:R{$ttdRow}");
        $sheet->setCellValue("A{$ttdRow}", $payloadData['penanggung_jawab']['jabatan'] ?? 'Bendahara Pengeluaran Pembantu');
        $sheet->setCellValue("M{$ttdRow}", $payloadData['kepala_upt']['jabatan'] ?? 'Ketua UPT Remunerasi');
        
        $ttdRow += 4;
        $sheet->mergeCells("A{$ttdRow}:F{$ttdRow}");
        $sheet->mergeCells("M{$ttdRow}:R{$ttdRow}");
        $sheet->setCellValue("A{$ttdRow}", $payloadData['penanggung_jawab']['nama'] ?? 'Bendahara Unit');
        $sheet->setCellValue("M{$ttdRow}", $payloadData['kepala_upt']['nama'] ?? 'Ketua UPT Remunerasi');
        $sheet->getStyle("A{$ttdRow}:F{$ttdRow}")->getFont()->setBold(true)->setUnderline(true);
        $sheet->getStyle("M{$ttdRow}:R{$ttdRow}")->getFont()->setBold(true)->setUnderline(true);
        
        $ttdRow++;
        $sheet->mergeCells("A{$ttdRow}:F{$ttdRow}");
        $sheet->mergeCells("M{$ttdRow}:R{$ttdRow}");
        $sheet->setCellValue("A{$ttdRow}", 'NIP. ' . ($payloadData['penanggung_jawab']['nip'] ?? '-'));
        $sheet->setCellValue("M{$ttdRow}", 'NIP. ' . ($payloadData['kepala_upt']['nip'] ?? '-'));

        $sheet->getStyle("A{$row}:R{$ttdRow}")->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 9.5],
        ]);

        // Create writer and download
        $writer = new \PhpOffice\PhpSpreadsheet\Writer\Xlsx($spreadsheet);
        $filename = "Amprah-{$nomor}.xlsx";

        return response()->streamDownload(function () use ($writer) {
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    /**
     * Helper untuk convert angka ke terbilang
     */
    protected function terbilang($n): string
    {
        $satuan = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"];
        if ($n < 12) return $satuan[$n];
        if ($n < 20) return $this->terbilang($n - 10) . " Belas";
        if ($n < 100) return $this->terbilang((int)($n / 10)) . " Puluh " . $this->terbilang($n % 10);
        if ($n < 200) return "Seratus " . $this->terbilang($n - 100);
        if ($n < 1000) return $this->terbilang((int)($n / 100)) . " Ratus " . $this->terbilang($n % 100);
        if ($n < 2000) return "Seribu " . $this->terbilang($n - 1000);
        if ($n < 1000000) return $this->terbilang((int)($n / 1000)) . " Ribu " . $this->terbilang($n % 1000);
        if ($n < 1000000000) return $this->terbilang((int)($n / 1000000)) . " Juta " . $this->terbilang($n % 1000000);
        if ($n < 1000000000000) return $this->terbilang((int)($n / 1000000000)) . " Miliar " . $this->terbilang($n % 1000000000);
        return (string)$n;
    }
}
