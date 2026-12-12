<?php

namespace App\Http\Controllers\PjUnit;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Kepegawaian\HukumanDisiplinController as KepegawaianHukumanDisiplinController;
use App\Models\Akun;
use App\Models\AuditLog;
use App\Models\HukumanDisiplin;
use App\Models\Jabatan;
use App\Models\ParameterRemunerasi;
use App\Models\RoleUnit;
use App\Services\NotifikasiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Persetujuan hukuman disiplin oleh Penanggung Jawab Unit.
 * Hukuman baru berdampak pada P1 setelah disetujui di sini.
 */
class HukumanDisiplinController extends Controller
{
    protected function unitPj(Request $request): ?int
    {
        /** @var Akun|null $user */
        $user = $request->user();
        if (! $user) {
            return null;
        }

        $unitId = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'penanggung_jawab')
            ->where('aktif', true)
            ->value('unit_id') ?? $user->pegawai?->unit_id;

        return $unitId ? (int) $unitId : null;
    }

    protected function hukumanUnit(Request $request, string $id): HukumanDisiplin|JsonResponse
    {
        $unitId = $this->unitPj($request);
        if (! $unitId) {
            return response()->json(['message' => 'Anda tidak memiliki akses sebagai PJ Unit.'], 403);
        }

        $hukuman = HukumanDisiplin::with(['pegawai', 'pemutus', 'jabatanAsal.grade', 'jabatanTujuan.grade'])->find((int) $id);
        if (! $hukuman || (int) $hukuman->pegawai?->unit_id !== $unitId) {
            return response()->json(['message' => 'Data hukuman disiplin tidak ditemukan di unit Anda.'], 404);
        }

        return $hukuman;
    }

    /**
     * @return array<string, mixed>
     */
    protected function format(HukumanDisiplin $h): array
    {
        return [
            'id' => $h->id,
            'kode' => sprintf('HKD-%s-%03d', $h->tanggal_mulai?->format('Y') ?? now()->format('Y'), $h->id),
            'nip' => $h->NIP,
            'nama' => $h->pegawai?->nama ?? $h->NIP,
            'tingkat' => ucfirst(strtolower((string) $h->tingkat)),
            'jenis' => $h->jenis,
            'nomor_sk' => $h->nomor_sk,
            'mulai' => $h->tanggal_mulai?->format('Y-m-d'),
            'berakhir' => $h->tanggal_berakhir?->format('Y-m-d'),
            'uraian' => $h->uraian,
            'potongan_p1' => $h->persenPotongan(['ringan' => 0, 'sedang' => 25, 'berat' => 100]),
            'perubahan_jabatan' => $h->isPerubahanJabatan(),
            'jabatan_asal' => $h->jabatanAsal ? ['nama' => $h->jabatanAsal->nama_jabatan, 'grade' => $h->jabatanAsal->grade?->kode_grade] : null,
            'jabatan_tujuan' => $h->jabatanTujuan ? ['nama' => $h->jabatanTujuan->nama_jabatan, 'grade' => $h->jabatanTujuan->grade?->kode_grade] : null,
            'status' => $h->status,
            'ada_sk' => (bool) $h->sk_path,
            'sk_nama' => $h->sk_nama,
            'diajukan_at' => $h->updated_at?->locale('id')->translatedFormat('j F Y, H.i'),
            'diputuskan_at' => $h->diputuskan_at?->locale('id')->translatedFormat('j F Y, H.i'),
            'diputuskan_oleh_nama' => $h->pemutus?->nama,
            'catatan_keputusan' => $h->catatan_keputusan,
            'alasan_pembatalan' => $h->alasan_pembatalan,
        ];
    }

    public function index(Request $request): JsonResponse
    {
        $unitId = $this->unitPj($request);
        if (! $unitId) {
            return response()->json(['message' => 'Anda tidak memiliki akses sebagai PJ Unit.'], 403);
        }

        $items = HukumanDisiplin::with(['pegawai', 'pemutus', 'jabatanAsal.grade', 'jabatanTujuan.grade'])
            ->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unitId))
            ->orderByRaw('CASE WHEN status = ? THEN 0 ELSE 1 END', [HukumanDisiplin::STATUS_MENUNGGU])
            ->orderByDesc('updated_at')
            ->get();

        return response()->json([
            'data' => $items->map(fn (HukumanDisiplin $h) => $this->format($h))->values(),
            'statistik' => [
                'menunggu' => $items->where('status', HukumanDisiplin::STATUS_MENUNGGU)->count(),
                'disetujui' => $items->where('status', HukumanDisiplin::STATUS_DISETUJUI)->count(),
                'ditolak' => $items->where('status', HukumanDisiplin::STATUS_DITOLAK)->count(),
            ],
        ]);
    }

    /**
     * Detail satu hukuman: data pegawai, periode P1 terdampak, estimasi dampak nominal, riwayat proses, dan riwayat hukuman pegawai.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $hukuman = $this->hukumanUnit($request, $id);
        if ($hukuman instanceof JsonResponse) {
            return $hukuman;
        }

        $pegawai = $hukuman->pegawai;
        $pegawai?->loadMissing('unitKerja');
        $jabatanSaatIni = $pegawai?->jabatanP1Tertinggi();

        $riwayatProses = AuditLog::with('pegawai')
            ->where('objek_type', 'HukumanDisiplin')
            ->where('objek_id', $hukuman->id)
            ->orderBy('dicatat_at')
            ->orderBy('id')
            ->get()
            ->map(fn (AuditLog $log) => [
                'aksi' => $log->aksi,
                'oleh' => $log->pegawai?->nama ?? ($log->NIP ?: 'Sistem'),
                'waktu' => ($log->dicatat_at ?? $log->created_at)?->locale('id')->translatedFormat('j F Y, H.i'),
                'catatan' => $log->alasan,
            ]);

        $hukumanLain = HukumanDisiplin::where('NIP', $hukuman->NIP)
            ->whereKeyNot($hukuman->id)
            ->orderByDesc('tanggal_mulai')
            ->get()
            ->map(fn (HukumanDisiplin $h) => [
                'id' => $h->id,
                'tingkat' => ucfirst(strtolower((string) $h->tingkat)),
                'jenis' => $h->jenis,
                'nomor_sk' => $h->nomor_sk,
                'mulai' => $h->tanggal_mulai?->format('Y-m-d'),
                'berakhir' => $h->tanggal_berakhir?->format('Y-m-d'),
                'status' => $h->status,
            ]);

        return response()->json([
            'data' => $this->format($hukuman) + [
                'pegawai' => [
                    'nip' => $pegawai?->NIP,
                    'nama' => $pegawai?->nama,
                    'jenis' => $pegawai?->jenis,
                    'status_kepegawaian' => $pegawai?->status_kepegawaian,
                    'unit' => $pegawai?->unitKerja?->nama,
                    'jabatan' => $jabatanSaatIni?->nama_jabatan,
                    'grade' => $jabatanSaatIni?->grade?->kode_grade,
                ],
                'dicatat_at' => $hukuman->created_at?->locale('id')->translatedFormat('j F Y, H.i'),
                'periode_terdampak' => $this->periodeTerdampak($hukuman),
                'estimasi' => $this->estimasiDampak($hukuman, $hukuman->jabatanAsal ?? $jabatanSaatIni),
                'riwayat_proses' => $riwayatProses,
                'hukuman_lain' => $hukumanLain,
            ],
        ]);
    }

    /**
     * Periode pembayaran P1 yang terdampak: bulan yang tanggal 1-nya masih dalam masa hukuman.
     *
     * @return array{daftar: list<string>, jumlah: int|null, keterangan: string}
     */
    protected function periodeTerdampak(HukumanDisiplin $h): array
    {
        if (! $h->tanggal_mulai) {
            return ['daftar' => [], 'jumlah' => 0, 'keterangan' => 'Tanggal mulai belum diisi.'];
        }

        $awal = $h->tanggal_mulai->copy()->day === 1 ? $h->tanggal_mulai->copy() : $h->tanggal_mulai->copy()->addMonthNoOverflow()->startOfMonth();
        $label = fn (Carbon $c) => $c->locale('id')->translatedFormat('F Y');

        if (! $h->tanggal_berakhir) {
            return ['daftar' => [$label($awal)], 'jumlah' => null, 'keterangan' => "Mulai periode {$label($awal)} dan seterusnya."];
        }

        $daftar = [];
        for ($c = $awal->copy(); $c->lte($h->tanggal_berakhir); $c->addMonthNoOverflow()) {
            $daftar[] = $label($c);
        }

        return [
            'daftar' => $daftar,
            'jumlah' => count($daftar),
            'keterangan' => $daftar ? count($daftar).' periode P1 (bulan absensi).' : 'Tidak ada periode P1 yang terdampak.',
        ];
    }

    /**
     * Estimasi dampak per periode terhadap P1 Gross (sebelum potongan kehadiran & lainnya).
     *
     * @return array{p1_gross_asal: float, p1_gross_tujuan: float|null, pengurangan_per_periode: float, keterangan: string}|null
     */
    protected function estimasiDampak(HukumanDisiplin $h, ?Jabatan $asal): ?array
    {
        $param = ParameterRemunerasi::pluck('nilai', 'kode');
        $pir = (float) ($param['PIR'] ?? 3000);
        $persenP1 = (float) ($param['PERSEN_P1'] ?? 40);
        $gross = function (?Jabatan $j) use ($pir, $persenP1): float {
            $nilai = (float) ($j?->grade?->nilai ?? 0);
            $nilaiJabatan = $nilai >= 50000 ? $nilai : $nilai * $pir;

            return round($nilaiJabatan * $persenP1 / 100);
        };

        $grossAsal = $gross($asal);
        if ($grossAsal <= 0) {
            return null;
        }

        if ($h->isPerubahanJabatan()) {
            $grossTujuan = $gross($h->jabatanTujuan);

            return [
                'p1_gross_asal' => $grossAsal,
                'p1_gross_tujuan' => $grossTujuan,
                'pengurangan_per_periode' => max(0, $grossAsal - $grossTujuan),
                'keterangan' => 'Selisih P1 Gross jabatan asal dan jabatan selama hukuman.',
            ];
        }

        $persen = $h->persenPotongan([
            'ringan' => (float) ($param['POTONGAN_HUKDIS_RINGAN'] ?? 0),
            'sedang' => (float) ($param['POTONGAN_HUKDIS_SEDANG'] ?? 25),
            'berat' => (float) ($param['POTONGAN_HUKDIS_BERAT'] ?? 100),
        ]);

        return [
            'p1_gross_asal' => $grossAsal,
            'p1_gross_tujuan' => null,
            'pengurangan_per_periode' => round($grossAsal * $persen / 100),
            'keterangan' => "Potongan {$persen}% dari P1 Gross.",
        ];
    }

    public function sk(Request $request, string $id): StreamedResponse|JsonResponse
    {
        $hukuman = $this->hukumanUnit($request, $id);

        return $hukuman instanceof JsonResponse ? $hukuman : KepegawaianHukumanDisiplinController::unduhSk($hukuman);
    }

    public function setujui(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate(['catatan' => ['nullable', 'string', 'max:1000']]);

        return $this->putuskan($request, $id, HukumanDisiplin::STATUS_DISETUJUI, $validated['catatan'] ?? null);
    }

    public function tolak(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'alasan' => ['required', 'string', 'min:10', 'max:1000'],
        ], [
            'alasan.required' => 'Alasan penolakan wajib diisi.',
            'alasan.min' => 'Alasan penolakan minimal 10 karakter.',
        ]);

        return $this->putuskan($request, $id, HukumanDisiplin::STATUS_DITOLAK, $validated['alasan']);
    }

    protected function putuskan(Request $request, string $id, string $statusBaru, ?string $catatan): JsonResponse
    {
        $hukuman = $this->hukumanUnit($request, $id);
        if ($hukuman instanceof JsonResponse) {
            return $hukuman;
        }

        if ($hukuman->status !== HukumanDisiplin::STATUS_MENUNGGU) {
            return response()->json(['message' => 'Hukuman disiplin ini tidak sedang menunggu persetujuan.'], 422);
        }

        /** @var Akun $user */
        $user = $request->user();
        $disetujui = $statusBaru === HukumanDisiplin::STATUS_DISETUJUI;

        DB::transaction(function () use ($hukuman, $user, $statusBaru, $catatan, $disetujui) {
            $hukuman->update([
                'status' => $statusBaru,
                'diputuskan_oleh_nip' => $user->NIP,
                'diputuskan_at' => now(),
                'catatan_keputusan' => $catatan ? trim($catatan) : null,
            ]);

            AuditLog::create([
                'NIP' => $user->NIP,
                'unit_id' => $hukuman->pegawai?->unit_id,
                'aksi' => $disetujui ? 'Setujui Hukuman Disiplin' : 'Tolak Hukuman Disiplin',
                'objek_type' => 'HukumanDisiplin',
                'objek_id' => $hukuman->id,
                'nilai_sebelum' => ['status' => HukumanDisiplin::STATUS_MENUNGGU],
                'nilai_sesudah' => ['status' => $statusBaru, 'NIP' => $hukuman->NIP, 'nomor_sk' => $hukuman->nomor_sk],
                'alasan' => $catatan ? trim($catatan) : 'Hukuman disiplin disetujui PJ Unit',
                'dicatat_at' => now(),
            ]);
        });

        NotifikasiService::kirimKeRole(
            'kepegawaian',
            (int) $hukuman->pegawai?->unit_id,
            $disetujui ? 'Hukuman Disiplin Disetujui' : 'Hukuman Disiplin Ditolak',
            $disetujui
                ? "Hukuman disiplin {$hukuman->nomor_sk} atas {$hukuman->pegawai?->nama} disetujui PJ Unit dan berlaku dalam perhitungan P1."
                : "Hukuman disiplin {$hukuman->nomor_sk} atas {$hukuman->pegawai?->nama} ditolak PJ Unit: {$catatan}"
        );
        if ($disetujui) {
            NotifikasiService::kirimKePegawai(
                $hukuman->NIP,
                'Hukuman Disiplin Berlaku',
                "Hukuman disiplin ({$hukuman->jenis}, SK {$hukuman->nomor_sk}) atas nama Anda telah disahkan PJ Unit dan diperhitungkan dalam P1 selama masa berlakunya."
            );
        }

        return response()->json([
            'message' => $disetujui
                ? 'Hukuman disiplin disetujui dan akan diperhitungkan pada P1 periode berlakunya.'
                : 'Hukuman disiplin ditolak dan dikembalikan ke Kepegawaian.',
            'data' => $this->format($hukuman->refresh()->load(['pegawai', 'jabatanAsal.grade', 'jabatanTujuan.grade'])),
        ]);
    }
}
