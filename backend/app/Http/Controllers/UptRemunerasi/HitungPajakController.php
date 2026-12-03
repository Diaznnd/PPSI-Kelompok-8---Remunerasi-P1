<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\Amprah;
use App\Models\AuditLog;
use App\Models\HasilPerhitungan;
use App\Models\PengajuanP1;
use App\Models\RiwayatStatus;
use App\Models\UnitKerja;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class HitungPajakController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    /**
     * Daftar pengajuan unit kerja untuk proses penghitungan pajak & penetapan P1 Netto
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $periodeParam = $request->query('periode');
        $isSemua = $periodeParam && strtolower(trim((string) $periodeParam)) === 'semua';
        $periode = $isSemua ? 'semua' : $this->normalizePeriode($periodeParam);

        $query = PengajuanP1::with(['unitKerja']);
        if (!$isSemua) {
            $query->where('periode', $periode);
        }

        $pengajuanList = $query
            ->latest('id')
            ->get()
            ->map(function ($p) {
                $hasilQuery = HasilPerhitungan::where('pengajuan_id', $p->id);
                $totalPegawai = (clone $hasilQuery)->count();
                $totalBruto = (float) $p->total_bruto;
                $totalPajak = (float) (clone $hasilQuery)->sum('pajak_pph21');
                $totalNetto = (float) (clone $hasilQuery)->sum('p1_netto');

                return [
                    'id' => (string) $p->id,
                    'nomor_pengajuan' => $p->nomor_pengajuan ?? ('P1-' . $p->id),
                    'unit_id' => $p->unit_id,
                    'unit' => $p->unitKerja?->nama ?? 'Unit',
                    'bendahara_nama' => $p->bendahara_nama ?? 'Bendahara Unit',
                    'periode' => $p->periode,
                    'status' => $p->status,
                    'total_pegawai' => $totalPegawai,
                    'total_bruto' => $totalBruto,
                    'total_pajak' => $totalPajak,
                    'total_netto' => $totalNetto > 0 ? $totalNetto : max(0, $totalBruto - $totalPajak),
                    'siap_dihitung' => in_array($p->status, ['diverifikasi', 'terverifikasi', 'diajukan']),
                    'sudah_ditetapkan' => in_array($p->status, ['disahkan', 'netto_ditetapkan', 'disetujui', 'selesai', 'amprah_tersedia']),
                ];
            });

        return response()->json([
            'success' => true,
            'periode' => $periode,
            'menunggu_hitung' => $pengajuanList->where('siap_dihitung', true)->count(),
            'sudah_ditetapkan' => $pengajuanList->where('sudah_ditetapkan', true)->count(),
            'data' => $pengajuanList->values(),
        ]);
    }

    /**
     * Rincian perhitungan pajak per pegawai untuk satu pengajuan unit kerja
     */
    public function detail(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $pengajuan = PengajuanP1::with('unitKerja')->findOrFail($id);

        $hasilList = HasilPerhitungan::with(['pegawai', 'usulanJabatan.jabatan.grade'])
            ->where('pengajuan_id', $pengajuan->id)
            ->get()
            ->map(function ($h) {
                $bruto = (float) $h->p1_setelah_potongan;
                $pangkatGol = (string) ($h->pegawai?->pangkat_golongan ?? '');

                // Hitung Pajak PPh 21 Berdasarkan Golongan (Tabel Potongan Pajak Page 2)
                $tarifPersen = 5;
                if (preg_match('/\bIV\/[a-e]\b/i', $pangkatGol) || str_contains($pangkatGol, 'IV/') || stripos($pangkatGol, 'Pembina') !== false) {
                    $tarifPersen = 15;
                } elseif (preg_match('/\bIII\/[a-d]\b/i', $pangkatGol) || str_contains($pangkatGol, 'III/') || stripos($pangkatGol, 'Penata') !== false) {
                    $tarifPersen = 5;
                } elseif (preg_match('/\bII\/[a-d]\b/i', $pangkatGol) || str_contains($pangkatGol, 'II/') || stripos($pangkatGol, 'Pengatur') !== false) {
                    $tarifPersen = 5;
                } elseif (preg_match('/\bI\/[a-d]\b/i', $pangkatGol) || str_contains($pangkatGol, 'I/') || stripos($pangkatGol, 'Juru') !== false) {
                    $tarifPersen = 0;
                }

                $pajak = (float) ($h->pajak_pph21 ?? round(($bruto * $tarifPersen) / 100));
                $netto = max(0, $bruto - $pajak);

                return [
                    'id' => $h->id,
                    'nip' => $h->NIP,
                    'nama' => $h->pegawai?->nama ?? $h->NIP,
                    'pangkat' => $h->pegawai?->pangkat_golongan ?? '-',
                    'npwp' => $h->pegawai?->npwp ?? '-',
                    'jabatan' => $h->usulanJabatan?->jabatan?->nama_jabatan ?? 'Pegawai',
                    'grade' => $h->usulanJabatan?->jabatan?->grade?->kode_grade ?? 'Grade 10',
                    'bruto' => $bruto,
                    'tarif_pajak' => $tarifPersen . '%',
                    'pajak' => $pajak,
                    'netto' => $netto,
                    'slip_terbit' => $h->slip_terbit_at !== null,
                    'status_hitung' => $h->pajak_pph21 !== null ? 'Dihitung' : 'Simulasi',
                ];
            });

        return response()->json([
            'pengajuan' => [
                'id' => $pengajuan->id,
                'nomor' => $pengajuan->nomor_pengajuan,
                'unit' => $pengajuan->unitKerja?->nama,
                'periode' => $pengajuan->periode,
                'status' => $pengajuan->status,
                'total_pegawai' => $hasilList->count(),
                'total_bruto' => (float) $pengajuan->total_bruto,
                'total_pajak' => $hasilList->sum('pajak'),
                'total_netto' => $hasilList->sum('netto'),
            ],
            'pegawai' => $hasilList,
        ]);
    }

    /**
     * Menetapkan P1 Netto resmi setelah pajak terhitung
     */
    public function tetapkanNetto(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'catatan' => 'nullable|string|max:500',
        ]);

        return DB::transaction(function () use ($id, $validated, $request) {
            $pengajuan = PengajuanP1::with('unitKerja')->findOrFail($id);
            $user = $request->user();

            $now = Carbon::now();
            $hasilList = HasilPerhitungan::with('pegawai')->where('pengajuan_id', $pengajuan->id)->get();

            $totalPajak = 0;
            $totalNetto = 0;

            foreach ($hasilList as $h) {
                $bruto = (float) $h->p1_setelah_potongan;
                $pangkatGol = (string) ($h->pegawai?->pangkat_golongan ?? '');

                // Hitung Pajak PPh 21 Berdasarkan Golongan (Tabel Potongan Pajak Page 2)
                $tarifPersen = 5;
                if (preg_match('/\bIV\/[a-e]\b/i', $pangkatGol) || str_contains($pangkatGol, 'IV/') || stripos($pangkatGol, 'Pembina') !== false) {
                    $tarifPersen = 15;
                } elseif (preg_match('/\bIII\/[a-d]\b/i', $pangkatGol) || str_contains($pangkatGol, 'III/') || stripos($pangkatGol, 'Penata') !== false) {
                    $tarifPersen = 5;
                } elseif (preg_match('/\bII\/[a-d]\b/i', $pangkatGol) || str_contains($pangkatGol, 'II/') || stripos($pangkatGol, 'Pengatur') !== false) {
                    $tarifPersen = 5;
                } elseif (preg_match('/\bI\/[a-d]\b/i', $pangkatGol) || str_contains($pangkatGol, 'I/') || stripos($pangkatGol, 'Juru') !== false) {
                    $tarifPersen = 0;
                }

                $pajak = round(($bruto * $tarifPersen) / 100);
                $netto = max(0, $bruto - $pajak);

                $h->pajak_pph21 = $pajak;
                $h->p1_netto = $netto;
                $h->tab_pajak = ['skema' => 'Golongan', 'tarif' => $tarifPersen . '%', 'golongan' => $pangkatGol, 'bruto' => $bruto];
                $h->slip_terbit_at = $now; // Penerbitan Slip P1 Netto otomatis saat disahkan
                $h->slip_file_path = 'slips/' . $pengajuan->periode . '_' . $h->NIP . '.pdf';
                $h->amprah_terbit_at = $now;
                $h->save();

                $totalPajak += $pajak;
                $totalNetto += $netto;
            }

            $statusSebelum = $pengajuan->status;
            // Status amprah_tersedia: pengesahan UPT sekaligus menerbitkan slip netto & amprah resmi
            $pengajuan->status = 'amprah_tersedia';
            $pengajuan->save();

            // Otomatis susun/perbarui dokumen Amprah untuk pengajuan unit ini
            $jenisList = $hasilList
                ->map(fn ($h) => $h->pegawai?->jenis_pegawai ?? $h->pegawai?->status_kepegawaian)
                ->filter()
                ->unique()
                ->values()
                ->all();
            $kelompokAmprah = count($jenisList) > 0 ? implode(' / ', $jenisList) : 'Semua Pegawai';

            $periodeClean = preg_replace('/[^0-9]/', '', (string) $pengajuan->periode) ?: $now->format('Ym');
            $nomorAmprah = 'AMP' . $periodeClean . str_pad((string) $pengajuan->id, 6, '0', STR_PAD_LEFT);

            $amprah = Amprah::updateOrCreate(
                ['pengajuan_id' => $pengajuan->id],
                [
                    'nomor_amprah' => $nomorAmprah,
                    'kelompok' => $kelompokAmprah,
                    'status' => 'terbit',
                    'total_remunerasi' => (float) ($pengajuan->total_remunerasi ?? $hasilList->sum('p1_gross')),
                    'total_pengurangan' => (float) ($pengajuan->total_pengurangan ?? $hasilList->sum('potongan_total')),
                    'total_bruto' => (float) $pengajuan->total_bruto,
                    'total_pajak' => $totalPajak,
                    'total_netto' => $totalNetto,
                    'jumlah_pegawai' => $hasilList->count(),
                    'tanggal_terbit' => $now,
                    'psk_nama' => $user->nama ?? 'Ketua UPT Remunerasi',
                    'psk_nip' => $user->NIP,
                    'bendahara_nama' => $pengajuan->bendahara_nama ?? 'Bendahara Unit',
                ]
            );

            // Catat riwayat status
            RiwayatStatus::create([
                'pengajuan_id' => $pengajuan->id,
                'NIP' => $user->NIP,
                'dari_status' => $statusSebelum,
                'ke_status' => 'amprah_tersedia',
                'catatan_alasan' => $validated['catatan'] ?? 'Pengesahan UPT selesai. Slip P1 Netto dan dokumen Amprah resmi otomatis diterbitkan.',
                'dicatat_at' => $now,
            ]);

            // Catat audit log
            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $pengajuan->unit_id,
                'aksi' => 'Pengesahan P1, Penerbitan Slip Netto & Amprah Otomatis',
                'objek_type' => 'PengajuanP1',
                'objek_id' => $pengajuan->id,
                'nilai_sebelum' => ['status' => $statusSebelum],
                'nilai_sesudah' => [
                    'status' => 'amprah_tersedia',
                    'total_pajak' => $totalPajak,
                    'total_netto' => $totalNetto,
                    'nomor_amprah' => $amprah->nomor_amprah,
                ],
                'alasan' => $validated['catatan'] ?? 'Approval bertingkat UPT Remunerasi',
                'dicatat_at' => $now,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Pengajuan P1 unit ' . $pengajuan->unitKerja?->nama . ' berhasil disahkan. Slip P1 Netto dan Amprah resmi otomatis diterbitkan.',
                'pengajuan' => [
                    'id' => $pengajuan->id,
                    'status' => $pengajuan->status,
                    'total_bruto' => (float) $pengajuan->total_bruto,
                    'total_pajak' => $totalPajak,
                    'total_netto' => $totalNetto,
                ],
                'amprah' => [
                    'id' => $amprah->id,
                    'nomor' => $amprah->nomor_amprah,
                    'status' => $amprah->status,
                ],
            ]);
        });
    }

    /**
     * Susun payload Lembar Verifikasi Resmi UPT dari data database
     */
    protected function buildLembarVerifikasiPayload(Request $request, string $id): array
    {
        $pengajuan = PengajuanP1::with(['unitKerja', 'hasilPerhitungan.pegawai', 'riwayatStatus'])->findOrFail($id);
        $user = $request->user();

        $hasil = $pengajuan->hasilPerhitungan;
        $totalPenerima = $hasil->count();
        $totalGross = (float) ($pengajuan->total_remunerasi ?? $hasil->sum('p1_gross'));
        $totalPotongan = (float) ($pengajuan->total_pengurangan ?? $hasil->sum('potongan_total'));
        $totalKotor = (float) ($pengajuan->total_bruto ?? $hasil->sum('p1_setelah_potongan'));
        $totalPajak = (float) $hasil->sum('pajak_pph21');
        $totalNetto = (float) $hasil->sum('p1_netto');

        // Tentukan kelompok pegawai secara dinamis dari data hasil perhitungan
        $jenisList = $hasil
            ->map(fn ($h) => $h->pegawai?->jenis_pegawai ?? $h->pegawai?->status_kepegawaian)
            ->filter()
            ->unique()
            ->values()
            ->all();
        $kelompok = count($jenisList) > 0 ? implode(' / ', $jenisList) : 'Pegawai Universitas Andalas';

        $namaKetua = $user->nama ?? 'Ketua UPT Remunerasi';
        $nipKetua = $user->NIP ?? '-';
        $jabatanKetua = 'Ketua UPT Remunerasi Universitas Andalas';

        $periodeStr = $this->formatPeriodeLabel((string) $pengajuan->periode);
        $tglVerif = Carbon::parse($pengajuan->disahkan_at ?? $pengajuan->updated_at ?? now())
            ->locale('id')
            ->translatedFormat('d F Y');

        $riwayatVerif = $pengajuan->riwayatStatus
            ->first(fn ($r) => in_array(strtolower((string) $r->ke_status), ['diverifikasi', 'terverifikasi']));

        return [
            'kop' => [
                'kementerian' => 'KEMENTERIAN PENDIDIKAN TINGGI, SAINS DAN TEKNOLOGI',
                'universitas' => 'UNIVERSITAS ANDALAS',
                'upt' => 'UPT REMUNERASI',
                'alamat' => 'Gedung Rektorat, Limau Manis Padang Kode Pos 25163',
                'kontak' => 'Telepon : 0751-71181,71175,71086,71087,71699 Faksimile : 0751-71085',
                'web_email' => 'Website: www.unand.ac.id  e-mail : sekretariatrektor@unand.ac.id',
            ],
            'judul' => 'LEMBAR VERIFIKASI',
            'pejabat' => [
                'nama' => $namaKetua,
                'nip' => $nipKetua,
                'jabatan' => $jabatanKetua,
            ],
            'pengajuan' => [
                'id' => $pengajuan->id,
                'nomor_pengajuan' => $pengajuan->nomor_pengajuan ?? ('P1-' . $pengajuan->id),
                'unit' => $pengajuan->unitKerja?->nama ?? 'Unit Kerja',
                'periode' => $periodeStr,
                'periode_kode' => $pengajuan->periode,
                'status' => $pengajuan->status,
                'jumlah_penerima' => $totalPenerima,
                'jumlah_kotor' => $totalKotor,
                'kelompok' => $kelompok,
            ],
            'ringkasan' => [
                'total_gross' => $totalGross,
                'total_potongan' => $totalPotongan,
                'total_bruto' => $totalKotor,
                'total_pajak' => $totalPajak,
                'total_netto' => $totalNetto > 0 ? $totalNetto : max(0, $totalKotor - $totalPajak),
                'bendahara' => $pengajuan->bendahara_nama ?? 'Bendahara Unit',
                'verifikator' => $riwayatVerif?->NIP ?? '-',
                'tanggal_diajukan' => $pengajuan->diajukan_at
                    ? Carbon::parse($pengajuan->diajukan_at)->locale('id')->translatedFormat('d F Y, H.i') . ' WIB'
                    : '-',
                'tanggal_disahkan' => $pengajuan->disahkan_at
                    ? Carbon::parse($pengajuan->disahkan_at)->locale('id')->translatedFormat('d F Y, H.i') . ' WIB'
                    : '-',
            ],
            'titimangsa' => [
                'tempat' => 'Padang',
                'tanggal' => $tglVerif,
            ],
        ];
    }

    /**
     * Data Lembar Verifikasi Resmi UPT (Format Page 1 PDF)
     */
    public function lembarVerifikasi(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        return response()->json([
            'status' => 'success',
            'data' => $this->buildLembarVerifikasiPayload($request, $id),
        ]);
    }

    /**
     * Export Lembar Verifikasi Resmi UPT sebagai Real PDF (hanya surat)
     */
    public function exportLembarVerifikasiPdf(Request $request, string $id): Response
    {
        $this->authorizeUpt($request);

        $payload = $this->buildLembarVerifikasiPayload($request, $id);

        $logoBase64 = null;
        $logoPng = public_path('LOGO UNAND.png');
        $logoSvg = base_path('../frontend/public/LOGO UNAND.svg');
        if (file_exists($logoPng)) {
            $logoBase64 = 'data:image/png;base64,' . base64_encode(file_get_contents($logoPng));
        } elseif (file_exists($logoSvg)) {
            $logoBase64 = 'data:image/svg+xml;base64,' . base64_encode(file_get_contents($logoSvg));
        }

        $pdf = Pdf::loadView('pdf.lembar-verifikasi', [
            'kop' => $payload['kop'],
            'pejabat' => $payload['pejabat'],
            'pengajuan' => $payload['pengajuan'],
            'titimangsa' => $payload['titimangsa'],
            'logoBase64' => $logoBase64,
        ])->setPaper('a4', 'portrait');

        $nomor = preg_replace('/[^A-Za-z0-9\-_]/', '_', (string) ($payload['pengajuan']['nomor_pengajuan'] ?? $id));
        return $pdf->download("Lembar-Verifikasi-{$nomor}.pdf");
    }
}
