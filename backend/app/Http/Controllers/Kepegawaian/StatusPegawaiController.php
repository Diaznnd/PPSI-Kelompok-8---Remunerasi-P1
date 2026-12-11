<?php

namespace App\Http\Controllers\Kepegawaian;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Pegawai;
use App\Models\PegawaiJabatanPengelola;
use App\Models\RiwayatStatusKepegawaian;
use App\Models\RoleUnit;
use App\Services\JabatanP1Service;
use App\Services\StatusKepegawaianService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\Drawing;
use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StatusPegawaiController extends Controller
{
    /**
     * Alasan sah penonaktifan pegawai. Tugas belajar tidak termasuk karena
     * pegawai tugas belajar tetap aktif (ditangani lewat status tugas belajar).
     *
     * @var list<string>
     */
    public const ALASAN_NONAKTIF = ['Pensiun', 'Pemberhentian', 'Meninggal dunia', 'Mutasi keluar instansi'];

    /**
     * Dapatkan RoleUnit aktif untuk pengguna Kepegawaian
     */
    protected function getKepegawaianRoleUnit(Request $request): ?RoleUnit
    {
        $user = $request->user();
        if (! $user) {
            return null;
        }

        return RoleUnit::with('unitKerja')
            ->where('role_id', $user->id)
            ->where('peran', 'kepegawaian')
            ->where('aktif', true)
            ->first();
    }

    /**
     * Format data pegawai untuk respons API & kompatibilitas frontend
     */
    protected function formatPegawai(Pegawai $p): array
    {
        $persenP1 = StatusKepegawaianService::persenP1($p);

        // ✅ Ambil jabatan & grade langsung dari pegawai (relasi baru)
        $jabatan = $p->jabatan;
        $grade = $p->grade;

        $jabatanNama = $jabatan?->nama_jabatan ?? '-';
        $kodeGrade = $grade?->kode_grade ?? '-';
        $nilaiGrade = (float) ($grade?->nilai ?? 0);

        $jenisNormalized = $p->jenis === 'Tendik' ? 'Tenaga Kependidikan' : ($p->jenis ?? 'Dosen');

        return [
            'NIP' => $p->NIP,
            'nip' => $p->NIP,
            'nama' => $p->nama,
            'email' => $p->email ?? (strtolower(preg_replace('/[^a-zA-Z0-9]/', '.', explode(',', $p->nama)[0])).'@unand.ac.id'),
            'jenis' => $jenisNormalized,
            'unit_id' => $p->unit_id,
            'unit_nama' => $p->unitKerja?->nama ?? '-',
            'status_kepegawaian' => $p->status_kepegawaian ?? 'PNS',
            'status' => $p->status_kepegawaian ?? 'PNS',
            'status_tugas_belajar' => $p->status_tugas_belajar ?? 'aktif',
            'persen_hak_p1' => $persenP1,
            'sk_tugas_belajar' => $p->sk_tugas_belajar,
            'tgl_mulai_tubel' => $p->tgl_mulai_tubel,
            'tgl_selesai_tubel' => $p->tgl_selesai_tubel,
            'pangkat_golongan' => $p->pangkat_golongan ?? 'III/a',
            'golongan' => $p->pangkat_golongan ?? 'III/a',
            'tmt' => $p->tmt ? Carbon::parse($p->tmt)->format('Y-m-d') : '',
            'npwp' => $p->npwp,
            'no_rekening' => $p->no_rekening,
            'aktif' => (bool) $p->aktif,
            'alasan_nonaktif' => $p->alasan_nonaktif,
            'alasanNonaktif' => $p->alasan_nonaktif,

            // ✅ Jabatan & Grade objects (relasi lengkap: aktif, fungsional, struktural)
            'jabatan_id' => $p->jabatan_id,
            'jabatan_fungsional_id' => $p->jabatan_fungsional_id ?? $p->jabatan_id,
            'jabatan_struktural_id' => $p->jabatan_struktural_id,
            'grade_id' => $p->grade_id,
            'jabatan' => $jabatan ? [
                'id' => $jabatan->id,
                'nama_jabatan' => $jabatan->nama_jabatan,
                'kategori' => $jabatan->kategori,
                'kode_id' => $jabatan->kode_id,
                'grade' => $grade ? [
                    'id' => $grade->id,
                    'kode_grade' => $grade->kode_grade,
                    'nilai' => (float) $grade->nilai,
                ] : null,
            ] : null,
            'jabatan_fungsional' => $p->jabatanFungsional ? [
                'id' => $p->jabatanFungsional->id,
                'nama_jabatan' => $p->jabatanFungsional->nama_jabatan,
                'kode_grade' => $p->jabatanFungsional->grade?->kode_grade,
                'nilai' => (float) ($p->jabatanFungsional->grade?->nilai ?? 0),
            ] : null,
            'jabatan_struktural' => $p->jabatanStruktural ? [
                'id' => $p->jabatanStruktural->id,
                'nama_jabatan' => $p->jabatanStruktural->nama_jabatan,
                'kode_grade' => $p->jabatanStruktural->grade?->kode_grade,
                'nilai' => (float) ($p->jabatanStruktural->grade?->nilai ?? 0),
            ] : null,
            // Seluruh jabatan pengelola yang sedang dijabat (rangkap), grade tertinggi lebih dulu.
            'jabatan_pengelola' => JabatanP1Service::pengelolaAktif($p)->map(fn (PegawaiJabatanPengelola $r) => [
                'id' => $r->id,
                'nama_jabatan' => $r->jabatan->nama_jabatan,
                'kode_grade' => $r->jabatan->grade?->kode_grade,
                'nilai' => (float) ($r->jabatan->grade?->nilai ?? 0),
                'nomor_sk' => $r->nomor_sk,
                'tmt_mulai' => $r->tmt_mulai?->format('Y-m-d'),
                'tmt_selesai' => $r->tmt_selesai?->format('Y-m-d'),
            ])->values(),
            'grade' => $grade ? [
                'id' => $grade->id,
                'kode_grade' => $grade->kode_grade,
                'nilai' => (float) $grade->nilai,
            ] : null,

            // Backward compatibility
            'jabatan_nama' => $jabatanNama,
            'grade_kode' => $kodeGrade,
            'grade_nilai' => $nilaiGrade,
        ];
    }

    /**
     * Bangun query pegawai terfilter sesuai isolasi unit kerja kepegawaian
     */
    protected function buildFilteredPegawaiQuery(Request $request)
    {
        $roleUnit = $this->getKepegawaianRoleUnit($request);
        $unitId = $roleUnit?->unit_id ?? $request->user()?->pegawai?->unit_id;

        $query = Pegawai::with(['unitKerja', 'jabatan.grade', 'jabatanFungsional.grade', 'jabatanStruktural.grade', 'grade', 'jabatanPengelola.jabatan.grade']);

        if ($unitId) {
            $query->where('unit_id', $unitId);
        }

        if ($request->filled('q')) {
            $q = $request->query('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('nama', 'like', "%{$q}%")
                    ->orWhere('NIP', 'like', "%{$q}%")
                    ->orWhere('email', 'like', "%{$q}%");
            });
        }

        if ($request->filled('jenis') && $request->query('jenis') !== 'semua') {
            $jenis = $request->query('jenis');
            if ($jenis === 'Tenaga Kependidikan') {
                $query->whereIn('jenis', ['Tenaga Kependidikan', 'Tendik']);
            } else {
                $query->where('jenis', $jenis);
            }
        }

        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $query->where('status_kepegawaian', $request->query('status'));
        }

        if ($request->filled('aktif') && $request->query('aktif') !== 'semua') {
            $isAktif = $request->query('aktif') === 'aktif' || $request->query('aktif') === '1' || $request->query('aktif') === 'true';
            $query->where('aktif', $isAktif);
        }

        if ($request->filled('status_tugas_belajar')) {
            $query->where('status_tugas_belajar', $request->query('status_tugas_belajar'));
        }

        return [$query, $roleUnit];
    }

    /**
     * FR-03 (L1): Dapatkan daftar pegawai pada unit kerja kepegawaian (Isolasi Unit Kerja)
     */
    public function index(Request $request): JsonResponse
    {
        [$query, $roleUnit] = $this->buildFilteredPegawaiQuery($request);

        $pegawaiList = $query->orderBy('nama')->get()->map(fn ($p) => $this->formatPegawai($p));

        return response()->json([
            'unit_kerja' => $roleUnit?->unitKerja?->nama ?? ($request->user()?->pegawai?->unitKerja?->nama ?? 'Fakultas Teknologi Informasi'),
            'total' => $pegawaiList->count(),
            'data' => $pegawaiList,
        ]);
    }

    /**
     * Ekspor daftar pegawai unit kerja ke format Excel (.xlsx) berlogo & kop resmi UNAND
     */
    public function exportExcel(Request $request): StreamedResponse
    {
        [$query, $roleUnit] = $this->buildFilteredPegawaiQuery($request);
        $pegawaiList = $query->orderBy('nama')->get()->map(fn ($p) => $this->formatPegawai($p));

        $user = $request->user();
        $unitNama = $roleUnit?->unitKerja?->nama
            ?? $user?->pegawai?->unitKerja?->nama
            ?? 'Fakultas Teknologi Informasi';
        $namaPencetak = $user?->pegawai?->nama ?? $user?->nama ?? $user?->username ?? 'Admin Kepegawaian';
        $nipPencetak = $user?->NIP ?? '-';
        $tanggalCetak = Carbon::now()->locale('id')->translatedFormat('d F Y, H:i').' WIB';
        $tanggalSurat = Carbon::now()->locale('id')->translatedFormat('d F Y');

        $filterParts = [];
        if ($request->filled('jenis') && $request->query('jenis') !== 'semua') {
            $filterParts[] = 'Jenis: '.$request->query('jenis');
        }
        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $filterParts[] = 'Status: '.$request->query('status');
        }
        if ($request->filled('aktif') && $request->query('aktif') !== 'semua') {
            $filterParts[] = 'Keaktifan: '.ucfirst((string) $request->query('aktif'));
        }
        if ($request->filled('q')) {
            $filterParts[] = 'Cari: "'.$request->query('q').'"';
        }
        $filterKeterangan = count($filterParts) > 0 ? implode(' | ', $filterParts) : 'Semua Data';

        $spreadsheet = new Spreadsheet;
        $spreadsheet->getProperties()
            ->setCreator('SIREMUN-P1 Universitas Andalas')
            ->setTitle('Data Pegawai - '.$unitNama)
            ->setSubject('Ekspor Data Pegawai Unit Kerja');

        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Data Pegawai');
        $sheet->setShowGridlines(true);

        // Lebar kolom (A - J)
        $colWidths = [
            'A' => 6,
            'B' => 23,
            'C' => 30,
            'D' => 28,
            'E' => 22,
            'F' => 20,
            'G' => 12,
            'H' => 28,
            'I' => 13,
            'J' => 16,
        ];
        foreach ($colWidths as $col => $width) {
            $sheet->getColumnDimension($col)->setWidth($width);
        }

        // Logo UNAND di kolom A1:A5
        $logoPath = public_path('images/logo_unand.png');
        if (! file_exists($logoPath)) {
            $logoPath = public_path('logo_unand.png');
        }
        if (file_exists($logoPath)) {
            $drawing = new Drawing;
            $drawing->setName('Logo Universitas Andalas');
            $drawing->setDescription('Logo Universitas Andalas');
            $drawing->setPath($logoPath);
            $drawing->setHeight(74);
            $drawing->setCoordinates('A1');
            $drawing->setOffsetX(6);
            $drawing->setOffsetY(4);
            $drawing->setWorksheet($sheet);
        }

        // Kop Resmi Universitas Andalas (B1:J5)
        $kopBaris = [
            1 => ['KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI', 10, false, '1F2937', 16],
            2 => ['UNIVERSITAS ANDALAS', 14, true, '065F46', 20],
            3 => ['SISTEM REMUNERASI P1 (SIREMUN-P1) — KEPEGAWAIAN '.strtoupper($unitNama), 10, true, '111827', 17],
            4 => ['Gedung Rektorat, Limau Manis Padang Kode Pos 25163 • Telepon: 0751-71181, 71175, 71086, 71087, 71699', 8.5, false, '4B5563', 14],
            5 => ['Faksimile: 0751-71085 • Website: www.unand.ac.id • e-mail: sekretariatrektor@unand.ac.id', 8.5, false, '4B5563', 15],
        ];

        foreach ($kopBaris as $row => [$text, $size, $bold, $color, $height]) {
            $sheet->mergeCells("B{$row}:J{$row}");
            $sheet->setCellValue("B{$row}", $text);
            $sheet->getRowDimension($row)->setRowHeight($height);
            $sheet->getStyle("B{$row}")->applyFromArray([
                'font' => [
                    'name' => 'Calibri',
                    'size' => $size,
                    'bold' => $bold,
                    'color' => ['rgb' => $color],
                ],
                'alignment' => [
                    'horizontal' => Alignment::HORIZONTAL_CENTER,
                    'vertical' => Alignment::VERTICAL_CENTER,
                ],
            ]);
        }

        // Garis pembatas kop surat
        $sheet->getStyle('A5:J5')->getBorders()->getBottom()
            ->setBorderStyle(Border::BORDER_MEDIUM)
            ->getColor()->setRGB('065F46');
        $sheet->getRowDimension(6)->setRowHeight(8);

        // Judul Dokumen
        $sheet->mergeCells('A7:J7');
        $sheet->setCellValue('A7', 'DAFTAR DATA PEGAWAI UNIT KERJA');
        $sheet->getRowDimension(7)->setRowHeight(22);
        $sheet->getStyle('A7')->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 12, 'bold' => true, 'color' => ['rgb' => '065F46']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
        ]);

        // Keterangan Metadata Dokumen (Baris 8 - 10)
        $metaRows = [
            8 => ['Unit Kerja', $unitNama, 'Tanggal Ekspor', $tanggalCetak],
            9 => ['Dicetak Oleh', "{$namaPencetak} (NIP. {$nipPencetak})", 'Filter Aktif', $filterKeterangan],
            10 => ['Jumlah Data', $pegawaiList->count().' Pegawai', 'Sumber Data', 'SIREMUN-P1 UNAND'],
        ];
        foreach ($metaRows as $r => [$lbl1, $val1, $lbl2, $val2]) {
            $sheet->getRowDimension($r)->setRowHeight(17);
            $sheet->mergeCells("A{$r}:B{$r}");
            $sheet->mergeCells("C{$r}:F{$r}");
            $sheet->mergeCells("G{$r}:H{$r}");
            $sheet->mergeCells("I{$r}:J{$r}");

            $sheet->setCellValue("A{$r}", $lbl1);
            $sheet->setCellValue("C{$r}", ': '.$val1);
            $sheet->setCellValue("G{$r}", $lbl2);
            $sheet->setCellValue("I{$r}", ': '.$val2);

            $sheet->getStyle("A{$r}:B{$r}")->getFont()->setBold(true)->setSize(9.5);
            $sheet->getStyle("G{$r}:H{$r}")->getFont()->setBold(true)->setSize(9.5);
            $sheet->getStyle("C{$r}:F{$r}")->getFont()->setSize(9.5);
            $sheet->getStyle("I{$r}:J{$r}")->getFont()->setSize(9.5);
            $sheet->getStyle("A{$r}:J{$r}")->getAlignment()->setVertical(Alignment::VERTICAL_CENTER);
        }

        $sheet->getRowDimension(11)->setRowHeight(8);

        // Header Tabel (Baris 12)
        $headers = [
            'A' => 'No',
            'B' => 'NIP',
            'C' => 'Nama Lengkap',
            'D' => 'Email',
            'E' => 'Jenis Pegawai',
            'F' => 'Status Kepegawaian',
            'G' => 'Golongan',
            'H' => 'Jabatan Berlaku',
            'I' => 'Grade',
            'J' => 'Status Aktif',
        ];
        $headerRow = 12;
        $sheet->getRowDimension($headerRow)->setRowHeight(26);
        foreach ($headers as $col => $title) {
            $sheet->setCellValue("{$col}{$headerRow}", $title);
        }
        $sheet->getStyle("A{$headerRow}:J{$headerRow}")->applyFromArray([
            'font' => [
                'name' => 'Calibri',
                'size' => 10,
                'bold' => true,
                'color' => ['rgb' => 'FFFFFF'],
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => '065F46'],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_CENTER,
                'vertical' => Alignment::VERTICAL_CENTER,
                'wrapText' => true,
            ],
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['rgb' => '044E3B'],
                ],
            ],
        ]);

        // Freeze header agar tetap terlihat saat di-scroll
        $sheet->freezePane('A13');

        // Isi Data Pegawai
        $row = 13;
        $totalAktif = 0;
        $totalNonaktif = 0;
        $totalTubel = 0;

        foreach ($pegawaiList as $idx => $p) {
            $isAktif = (bool) ($p['aktif'] ?? false);
            $isTubel = ($p['status_tugas_belajar'] ?? 'aktif') === 'tugas_belajar';
            if ($isAktif) {
                $totalAktif++;
            } else {
                $totalNonaktif++;
            }
            if ($isTubel) {
                $totalTubel++;
            }

            $statusKepegawaian = $p['status_kepegawaian'] ?? '-';
            if ($isTubel) {
                $statusKepegawaian .= ' (Tubel 60%)';
            }

            $sheet->getRowDimension($row)->setRowHeight(20);
            $sheet->setCellValue("A{$row}", $idx + 1);
            $sheet->setCellValueExplicit("B{$row}", (string) ($p['NIP'] ?? '-'), DataType::TYPE_STRING);
            $sheet->setCellValue("C{$row}", $p['nama'] ?? '-');
            $sheet->setCellValue("D{$row}", $p['email'] ?? '-');
            $sheet->setCellValue("E{$row}", $p['jenis'] ?? '-');
            $sheet->setCellValue("F{$row}", $statusKepegawaian);
            $sheet->setCellValue("G{$row}", $p['pangkat_golongan'] ?? '-');
            $sheet->setCellValue("H{$row}", $p['jabatan_nama'] ?? '-');
            $sheet->setCellValue("I{$row}", $p['grade_kode'] ?? '-');
            $sheet->setCellValue("J{$row}", $isAktif ? 'Aktif' : 'Nonaktif');

            $bgColor = ($idx % 2 === 1) ? 'F9FAFB' : 'FFFFFF';
            $sheet->getStyle("A{$row}:J{$row}")->applyFromArray([
                'font' => ['name' => 'Calibri', 'size' => 9.5, 'color' => ['rgb' => '111827']],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => $bgColor]],
                'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
                'borders' => [
                    'allBorders' => [
                        'borderStyle' => Border::BORDER_THIN,
                        'color' => ['rgb' => 'D1D5DB'],
                    ],
                ],
            ]);

            foreach (['A', 'B', 'G', 'I', 'J'] as $centerCol) {
                $sheet->getStyle("{$centerCol}{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            }

            // Warna badge teks status aktif/nonaktif
            $sheet->getStyle("J{$row}")->getFont()->setBold(true)->getColor()
                ->setRGB($isAktif ? '065F46' : '991B1B');

            $row++;
        }

        if ($pegawaiList->isEmpty()) {
            $sheet->mergeCells("A{$row}:J{$row}");
            $sheet->setCellValue("A{$row}", 'Tidak ada data pegawai yang sesuai dengan filter.');
            $sheet->getRowDimension($row)->setRowHeight(24);
            $sheet->getStyle("A{$row}:J{$row}")->applyFromArray([
                'font' => ['italic' => true, 'color' => ['rgb' => '6B7280']],
                'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'D1D5DB']]],
            ]);
            $row++;
        }

        // Baris Ringkasan
        $sheet->mergeCells("A{$row}:J{$row}");
        $sheet->setCellValue(
            "A{$row}",
            "Ringkasan: Total {$pegawaiList->count()} Pegawai  |  Aktif: {$totalAktif}  |  Nonaktif: {$totalNonaktif}  |  Tugas Belajar: {$totalTubel}"
        );
        $sheet->getRowDimension($row)->setRowHeight(22);
        $sheet->getStyle("A{$row}:J{$row}")->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 9.5, 'bold' => true, 'color' => ['rgb' => '065F46']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'ECFDF5']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_LEFT, 'vertical' => Alignment::VERTICAL_CENTER],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['rgb' => 'A7F3D0']]],
        ]);

        // Blok Tanda Tangan Resmi
        $ttdRow = $row + 2;
        $sheet->mergeCells("H{$ttdRow}:J{$ttdRow}");
        $sheet->setCellValue("H{$ttdRow}", "Padang, {$tanggalSurat}");
        $sheet->mergeCells('H'.($ttdRow + 1).':J'.($ttdRow + 1));
        $sheet->setCellValue('H'.($ttdRow + 1), "Kepegawaian {$unitNama}");
        $sheet->mergeCells('H'.($ttdRow + 5).':J'.($ttdRow + 5));
        $sheet->setCellValue('H'.($ttdRow + 5), $namaPencetak);
        $sheet->mergeCells('H'.($ttdRow + 6).':J'.($ttdRow + 6));
        $sheet->setCellValue('H'.($ttdRow + 6), "NIP. {$nipPencetak}");

        $sheet->getStyle("H{$ttdRow}:J".($ttdRow + 6))->applyFromArray([
            'font' => ['name' => 'Calibri', 'size' => 9.5],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
        ]);
        $sheet->getStyle('H'.($ttdRow + 5))->getFont()->setBold(true)->setUnderline(true);

        // Pengaturan cetak Landscape A4 agar rapi saat di-print
        $sheet->getPageSetup()
            ->setOrientation(PageSetup::ORIENTATION_LANDSCAPE)
            ->setPaperSize(PageSetup::PAPERSIZE_A4)
            ->setFitToWidth(1)
            ->setFitToHeight(0);

        $slugUnit = preg_replace('/[^a-zA-Z0-9]+/', '_', strtolower($unitNama));
        $filename = "Data_Pegawai_{$slugUnit}_".date('Ymd_His').'.xlsx';

        return response()->streamDownload(function () use ($spreadsheet) {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'max-age=0',
        ]);
    }

    /**
     * FR-03 (L1): Detail satu pegawai beserta riwayat jabatan, hukuman disiplin, dan presensi
     */
    public function show(Request $request, string $nip): JsonResponse
    {
        $roleUnit = $this->getKepegawaianRoleUnit($request);
        $unitId = $roleUnit?->unit_id ?? $request->user()?->pegawai?->unit_id;

        $pegawai = Pegawai::with(['unitKerja', 'usulanJabatan.jabatan.grade', 'hukumanDisiplin', 'presensiBulanan'])
            ->where('NIP', $nip)
            ->firstOrFail();

        if ($unitId && $pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pegawai ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        return response()->json([
            'data' => $this->formatPegawai($pegawai),
        ]);
    }

    /**
     * FR-03 (L1): Tambah pegawai baru, tolak NIP ganda, dan tolak pengubahan jabatan/grade langsung
     */
    public function store(Request $request): JsonResponse
    {
        // FR-03: Jabatan dan grade tidak dapat diubah/diisi langsung melalui fitur Data Pegawai
        if ($request->filled('jabatan_id') || ($request->filled('jabatan') && $request->input('jabatan') !== '') || ($request->filled('grade') && (int) $request->input('grade') > 0)) {
            return response()->json([
                'message' => 'Jabatan dan grade tidak dapat ditetapkan atau diubah melalui fitur Data Pegawai, melainkan harus melalui fitur Usulan Perubahan Jabatan/Grade (FR-04).',
                'errors' => [
                    'jabatan' => ['Jabatan dan grade hanya dapat diajukan melalui fitur Usulan Perubahan Jabatan/Grade (FR-04).'],
                ],
            ], 422);
        }

        $nipInput = trim((string) ($request->input('NIP') ?? $request->input('nip') ?? ''));
        $emailInput = $request->filled('email') ? trim((string) $request->input('email')) : null;
        $request->merge([
            'NIP' => $nipInput,
            'email' => $emailInput,
        ]);

        // Cek NIP ganda secara eksplisit (FR-03: Tolak NIP ganda)
        if ($nipInput !== '' && Pegawai::where('NIP', $nipInput)->exists()) {
            return response()->json([
                'message' => 'NIP sudah terdaftar. Sistem menolak penambahan NIP ganda (FR-03).',
                'errors' => [
                    'NIP' => ['NIP sudah terdaftar pada sistem. NIP ganda ditolak.'],
                ],
            ], 422);
        }

        $validated = $request->validate([
            'NIP' => ['required', 'string', 'regex:/^\d{8,30}$/', 'unique:pegawai,NIP'],
            'nama' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255', Rule::unique('pegawai', 'email')],
            'jenis' => ['required', Rule::in(['Dosen', 'Tenaga Kependidikan', 'Tendik'])],
            'status_kepegawaian' => ['nullable', Rule::in(StatusKepegawaianService::DIIZINKAN)],
            'status' => ['nullable', Rule::in(StatusKepegawaianService::DIIZINKAN)],
            'pangkat_golongan' => ['nullable', 'string', 'max:100'],
            'golongan' => ['nullable', 'string', 'max:100'],
            'tmt' => ['nullable', 'date'],
            'npwp' => ['nullable', 'string', 'max:50'],
            'no_rekening' => ['nullable', 'string', 'max:100'],
        ], [
            'NIP.required' => 'NIP wajib diisi.',
            'NIP.regex' => 'NIP harus berupa deretan angka (minimal 8 s.d. 18 digit).',
            'NIP.unique' => 'NIP sudah terdaftar pada sistem. NIP ganda ditolak.',
            'nama.required' => 'Nama lengkap pegawai wajib diisi.',
            'email.email' => 'Format email institusi tidak valid.',
            'email.unique' => 'Email institusi sudah digunakan oleh pegawai lain.',
        ]);

        $user = $request->user();
        $roleUnit = $this->getKepegawaianRoleUnit($request);
        $unitId = $roleUnit?->unit_id ?? $user?->pegawai?->unit_id;

        if (! $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Unit kerja kepegawaian tidak ditemukan.',
            ], 403);
        }

        $pegawai = Pegawai::create([
            'NIP' => $validated['NIP'],
            'unit_id' => $unitId,
            'nama' => trim($validated['nama']),
            'email' => $validated['email'] ?? null,
            'jenis' => $validated['jenis'],
            'status_kepegawaian' => $validated['status_kepegawaian'] ?? $validated['status'] ?? 'PNS',
            'status_tugas_belajar' => 'aktif',
            'pangkat_golongan' => $validated['pangkat_golongan'] ?? $validated['golongan'] ?? 'III/a',
            'tmt' => $validated['tmt'] ?? null,
            'npwp' => $validated['npwp'] ?? null,
            'no_rekening' => $validated['no_rekening'] ?? null,
            'aktif' => true,
        ]);

        // NFR-05: Catat Jejak Audit
        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $unitId,
            'aksi' => 'Tambah Data Pegawai',
            'objek_type' => 'Pegawai',
            'objek_id' => null,
            'nilai_sebelum' => null,
            'nilai_sesudah' => [
                'NIP' => $pegawai->NIP,
                'nama' => $pegawai->nama,
                'jenis' => $pegawai->jenis,
                'status_kepegawaian' => $pegawai->status_kepegawaian,
                'pangkat_golongan' => $pegawai->pangkat_golongan,
                'aktif' => true,
            ],
            'alasan' => 'Penambahan pegawai baru pada unit kerja',
            'dicatat_at' => now(),
        ]);

        $pegawai->load('unitKerja');

        return response()->json([
            'message' => 'Data pegawai berhasil ditambahkan.',
            'data' => $this->formatPegawai($pegawai),
        ], 201);
    }

    /**
     * FR-03 (L1): Ubah data identitas pegawai (tolak perubahan jabatan/grade langsung)
     */
    public function update(Request $request, string $nip): JsonResponse
    {
        // FR-03: Jabatan dan grade tidak dapat diubah dari fitur ini, melainkan harus melalui FR-04
        if ($request->filled('jabatan_id') || ($request->has('jabatan') && ! empty($request->input('jabatan'))) || ($request->has('grade') && ! empty($request->input('grade')))) {
            return response()->json([
                'message' => 'Jabatan dan grade tidak dapat diubah dari fitur Data Pegawai, melainkan harus melalui fitur Mengajukan Perubahan Jabatan/Grade (FR-04).',
                'errors' => [
                    'jabatan' => ['Jabatan dan grade tidak dapat diubah dari fitur ini, melainkan harus melalui FR-04.'],
                ],
            ], 422);
        }

        $pegawai = Pegawai::where('NIP', $nip)->firstOrFail();

        $user = $request->user();
        $roleUnit = $this->getKepegawaianRoleUnit($request);
        $unitId = $roleUnit?->unit_id ?? $user?->pegawai?->unit_id;

        if ($unitId && $pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pegawai ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        $validated = $request->validate([
            'nama' => ['sometimes', 'required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255', Rule::unique('pegawai', 'email')->ignore($pegawai->NIP, 'NIP')],
            'jenis' => ['sometimes', Rule::in(['Dosen', 'Tenaga Kependidikan', 'Tendik'])],
            'status_kepegawaian' => ['nullable', Rule::in(StatusKepegawaianService::DIIZINKAN)],
            'status' => ['nullable', Rule::in(StatusKepegawaianService::DIIZINKAN)],
            'pangkat_golongan' => ['nullable', 'string', 'max:100'],
            'golongan' => ['nullable', 'string', 'max:100'],
            'tmt' => ['nullable', 'date'],
            'tmt_status' => ['nullable', 'date'],
            'npwp' => ['nullable', 'string', 'max:50'],
            'no_rekening' => ['nullable', 'string', 'max:100'],
        ], [
            'email.unique' => 'Email institusi sudah digunakan oleh pegawai lain.',
        ]);

        $statusLama = $pegawai->status_kepegawaian;
        $nilaiSebelum = [
            'nama' => $pegawai->nama,
            'email' => $pegawai->email,
            'jenis' => $pegawai->jenis,
            'status_kepegawaian' => $pegawai->status_kepegawaian,
            'pangkat_golongan' => $pegawai->pangkat_golongan,
            'tmt' => $pegawai->tmt,
        ];

        if (isset($validated['nama'])) {
            $pegawai->nama = trim($validated['nama']);
        }
        if (array_key_exists('email', $validated)) {
            $pegawai->email = $validated['email'];
        }
        if (isset($validated['jenis'])) {
            $pegawai->jenis = $validated['jenis'];
        }
        if (isset($validated['status_kepegawaian']) || isset($validated['status'])) {
            $pegawai->status_kepegawaian = $validated['status_kepegawaian'] ?? $validated['status'];

            // Perubahan status (mis. CPNS → PNS) dicatat beserta TMT-nya; hak P1 per periode mengikuti
            // batas tanggal Pasal 16 ayat (4) (lihat StatusKepegawaianService::statusUntukPeriode).
            if (StatusKepegawaianService::kode($statusLama) !== StatusKepegawaianService::kode($pegawai->status_kepegawaian)) {
                RiwayatStatusKepegawaian::create([
                    'NIP' => $pegawai->NIP,
                    'status_lama' => $statusLama,
                    'status_baru' => $pegawai->status_kepegawaian,
                    'tmt' => $validated['tmt_status'] ?? now()->toDateString(),
                    'akun_id' => $user?->id,
                ]);
            }
        }
        if (isset($validated['pangkat_golongan']) || isset($validated['golongan'])) {
            $pegawai->pangkat_golongan = $validated['pangkat_golongan'] ?? $validated['golongan'];
        }
        if (array_key_exists('tmt', $validated)) {
            $pegawai->tmt = $validated['tmt'];
        }
        if (array_key_exists('npwp', $validated)) {
            $pegawai->npwp = $validated['npwp'];
        }
        if (array_key_exists('no_rekening', $validated)) {
            $pegawai->no_rekening = $validated['no_rekening'];
        }

        $pegawai->save();

        // NFR-05: Catat Jejak Audit
        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $pegawai->unit_id,
            'aksi' => 'Ubah Data Pegawai',
            'objek_type' => 'Pegawai',
            'objek_id' => null,
            'nilai_sebelum' => $nilaiSebelum,
            'nilai_sesudah' => [
                'NIP' => $pegawai->NIP,
                'nama' => $pegawai->nama,
                'email' => $pegawai->email,
                'jenis' => $pegawai->jenis,
                'status_kepegawaian' => $pegawai->status_kepegawaian,
                'pangkat_golongan' => $pegawai->pangkat_golongan,
                'tmt' => $pegawai->tmt,
            ],
            'alasan' => 'Pembaruan data identitas pegawai oleh Kepegawaian',
            'dicatat_at' => now(),
        ]);

        $pegawai->load('unitKerja');

        return response()->json([
            'message' => 'Perubahan identitas pegawai berhasil disimpan.',
            'data' => $this->formatPegawai($pegawai),
        ]);
    }

    /**
     * FR-03 (L1): Nonaktifkan pegawai (pegawai nonaktif tidak ikut dihitung pada P1)
     */
    public function nonaktifkan(Request $request, string $nip): JsonResponse
    {
        $pegawai = Pegawai::where('NIP', $nip)->firstOrFail();

        $user = $request->user();
        $roleUnit = $this->getKepegawaianRoleUnit($request);
        $unitId = $roleUnit?->unit_id ?? $user?->pegawai?->unit_id;

        if ($unitId && $pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pegawai ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        $validated = $request->validate([
            'alasan' => ['required', 'string', Rule::in(self::ALASAN_NONAKTIF)],
            'keterangan' => ['nullable', 'string', 'max:500'],
        ], [
            'alasan.required' => 'Alasan penonaktifan wajib dipilih.',
            'alasan.in' => 'Alasan penonaktifan harus salah satu dari: '.implode(', ', self::ALASAN_NONAKTIF).'. Pegawai tugas belajar tidak perlu dinonaktifkan.',
        ]);

        $alasan = $validated['alasan'];
        $ket = isset($validated['keterangan']) ? trim($validated['keterangan']) : '';
        $alasanLengkap = $ket !== '' ? "{$alasan} — {$ket}" : $alasan;

        $pegawai->aktif = false;
        $pegawai->alasan_nonaktif = $alasanLengkap;
        $pegawai->save();

        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $pegawai->unit_id,
            'aksi' => 'Nonaktifkan Pegawai',
            'objek_type' => 'Pegawai',
            'objek_id' => null,
            'nilai_sebelum' => ['NIP' => $pegawai->NIP, 'aktif' => true],
            'nilai_sesudah' => ['NIP' => $pegawai->NIP, 'aktif' => false, 'alasan_nonaktif' => $alasanLengkap],
            'alasan' => $alasanLengkap,
            'dicatat_at' => now(),
        ]);

        $pegawai->load('unitKerja');

        return response()->json([
            'message' => "Pegawai {$pegawai->nama} berhasil dinonaktifkan dan tidak akan diikutsertakan pada perhitungan P1.",
            'data' => $this->formatPegawai($pegawai),
        ]);
    }

    /**
     * FR-03 (L1): Aktifkan kembali pegawai
     */
    public function aktifkan(Request $request, string $nip): JsonResponse
    {
        $pegawai = Pegawai::where('NIP', $nip)->firstOrFail();

        $user = $request->user();
        $roleUnit = $this->getKepegawaianRoleUnit($request);
        $unitId = $roleUnit?->unit_id ?? $user?->pegawai?->unit_id;

        if ($unitId && $pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pegawai ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        $alasanLama = $pegawai->alasan_nonaktif;
        $pegawai->aktif = true;
        $pegawai->alasan_nonaktif = null;
        $pegawai->save();

        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $pegawai->unit_id,
            'aksi' => 'Aktifkan Pegawai',
            'objek_type' => 'Pegawai',
            'objek_id' => null,
            'nilai_sebelum' => ['NIP' => $pegawai->NIP, 'aktif' => false, 'alasan_nonaktif' => $alasanLama],
            'nilai_sesudah' => ['NIP' => $pegawai->NIP, 'aktif' => true, 'alasan_nonaktif' => null],
            'alasan' => 'Pegawai diaktifkan kembali oleh Kepegawaian',
            'dicatat_at' => now(),
        ]);

        $pegawai->load('unitKerja');

        return response()->json([
            'message' => "Pegawai {$pegawai->nama} berhasil diaktifkan kembali.",
            'data' => $this->formatPegawai($pegawai),
        ]);
    }

    /**
     * Update status kepegawaian dari aktif menjadi tugas belajar atau sebaliknya
     */
    public function updateStatusTugasBelajar(Request $request, string $nip): JsonResponse
    {
        if (
            $request->input('status_tugas_belajar') === 'tugas_belajar'
            && $request->filled('tgl_mulai_tubel')
            && $request->filled('tgl_selesai_tubel')
            && strtotime((string) $request->input('tgl_selesai_tubel')) <= strtotime((string) $request->input('tgl_mulai_tubel'))
        ) {
            return response()->json([
                'message' => 'Rentang tanggal tugas belajar tidak logis: Tanggal selesai harus setelah tanggal mulai (tidak boleh tanggal yang sama atau lebih awal).',
                'errors' => [
                    'tgl_selesai_tubel' => ['Tanggal selesai tugas belajar harus setelah tanggal mulai.'],
                ],
            ], 422);
        }

        $validated = $request->validate([
            'status_tugas_belajar' => 'required|in:aktif,tugas_belajar',
            'sk_tugas_belajar' => 'required_if:status_tugas_belajar,tugas_belajar|nullable|string|max:100',
            'tgl_mulai_tubel' => 'required_if:status_tugas_belajar,tugas_belajar|nullable|date',
            'tgl_selesai_tubel' => 'required_if:status_tugas_belajar,tugas_belajar|nullable|date|after:tgl_mulai_tubel',
        ], [
            'sk_tugas_belajar.required_if' => 'Nomor SK Tugas Belajar wajib diisi.',
            'tgl_mulai_tubel.required_if' => 'Tanggal mulai tugas belajar wajib diisi.',
            'tgl_selesai_tubel.required_if' => 'Tanggal selesai tugas belajar wajib diisi.',
            'tgl_selesai_tubel.after' => 'Tanggal selesai tugas belajar harus setelah tanggal mulai (tidak boleh tanggal yang sama atau lebih awal).',
        ]);

        $pegawai = Pegawai::where('NIP', $nip)->firstOrFail();

        $user = $request->user();
        $roleUnit = $this->getKepegawaianRoleUnit($request);
        $unitId = $roleUnit?->unit_id ?? $user?->pegawai?->unit_id;

        if ($unitId && $pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pegawai ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        $statusSebelum = $pegawai->status_tugas_belajar;

        $pegawai->status_tugas_belajar = $validated['status_tugas_belajar'];
        if ($validated['status_tugas_belajar'] === 'tugas_belajar') {
            $pegawai->sk_tugas_belajar = $validated['sk_tugas_belajar'] ?? $pegawai->sk_tugas_belajar;
            $pegawai->tgl_mulai_tubel = $validated['tgl_mulai_tubel'] ?? $pegawai->tgl_mulai_tubel;
            $pegawai->tgl_selesai_tubel = $validated['tgl_selesai_tubel'] ?? $pegawai->tgl_selesai_tubel;
        } else {
            $pegawai->sk_tugas_belajar = null;
            $pegawai->tgl_mulai_tubel = null;
            $pegawai->tgl_selesai_tubel = null;
        }

        $pegawai->save();

        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $pegawai->unit_id,
            'aksi' => 'Ubah Status Tugas Belajar',
            'objek_type' => 'Pegawai',
            'objek_id' => null,
            'nilai_sebelum' => ['NIP' => $pegawai->NIP, 'status_tugas_belajar' => $statusSebelum],
            'nilai_sesudah' => [
                'NIP' => $pegawai->NIP,
                'status_tugas_belajar' => $pegawai->status_tugas_belajar,
                'sk_tugas_belajar' => $pegawai->sk_tugas_belajar,
                'tgl_mulai_tubel' => $pegawai->tgl_mulai_tubel,
                'tgl_selesai_tubel' => $pegawai->tgl_selesai_tubel,
            ],
            'alasan' => 'Perubahan status tugas belajar pegawai',
            'dicatat_at' => now(),
        ]);

        $persenHak = StatusKepegawaianService::persenP1($pegawai);

        return response()->json([
            'message' => 'Status tugas belajar pegawai berhasil diperbarui.',
            'pegawai' => [
                'NIP' => $pegawai->NIP,
                'nama' => $pegawai->nama,
                'status_tugas_belajar' => $pegawai->status_tugas_belajar,
                'persen_hak_p1' => $persenHak,
                'sk_tugas_belajar' => $pegawai->sk_tugas_belajar,
                'tgl_mulai_tubel' => $pegawai->tgl_mulai_tubel,
                'tgl_selesai_tubel' => $pegawai->tgl_selesai_tubel,
            ],
        ]);
    }
}
