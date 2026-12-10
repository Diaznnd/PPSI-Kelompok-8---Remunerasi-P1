<?php

namespace App\Http\Controllers\Kepegawaian;

use App\Http\Controllers\Controller;
use App\Models\HukumanDisiplin;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;

/**
 * KHUSUS LOKAL: membuat/menghapus data uji alur hukuman disiplin (persetujuan PJ, penurunan jabatan, pengingat pemulihan).
 * Semua data uji ditandai nomor SK berawalan "UJI-HUKDIS-". Rute hanya didaftarkan saat APP_ENV=local.
 */
class HukumanDisiplinUjiController extends Controller
{
    public const PREFIX_SK = 'UJI-HUKDIS-';

    protected function pastikanLokal(): void
    {
        abort_unless(app()->environment(['local', 'testing']), 404);
    }

    protected function unitKepegawaian(Request $request): ?int
    {
        $user = $request->user();
        $unitId = RoleUnit::where('role_id', $user?->id)
            ->where('peran', 'kepegawaian')
            ->where('aktif', true)
            ->value('unit_id') ?? $user?->pegawai?->unit_id;

        return $unitId ? (int) $unitId : null;
    }

    /**
     * Buat 5 skenario hukdis pada pegawai aktif di unit Kepegawaian yang sedang login.
     */
    public function generate(Request $request): JsonResponse
    {
        $this->pastikanLokal();
        $unitId = $this->unitKepegawaian($request);
        if (! $unitId) {
            return response()->json(['message' => 'Akun Kepegawaian belum terhubung ke unit kerja.'], 422);
        }

        // Pegawai aktif yang belum punya hukdis berjalan (menunggu/disetujui)
        $pegawai = Pegawai::with(['jabatan.grade', 'jabatanStruktural.grade', 'jabatanFungsional.grade', 'usulanJabatanTerakhir.jabatan.grade'])
            ->where('unit_id', $unitId)
            ->where('aktif', true)
            ->whereDoesntHave('hukumanDisiplin', fn ($q) => $q->whereIn('status', [HukumanDisiplin::STATUS_MENUNGGU, HukumanDisiplin::STATUS_DISETUJUI]))
            ->orderBy('nama')
            ->get();

        if ($pegawai->count() < 2) {
            return response()->json(['message' => 'Minimal 2 pegawai aktif tanpa hukdis berjalan diperlukan di unit ini. Hapus data uji lama terlebih dahulu.'], 422);
        }

        $jabatanSemua = Jabatan::with('grade')->get();
        $bulanIni = now()->startOfMonth();
        $terpakai = collect();
        $dibuat = [];
        $dilewati = [];

        $ambil = function (?callable $syarat = null) use ($pegawai, &$terpakai): ?Pegawai {
            $p = $pegawai->first(fn (Pegawai $x) => ! $terpakai->contains($x->NIP) && (! $syarat || $syarat($x)));
            if ($p) {
                $terpakai->push($p->NIP);
            }

            return $p;
        };
        $tujuanUntuk = function (Pegawai $p, bool $pelaksana) use ($jabatanSemua): ?Jabatan {
            $nilaiAsal = (float) ($p->jabatanP1Tertinggi()?->grade?->nilai ?? 0);

            return $this->opsiTujuan($jabatanSemua, $nilaiAsal, $pelaksana)->first();
        };

        // B & D butuh pegawai yang punya jabatan lebih rendah: pilih lebih dulu
        $pegawaiTurun = $ambil(fn (Pegawai $p) => $tujuanUntuk($p, false) !== null);
        $pegawaiBebas = $ambil(fn (Pegawai $p) => $tujuanUntuk($p, true) !== null);

        $skenario = [
            [
                'label' => 'Sedang — menunggu persetujuan PJ (berlaku bulan depan)',
                'pegawai' => $ambil(),
                'data' => [
                    'tingkat' => 'sedang',
                    'jenis' => 'Pemotongan tunjangan kinerja/P1 sebesar 25% selama 6 bulan',
                    'tanggal_mulai' => $bulanIni->copy()->addMonth(),
                    'tanggal_berakhir' => $bulanIni->copy()->addMonths(7)->subDay(),
                    'status' => HukumanDisiplin::STATUS_MENUNGGU,
                ],
            ],
            [
                'label' => 'Berat turun jabatan — menunggu persetujuan PJ',
                'pegawai' => $pegawaiTurun,
                'pelaksana' => false,
                'data' => [
                    'tingkat' => 'berat',
                    'jenis' => 'Penurunan jabatan setingkat lebih rendah selama 12 bulan',
                    'tanggal_mulai' => $bulanIni->copy()->addMonth(),
                    'tanggal_berakhir' => $bulanIni->copy()->addMonths(13)->subDay(),
                    'status' => HukumanDisiplin::STATUS_MENUNGGU,
                ],
            ],
            [
                'label' => 'Sedang — disetujui & aktif (memotong P1 periode berjalan)',
                'pegawai' => $ambil(),
                'data' => [
                    'tingkat' => 'sedang',
                    'jenis' => 'Pemotongan tunjangan kinerja/P1 sebesar 25% selama 6 bulan',
                    'tanggal_mulai' => $bulanIni->copy()->subMonths(2),
                    'tanggal_berakhir' => $bulanIni->copy()->addMonths(4)->subDay(),
                    'status' => HukumanDisiplin::STATUS_DISETUJUI,
                ],
            ],
            [
                'label' => 'Berat pembebasan jabatan — disetujui & sudah berakhir (memicu pengingat tinjau jabatan)',
                'pegawai' => $pegawaiBebas,
                'pelaksana' => true,
                'data' => [
                    'tingkat' => 'berat',
                    'jenis' => 'Pembebasan dari jabatannya menjadi jabatan pelaksana selama 12 bulan',
                    'tanggal_mulai' => $bulanIni->copy()->subMonths(13),
                    'tanggal_berakhir' => $bulanIni->copy()->subDay(),
                    'status' => HukumanDisiplin::STATUS_DISETUJUI,
                ],
            ],
            [
                'label' => 'Ringan — ditolak PJ (uji alur revisi)',
                'pegawai' => $ambil(),
                'data' => [
                    'tingkat' => 'ringan',
                    'jenis' => 'Teguran tertulis',
                    'tanggal_mulai' => $bulanIni->copy()->addMonth(),
                    'tanggal_berakhir' => null,
                    'status' => HukumanDisiplin::STATUS_DITOLAK,
                    'catatan_keputusan' => '[Data uji] Nomor SK pada form tidak sesuai dengan berkas SK terlampir.',
                ],
            ],
        ];

        foreach ($skenario as $i => $s) {
            /** @var Pegawai|null $p */
            $p = $s['pegawai'];
            if (! $p) {
                $dilewati[] = $s['label'].' (tidak ada pegawai yang memenuhi syarat)';

                continue;
            }

            $jabatan = [];
            if (array_key_exists('pelaksana', $s)) {
                $jabatan = [
                    'jabatan_asal_id' => $p->jabatanP1Tertinggi()?->id,
                    'jabatan_tujuan_id' => $tujuanUntuk($p, $s['pelaksana'])?->id,
                ];
            }

            $diputuskan = $s['data']['status'] !== HukumanDisiplin::STATUS_MENUNGGU;
            $hukuman = HukumanDisiplin::create($s['data'] + $jabatan + $this->skUji($i + 1) + [
                'NIP' => $p->NIP,
                'akun_id' => $request->user()?->id,
                'nomor_sk' => self::PREFIX_SK.now()->format('ymdHis').'-'.($i + 1),
                'uraian' => '[Data uji lokal] '.$s['label'],
                'diputuskan_at' => $diputuskan ? now() : null,
                'diputuskan_oleh_nip' => $diputuskan ? 'UJI' : null,
            ]);

            $dibuat[] = ['id' => $hukuman->id, 'pegawai' => $p->nama, 'skenario' => $s['label']];
        }

        // Jalankan pengingat agar skenario "sudah berakhir" langsung mengirim notifikasi
        Artisan::call('hukdis:ingatkan-pemulihan');

        return response()->json([
            'message' => count($dibuat).' data uji hukuman disiplin dibuat.',
            'dibuat' => $dibuat,
            'dilewati' => $dilewati,
        ], 201);
    }

    /**
     * Hapus seluruh data uji (nomor SK berawalan UJI-HUKDIS-) di unit ini beserta berkas SK-nya.
     */
    public function hapus(Request $request): JsonResponse
    {
        $this->pastikanLokal();
        $unitId = $this->unitKepegawaian($request);

        $daftar = HukumanDisiplin::where('nomor_sk', 'like', self::PREFIX_SK.'%')
            ->when($unitId, fn ($q) => $q->whereHas('pegawai', fn ($p) => $p->where('unit_id', $unitId)))
            ->get();

        foreach ($daftar as $hukuman) {
            if ($hukuman->sk_path) {
                Storage::disk('local')->delete($hukuman->sk_path);
            }
            $hukuman->delete();
        }

        return response()->json(['message' => "{$daftar->count()} data uji hukuman disiplin dihapus."]);
    }

    /**
     * @param  Collection<int, Jabatan>  $jabatan
     * @return Collection<int, Jabatan>
     */
    protected function opsiTujuan(Collection $jabatan, float $nilaiAsal, bool $pelaksana): Collection
    {
        if ($nilaiAsal <= 0) {
            return collect();
        }

        return $jabatan
            ->filter(fn (Jabatan $j) => (float) ($j->grade?->nilai ?? 0) > 0 && (float) $j->grade->nilai < $nilaiAsal)
            ->filter(fn (Jabatan $j) => ! $pelaksana || in_array($j->kategori, HukumanDisiplin::KATEGORI_PELAKSANA, true))
            ->sortByDesc(fn (Jabatan $j) => (float) $j->grade->nilai)
            ->values();
    }

    /**
     * Berkas SK tiruan (PDF satu halaman) agar alur buka SK bisa diuji.
     *
     * @return array{sk_path: string, sk_nama: string}
     */
    protected function skUji(int $nomor): array
    {
        $teks = "SK UJI HUKUMAN DISIPLIN #{$nomor} - DATA UJI LOKAL";
        $isi = "BT /F1 14 Tf 60 760 Td ({$teks}) Tj ET";
        $pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
            ."2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
            ."3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n"
            .'4 0 obj<</Length '.strlen($isi).">>stream\n{$isi}\nendstream endobj\n"
            ."5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF";

        $path = 'hukuman-disiplin/uji-'.now()->format('YmdHis')."-{$nomor}.pdf";
        Storage::disk('local')->put($path, $pdf);

        return ['sk_path' => $path, 'sk_nama' => "SK-Uji-Hukdis-{$nomor}.pdf"];
    }
}
