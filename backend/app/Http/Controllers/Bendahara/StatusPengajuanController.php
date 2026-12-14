<?php

namespace App\Http\Controllers\Bendahara;

use App\Http\Controllers\Controller;
use App\Models\PengajuanP1;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use App\Services\PengaturanDokumenService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;

class StatusPengajuanController extends Controller
{
    protected function getBendaharaUnit($user): ?UnitKerja
    {
        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'bendahara')
            ->where('aktif', true)
            ->first();

        if (! $roleUnit || ! $roleUnit->unit_id) {
            return null;
        }

        return UnitKerja::find($roleUnit->unit_id);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $unit = $this->getBendaharaUnit($user);

        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $daftarPengajuan = PengajuanP1::where('unit_id', $unit->id)
            ->with(['riwayatStatus' => fn ($q) => $q->latest('id'), 'riwayatStatus.pegawai'])
            ->orderByDesc('periode')
            ->get();

        $result = $daftarPengajuan->map(function ($p) {
            $dikembalikan = $p->status === 'dikembalikan';
            $done = 0;

            if ($p->status === 'draft') {
                $done = 2;
            } elseif ($p->status === 'diajukan') {
                $done = 2;
            } elseif ($p->status === 'diverifikasi' || $p->status === 'terverifikasi') {
                $done = 3;
            } elseif (in_array($p->status, ['disetujui', 'selesai', 'disahkan', 'amprah_tersedia'])) {
                $done = 4;
            }

            $riwayatFormatted = $p->riwayatStatus->map(function ($r, $idx) use ($p) {
                $keputusan = 'Diajukan';
                if (in_array($r->ke_status, ['disetujui', 'selesai', 'disahkan', 'amprah_tersedia'])) {
                    $keputusan = 'Disahkan & Amprah Terbit';
                } elseif ($r->ke_status === 'dikembalikan') {
                    $keputusan = 'Dikembalikan';
                } elseif (in_array($r->ke_status, ['diverifikasi', 'terverifikasi'])) {
                    $keputusan = 'Diverifikasi';
                }

                return [
                    'ke' => $p->pengajuan_ke ?? ($idx + 1),
                    'diajukan' => $p->diajukan_at?->translatedFormat('d F Y, H.i') ?? '-',
                    'keputusan' => $keputusan,
                    'tglKeputusan' => $r->dicatat_at?->translatedFormat('d F Y, H.i') ?? '-',
                    'catatan' => $r->catatan_alasan ?? 'Data telah diverifikasi sesuai ketentuan.',
                    'pelaku_peran' => match (true) {
                        in_array($r->ke_status, ['disetujui', 'selesai', 'disahkan', 'amprah_tersedia'], true) => 'UPT Remunerasi',
                        in_array($r->ke_status, ['dikembalikan', 'diverifikasi', 'terverifikasi'], true) => 'Verifikator',
                        default => 'Bendahara Unit',
                    },
                    'oleh' => $r->pegawai?->nama,
                    'waktu_keputusan' => $r->dicatat_at?->format('Y-m-d H:i:s'),
                ];
            });

            return [
                'id' => $p->id,
                'periode' => $this->formatPeriodeLabel((string) $p->periode),
                'periode_kode' => $p->periode,
                'nomor_pengajuan' => $p->nomor_pengajuan,
                'status' => $p->status,
                'done' => $done,
                'dikembalikan' => $dikembalikan,
                'total_remunerasi' => (float) $p->total_remunerasi,
                'total_pengurangan' => (float) $p->total_pengurangan,
                'total_bruto' => (float) $p->total_bruto,
                'riwayat' => $riwayatFormatted,
            ];
        });

        return response()->json([
            'unit' => [
                'id' => $unit->id,
                'nama' => $unit->nama,
            ],
            'daftar_periode' => $daftarPengajuan->pluck('periode')->unique()->values(),
            'data' => $result,
        ]);
    }

    protected function buildLembarVerifikasiPayload(UnitKerja $unit, string $id): ?array
    {
        $pengajuan = PengajuanP1::with(['unitKerja', 'hasilPerhitungan.pegawai', 'riwayatStatus'])
            ->where('id', $id)
            ->where('unit_id', $unit->id)
            ->first();

        if (! $pengajuan) {
            return null;
        }

        $hasil = $pengajuan->hasilPerhitungan;
        $totalPenerima = $hasil->count();
        $totalGross = (float) ($pengajuan->total_remunerasi ?? $hasil->sum('p1_gross'));
        $totalPotongan = (float) ($pengajuan->total_pengurangan ?? $hasil->sum('potongan_total'));
        $totalKotor = (float) ($pengajuan->total_bruto ?? $hasil->sum('p1_setelah_potongan'));

        $jenisList = $hasil
            ->map(fn ($h) => $h->pegawai?->jenis_pegawai ?? $h->pegawai?->status_kepegawaian)
            ->filter()
            ->unique()
            ->values()
            ->all();
        $kelompok = count($jenisList) > 0 ? implode(' / ', $jenisList) : 'Pegawai Universitas Andalas';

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
            'pejabat' => PengaturanDokumenService::kepalaUpt(),
            'pengajuan' => [
                'id' => $pengajuan->id,
                'nomor_pengajuan' => $pengajuan->nomor_pengajuan ?? ('P1-'.$pengajuan->id),
                'unit' => $pengajuan->unitKerja?->nama ?? $unit->nama,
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
                'bendahara' => $pengajuan->bendahara_nama ?? 'Bendahara Unit',
                'verifikator' => $riwayatVerif?->NIP ?? '-',
                'tanggal_diajukan' => $pengajuan->diajukan_at
                    ? Carbon::parse($pengajuan->diajukan_at)->locale('id')->translatedFormat('d F Y, H.i').' WIB'
                    : '-',
                'tanggal_disahkan' => $pengajuan->disahkan_at
                    ? Carbon::parse($pengajuan->disahkan_at)->locale('id')->translatedFormat('d F Y, H.i').' WIB'
                    : '-',
            ],
            'titimangsa' => [
                'tempat' => PengaturanDokumenService::kotaTandaTangan(),
                'tanggal' => $tglVerif,
            ],
            'approval' => PengaturanDokumenService::approvalPengajuan($pengajuan),
        ];
    }

    public function lembarVerifikasi(Request $request, string $id): JsonResponse
    {
        $unit = $this->getBendaharaUnit($request->user());
        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $payload = $this->buildLembarVerifikasiPayload($unit, $id);
        if (! $payload) {
            return response()->json(['message' => 'Pengajuan P1 tidak ditemukan pada unit Anda.'], 404);
        }

        return response()->json([
            'status' => 'success',
            'data' => $payload,
        ]);
    }

    public function exportLembarVerifikasiPdf(Request $request, string $id): Response|JsonResponse
    {
        $unit = $this->getBendaharaUnit($request->user());
        if (! $unit) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $payload = $this->buildLembarVerifikasiPayload($unit, $id);
        if (! $payload) {
            return response()->json(['message' => 'Pengajuan P1 tidak ditemukan pada unit Anda.'], 404);
        }

        $logoBase64 = null;
        $logoPng = public_path('LOGO UNAND.png');
        $logoSvg = base_path('../frontend/public/LOGO UNAND.svg');
        if (file_exists($logoPng)) {
            $logoBase64 = 'data:image/png;base64,'.base64_encode(file_get_contents($logoPng));
        } elseif (file_exists($logoSvg)) {
            $logoBase64 = 'data:image/svg+xml;base64,'.base64_encode(file_get_contents($logoSvg));
        }

        $pdf = Pdf::loadView('pdf.lembar-verifikasi', [
            'kop' => $payload['kop'],
            'pejabat' => $payload['pejabat'],
            'pengajuan' => $payload['pengajuan'],
            'titimangsa' => $payload['titimangsa'],
            'approval' => $payload['approval'] ?? null,
            'logoBase64' => $logoBase64,
        ])->setPaper('a4', 'portrait');

        $nomor = preg_replace('/[^A-Za-z0-9\-_]/', '_', (string) ($payload['pengajuan']['nomor_pengajuan'] ?? $id));

        return $pdf->download("Lembar-Verifikasi-{$nomor}.pdf");
    }
}
