<?php

namespace App\Http\Controllers\Kepegawaian;

use App\Http\Controllers\Controller;
use App\Models\Akun;
use App\Models\AuditLog;
use App\Models\HukumanDisiplin;
use App\Models\Jabatan;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use App\Services\NotifikasiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class HukumanDisiplinController extends Controller
{
    protected function getKepegawaianUnitId(Request $request): ?int
    {
        /** @var Akun|null $user */
        $user = $request->user();
        if (! $user) {
            return null;
        }

        $roleUnit = RoleUnit::where('role_id', $user->id)
            ->where('peran', 'kepegawaian')
            ->where('aktif', true)
            ->first();

        return $roleUnit?->unit_id ?? $user->pegawai?->unit_id;
    }

    protected function formatHukuman(HukumanDisiplin $h): array
    {
        $mulai = $h->tanggal_mulai ? Carbon::parse($h->tanggal_mulai)->format('Y-m-d') : '';
        $berakhir = $h->tanggal_berakhir ? Carbon::parse($h->tanggal_berakhir)->format('Y-m-d') : '';
        $hariIni = now()->format('Y-m-d');

        $statusPersetujuan = $h->status ?: HukumanDisiplin::STATUS_MENUNGGU;
        $status = match ($statusPersetujuan) {
            HukumanDisiplin::STATUS_MENUNGGU => 'Menunggu persetujuan',
            HukumanDisiplin::STATUS_DITOLAK => 'Ditolak',
            HukumanDisiplin::STATUS_DIBATALKAN => 'Dibatalkan',
            default => 'Aktif',
        };
        if ($status === 'Aktif') {
            if ($mulai && $hariIni < $mulai) {
                $status = 'Akan berlaku';
            } elseif ($berakhir && $hariIni > $berakhir) {
                $status = 'Berakhir';
            }
        }

        $tingkatFormatted = ucfirst(strtolower($h->tingkat ?? 'ringan'));
        if (! in_array($tingkatFormatted, ['Ringan', 'Sedang', 'Berat'], true)) {
            $tingkatFormatted = 'Ringan';
        }

        $tahun = $h->tanggal_mulai ? Carbon::parse($h->tanggal_mulai)->format('Y') : now()->format('Y');
        $kode = sprintf('HKD-%s-%03d', $tahun, $h->id);

        return [
            'id' => $kode,
            'raw_id' => $h->id,
            'NIP' => $h->NIP,
            'nip' => $h->NIP,
            'nama' => $h->pegawai?->nama ?? '-',
            'tingkat' => $tingkatFormatted,
            'potongan_p1' => $h->persenPotongan(['ringan' => 0, 'sedang' => 25, 'berat' => 100]),
            'perubahan_jabatan' => $h->isPerubahanJabatan(),
            'jenis' => $h->jenis ?? ($tingkatFormatted === 'Sedang'
                ? 'Pemotongan tunjangan kinerja 25% selama 6 bulan'
                : ($tingkatFormatted === 'Berat' ? 'Pembebasan dari jabatan / Pemberhentian' : 'Teguran tertulis')),
            'sk' => $h->nomor_sk ?? '-',
            'nomor_sk' => $h->nomor_sk ?? '-',
            'mulai' => $mulai,
            'berakhir' => $berakhir,
            'tanggal_mulai' => $mulai,
            'tanggal_berakhir' => $berakhir,
            'uraian' => $h->uraian ?? '',
            'status' => $status,
            'status_persetujuan' => $statusPersetujuan,
            'bisa_diubah' => in_array($statusPersetujuan, [HukumanDisiplin::STATUS_MENUNGGU, HukumanDisiplin::STATUS_DITOLAK], true),
            'bisa_dibatalkan' => in_array($statusPersetujuan, [HukumanDisiplin::STATUS_MENUNGGU, HukumanDisiplin::STATUS_DISETUJUI], true),
            'sk_nama' => $h->sk_nama,
            'ada_sk' => (bool) $h->sk_path,
            'diputuskan_oleh' => $h->diputuskan_oleh_nip,
            'diputuskan_at' => $h->diputuskan_at?->locale('id')->translatedFormat('j F Y, H.i'),
            'diputuskan_oleh_nama' => $h->pemutus?->nama,
            'catatan_keputusan' => $h->catatan_keputusan,
            'dibatalkan_at' => $h->dibatalkan_at?->locale('id')->translatedFormat('j F Y, H.i'),
            'alasan_pembatalan' => $h->alasan_pembatalan,
            'jabatan_asal' => $this->ringkasJabatan($h->jabatanAsal),
            'jabatan_tujuan' => $this->ringkasJabatan($h->jabatanTujuan),
            'jabatan_tujuan_id' => $h->jabatan_tujuan_id,
            'perlu_tinjau_pemulihan' => $h->status === HukumanDisiplin::STATUS_DISETUJUI
                && $h->jabatan_tujuan_id
                && $h->tanggal_berakhir
                && $h->tanggal_berakhir->lt(now()->startOfDay())
                && ! $h->pemulihan_ditinjau_at,
            'pemulihan_ditinjau_at' => $h->pemulihan_ditinjau_at?->locale('id')->translatedFormat('j F Y, H.i'),
            'catatan_pemulihan' => $h->catatan_pemulihan,
        ];
    }

    /**
     * @return array{id: int, nama: string, grade: ?string, nilai: float}|null
     */
    protected function ringkasJabatan(?Jabatan $jabatan): ?array
    {
        return $jabatan ? [
            'id' => $jabatan->id,
            'nama' => $jabatan->nama_jabatan,
            'grade' => $jabatan->grade?->kode_grade,
            'nilai' => (float) ($jabatan->grade?->nilai ?? 0),
        ] : null;
    }

    /**
     * Tentukan jabatan asal & tujuan untuk hukdis penurunan/pembebasan jabatan.
     *
     * @return array{jabatan_asal_id: ?int, jabatan_tujuan_id: ?int}|JsonResponse
     */
    protected function jabatanHukuman(Pegawai $pegawai, string $tingkat, ?string $jenis, mixed $jabatanTujuanId): array|JsonResponse
    {
        $hukuman = new HukumanDisiplin(['tingkat' => strtolower($tingkat), 'jenis' => $jenis]);
        if (! $hukuman->isPerubahanJabatan()) {
            return ['jabatan_asal_id' => null, 'jabatan_tujuan_id' => null];
        }

        $asal = $pegawai->jabatanP1Tertinggi();
        $tujuan = $jabatanTujuanId ? Jabatan::with('grade')->find((int) $jabatanTujuanId) : null;
        $galat = $hukuman->galatJabatanTujuan($tujuan, $asal);
        if ($galat) {
            return response()->json(['message' => $galat, 'errors' => ['jabatan_tujuan_id' => [$galat]]], 422);
        }

        return ['jabatan_asal_id' => $asal?->id, 'jabatan_tujuan_id' => $tujuan->id];
    }

    /**
     * Tandai jabatan pegawai sudah ditinjau setelah masa hukuman penurunan/pembebasan jabatan berakhir.
     */
    public function tinjauPemulihan(Request $request, string $id): JsonResponse
    {
        $hukuman = HukumanDisiplin::with(['pegawai', 'pemutus', 'jabatanAsal.grade', 'jabatanTujuan.grade'])->findOrFail($this->idNumerik($id));
        $unitId = $this->getKepegawaianUnitId($request);
        if ($unitId && $hukuman->pegawai?->unit_id !== $unitId) {
            return response()->json(['message' => 'Akses ditolak: Data hukuman ini bukan berasal dari unit kerja Anda.'], 403);
        }

        $validated = $request->validate(['catatan' => ['nullable', 'string', 'max:1000']]);

        if (! HukumanDisiplin::query()->perluTinjauPemulihan()->whereKey($hukuman->id)->exists()) {
            return response()->json(['message' => 'Hukuman ini tidak memerlukan peninjauan jabatan.'], 422);
        }

        /** @var Akun|null $user */
        $user = $request->user();
        $hukuman->update([
            'pemulihan_ditinjau_at' => now(),
            'pemulihan_ditinjau_oleh_nip' => $user?->NIP,
            'catatan_pemulihan' => isset($validated['catatan']) ? trim($validated['catatan']) : null,
        ]);

        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $hukuman->pegawai?->unit_id ?? $unitId,
            'aksi' => 'Tinjau Jabatan Pasca Hukuman Disiplin',
            'objek_type' => 'HukumanDisiplin',
            'objek_id' => $hukuman->id,
            'nilai_sebelum' => ['jabatan_selama_hukuman' => $hukuman->jabatanTujuan?->nama_jabatan],
            'nilai_sesudah' => ['jabatan_master' => $hukuman->pegawai?->jabatanP1Tertinggi()?->nama_jabatan],
            'alasan' => $hukuman->catatan_pemulihan ?? 'Jabatan pegawai telah ditinjau setelah masa hukuman berakhir',
            'dicatat_at' => now(),
        ]);

        return response()->json([
            'message' => 'Peninjauan jabatan pasca hukuman dicatat.',
            'data' => $this->formatHukuman($hukuman->refresh()),
        ]);
    }

    /**
     * Simpan berkas SK hukuman (PDF/JPG/PNG) ke disk privat.
     *
     * @return array{sk_path: string, sk_nama: string}
     */
    public static function simpanSk(UploadedFile $file): array
    {
        $nama = $file->getClientOriginalName();
        $ext = $file->getClientOriginalExtension() ?: 'pdf';
        $base = Str::slug(pathinfo($nama, PATHINFO_FILENAME)) ?: 'sk-hukdis';

        return [
            'sk_path' => $file->storeAs('hukuman-disiplin', now()->format('YmdHis').'_'.Str::limit($base, 60, '').'.'.$ext, 'local'),
            'sk_nama' => $nama,
        ];
    }

    /**
     * Unduh berkas SK hukuman disiplin (hanya unit sendiri).
     */
    public function sk(Request $request, string $id): StreamedResponse|JsonResponse
    {
        $hukuman = HukumanDisiplin::with(['pegawai', 'pemutus', 'jabatanAsal.grade', 'jabatanTujuan.grade'])->findOrFail($this->idNumerik($id));
        $unitId = $this->getKepegawaianUnitId($request);
        if ($unitId && $hukuman->pegawai?->unit_id !== $unitId) {
            return response()->json(['message' => 'Akses ditolak: Data hukuman ini bukan berasal dari unit kerja Anda.'], 403);
        }

        return self::unduhSk($hukuman);
    }

    public static function unduhSk(HukumanDisiplin $hukuman): StreamedResponse|JsonResponse
    {
        if (! $hukuman->sk_path || ! Storage::disk('local')->exists($hukuman->sk_path)) {
            return response()->json(['message' => 'Berkas SK hukuman tidak ditemukan.'], 404);
        }

        return Storage::disk('local')->response($hukuman->sk_path, $hukuman->sk_nama ?: basename($hukuman->sk_path));
    }

    protected function idNumerik(string $id): int
    {
        return is_numeric($id) ? (int) $id : (int) preg_replace('/^HKD-\d{4}-0*/', '', $id);
    }

    /**
     * Batalkan hukuman (salah input / dicabut). Data tetap tersimpan sebagai riwayat; tidak mengubah P1 yang sudah dihitung.
     */
    public function batalkan(Request $request, string $id): JsonResponse
    {
        $hukuman = HukumanDisiplin::with(['pegawai', 'pemutus', 'jabatanAsal.grade', 'jabatanTujuan.grade'])->findOrFail($this->idNumerik($id));
        $unitId = $this->getKepegawaianUnitId($request);
        if ($unitId && $hukuman->pegawai?->unit_id !== $unitId) {
            return response()->json(['message' => 'Akses ditolak: Data hukuman ini bukan berasal dari unit kerja Anda.'], 403);
        }

        $validated = $request->validate([
            'alasan' => ['required', 'string', 'min:10', 'max:1000'],
        ], [
            'alasan.required' => 'Alasan pembatalan wajib diisi.',
            'alasan.min' => 'Alasan pembatalan minimal 10 karakter.',
        ]);

        if (! in_array($hukuman->status, [HukumanDisiplin::STATUS_MENUNGGU, HukumanDisiplin::STATUS_DISETUJUI], true)) {
            return response()->json(['message' => 'Hukuman dengan status ini tidak dapat dibatalkan.'], 422);
        }

        /** @var Akun|null $user */
        $user = $request->user();
        $statusSebelum = $hukuman->status;
        $hukuman->update([
            'status' => HukumanDisiplin::STATUS_DIBATALKAN,
            'dibatalkan_oleh_nip' => $user?->NIP,
            'dibatalkan_at' => now(),
            'alasan_pembatalan' => trim($validated['alasan']),
        ]);

        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $hukuman->pegawai?->unit_id ?? $unitId,
            'aksi' => 'Batalkan Hukuman Disiplin',
            'objek_type' => 'HukumanDisiplin',
            'objek_id' => $hukuman->id,
            'nilai_sebelum' => ['status' => $statusSebelum, 'NIP' => $hukuman->NIP, 'nomor_sk' => $hukuman->nomor_sk],
            'nilai_sesudah' => ['status' => HukumanDisiplin::STATUS_DIBATALKAN],
            'alasan' => trim($validated['alasan']),
            'dicatat_at' => now(),
        ]);

        if ($statusSebelum === HukumanDisiplin::STATUS_DISETUJUI && $hukuman->pegawai?->unit_id) {
            NotifikasiService::kirimKeRole(
                'pj_unit',
                (int) $hukuman->pegawai->unit_id,
                'Hukuman Disiplin Dibatalkan',
                "Hukuman disiplin {$hukuman->nomor_sk} atas {$hukuman->pegawai->nama} dibatalkan Kepegawaian: ".trim($validated['alasan'])
            );
        }

        return response()->json([
            'message' => 'Hukuman disiplin dibatalkan. Riwayat tetap tersimpan.',
            'data' => $this->formatHukuman($hukuman->refresh()->load('pegawai')),
        ]);
    }

    /**
     * FR-06 (L2): Daftar catatan hukuman disiplin pegawai pada unit kerja
     */
    public function index(Request $request): JsonResponse
    {
        $unitId = $this->getKepegawaianUnitId($request);

        $query = HukumanDisiplin::with(['pegawai', 'pemutus', 'jabatanAsal.grade', 'jabatanTujuan.grade']);

        if ($unitId) {
            $query->whereHas('pegawai', fn ($q) => $q->where('unit_id', $unitId));
        }

        if ($request->filled('q')) {
            $q = $request->query('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('NIP', 'like', "%{$q}%")
                    ->orWhere('nomor_sk', 'like', "%{$q}%")
                    ->orWhere('jenis', 'like', "%{$q}%")
                    ->orWhereHas('pegawai', fn ($pq) => $pq->where('nama', 'like', "%{$q}%"));
            });
        }

        if ($request->filled('tingkat') && $request->query('tingkat') !== 'semua') {
            $query->whereRaw('LOWER(tingkat) = ?', [strtolower($request->query('tingkat'))]);
        }

        $items = $query->orderByDesc('tanggal_mulai')->orderByDesc('id')->get()
            ->map(fn ($h) => $this->formatHukuman($h));

        if ($request->filled('status') && $request->query('status') !== 'semua') {
            $statusFilter = $request->query('status');
            $items = $items->filter(fn ($item) => strtolower($item['status']) === strtolower($statusFilter))->values();
        }

        return response()->json([
            'total' => $items->count(),
            'statistik' => [
                'aktif' => $items->where('status', 'Aktif')->count(),
                'akan_berlaku' => $items->where('status', 'Akan berlaku')->count(),
                'berakhir' => $items->where('status', 'Berakhir')->count(),
            ],
            'data' => $items,
        ]);
    }

    /**
     * FR-06 (L2): Tambah catatan hukuman disiplin baru dengan validasi logis rentang tanggal
     */
    public function store(Request $request): JsonResponse
    {
        $nip = trim((string) ($request->input('NIP') ?? $request->input('nip') ?? ''));
        $mulai = $request->input('tanggal_mulai') ?? $request->input('mulai');
        $berakhir = $request->input('tanggal_berakhir') ?? $request->input('tanggal_selesai') ?? $request->input('berakhir');
        $nomorSk = trim((string) ($request->input('nomor_sk') ?? $request->input('sk') ?? ''));
        $tingkatLower = strtolower((string) $request->input('tingkat', ''));
        $jenisText = strtolower((string) $request->input('jenis', ''));
        $bolehTanpaTanggalBerakhir = $tingkatLower === 'ringan' || str_contains($jenisText, 'pemberhentian');

        $request->merge([
            'NIP' => $nip,
            'tanggal_mulai' => $mulai,
            'tanggal_berakhir' => $berakhir ?: null,
            'nomor_sk' => $nomorSk,
        ]);

        // Validasi eksplisit rentang tanggal tidak logis: tidak boleh lebih awal ATAU di tanggal yang sama (FR-06)
        if ($mulai && $berakhir && strtotime($berakhir) <= strtotime($mulai)) {
            return response()->json([
                'message' => 'Rentang tanggal tidak logis: Tanggal berakhir harus setelah tanggal mulai (tidak boleh tanggal yang sama atau lebih awal) (FR-06).',
                'errors' => [
                    'tanggal_berakhir' => ['Tanggal berakhir harus setelah tanggal mulai (tidak boleh berada pada tanggal yang sama atau lebih awal).'],
                ],
            ], 422);
        }

        $validated = $request->validate([
            'NIP' => ['required', 'string', 'exists:pegawai,NIP'],
            'tingkat' => ['required', 'string', function ($attr, $val, $fail) {
                if (! in_array(strtolower($val), ['ringan', 'sedang', 'berat'], true)) {
                    $fail('Tingkat hukuman harus Ringan, Sedang, atau Berat.');
                }
            }],
            'jenis' => ['nullable', 'string', 'max:255'],
            'nomor_sk' => ['required', 'string', 'max:150'],
            'tanggal_mulai' => ['required', 'date'],
            'tanggal_berakhir' => $bolehTanpaTanggalBerakhir
                ? ['nullable', 'date', 'after:tanggal_mulai']
                : ['required', 'date', 'after:tanggal_mulai'],
            'uraian' => ['nullable', 'string', 'max:2000'],
            'sk' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120'],
            'jabatan_tujuan_id' => ['nullable', 'integer', 'exists:jabatan,id'],
        ], [
            'sk.required' => 'Berkas SK hukuman disiplin wajib diunggah.',
            'sk.mimes' => 'Berkas SK harus berupa PDF, JPG, atau PNG.',
            'sk.max' => 'Ukuran berkas SK maksimal 5 MB.',
            'NIP.required' => 'Pegawai wajib dipilih.',
            'NIP.exists' => 'NIP pegawai tidak ditemukan.',
            'nomor_sk.required' => 'Nomor SK hukuman wajib diisi.',
            'tanggal_mulai.required' => 'Tanggal mulai wajib diisi.',
            'tanggal_berakhir.required' => 'Tanggal berakhir wajib diisi untuk hukuman berjangka waktu.',
            'tanggal_berakhir.after' => 'Rentang tanggal tidak logis: Tanggal berakhir harus setelah tanggal mulai (tidak boleh tanggal yang sama atau lebih awal).',
        ]);

        $pegawai = Pegawai::where('NIP', $validated['NIP'])->firstOrFail();
        $unitId = $this->getKepegawaianUnitId($request);

        if ($unitId && $pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Pegawai ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        if (! $pegawai->aktif) {
            return response()->json([
                'message' => 'Tidak dapat mencatat hukuman disiplin baru untuk pegawai yang berstatus nonaktif.',
                'errors' => [
                    'NIP' => ['Pegawai berstatus nonaktif.'],
                ],
            ], 422);
        }

        $jabatanHukuman = $this->jabatanHukuman($pegawai, $validated['tingkat'], $validated['jenis'] ?? null, $validated['jabatan_tujuan_id'] ?? null);
        if ($jabatanHukuman instanceof JsonResponse) {
            return $jabatanHukuman;
        }

        // Cek duplikasi nomor SK pada pegawai yang sama
        if (HukumanDisiplin::where('NIP', $pegawai->NIP)->where('nomor_sk', $validated['nomor_sk'])->exists()) {
            return response()->json([
                'message' => 'Nomor SK hukuman disiplin tersebut sudah pernah dicatat untuk pegawai ini.',
                'errors' => [
                    'nomor_sk' => ['Nomor SK hukuman disiplin sudah terdaftar untuk pegawai ini.'],
                ],
            ], 422);
        }

        /** @var Akun|null $user */
        $user = $request->user();
        $tingkatDb = strtolower($validated['tingkat']);

        $hukuman = HukumanDisiplin::create(self::simpanSk($request->file('sk')) + $jabatanHukuman + [
            'status' => HukumanDisiplin::STATUS_MENUNGGU,
            'NIP' => $validated['NIP'],
            'akun_id' => $user?->id,
            'tingkat' => $tingkatDb,
            'jenis' => $validated['jenis'] ?? ($tingkatDb === 'sedang'
                ? 'Pemotongan tunjangan kinerja 25% selama 6 bulan'
                : ($tingkatDb === 'berat' ? 'Pembebasan dari jabatan / Pemberhentian' : 'Teguran tertulis')),
            'nomor_sk' => $validated['nomor_sk'],
            'tanggal_mulai' => $validated['tanggal_mulai'],
            'tanggal_berakhir' => $validated['tanggal_berakhir'],
            'uraian' => isset($validated['uraian']) ? trim($validated['uraian']) : null,
        ]);

        $hukuman->load('pegawai');

        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $pegawai->unit_id,
            'aksi' => 'Catat Hukuman Disiplin',
            'objek_type' => 'HukumanDisiplin',
            'objek_id' => $hukuman->id,
            'nilai_sebelum' => null,
            'nilai_sesudah' => [
                'NIP' => $hukuman->NIP,
                'tingkat' => $hukuman->tingkat,
                'jenis' => $hukuman->jenis,
                'nomor_sk' => $hukuman->nomor_sk,
                'tanggal_mulai' => $validated['tanggal_mulai'],
                'tanggal_berakhir' => $validated['tanggal_berakhir'],
            ],
            'alasan' => $hukuman->uraian ?? 'Pencatatan hukuman disiplin pegawai',
            'dicatat_at' => now(),
        ]);

        NotifikasiService::kirimKeRole(
            'pj_unit',
            (int) $pegawai->unit_id,
            'Persetujuan Hukuman Disiplin',
            "Kepegawaian mencatat hukuman disiplin {$hukuman->nomor_sk} ({$hukuman->jenis}) atas {$pegawai->nama}. Mohon ditinjau dan disetujui."
        );

        return response()->json([
            'message' => 'Hukuman disiplin tersimpan dan diajukan ke PJ Unit untuk persetujuan.',
            'data' => $this->formatHukuman($hukuman),
        ], 201);
    }

    /**
     * FR-06 (L2): Ubah catatan hukuman disiplin dengan validasi logis rentang tanggal
     */
    public function update(Request $request, string $id): JsonResponse
    {
        $hukuman = HukumanDisiplin::with(['pegawai', 'pemutus', 'jabatanAsal.grade', 'jabatanTujuan.grade'])->findOrFail($this->idNumerik($id));

        $unitId = $this->getKepegawaianUnitId($request);
        if ($unitId && $hukuman->pegawai && $hukuman->pegawai->unit_id !== $unitId) {
            return response()->json([
                'message' => 'Akses ditolak: Data hukuman ini bukan berasal dari unit kerja Anda.',
            ], 403);
        }

        if (! in_array($hukuman->status, [HukumanDisiplin::STATUS_MENUNGGU, HukumanDisiplin::STATUS_DITOLAK], true)) {
            return response()->json([
                'message' => 'Hukuman yang sudah disetujui PJ Unit atau dibatalkan tidak dapat diubah. Batalkan lalu catat ulang bila ada kesalahan.',
            ], 422);
        }

        $mulai = $request->input('tanggal_mulai') ?? $request->input('mulai') ?? $hukuman->tanggal_mulai?->format('Y-m-d');
        $berakhir = $request->has('tanggal_berakhir') || $request->has('tanggal_selesai') || $request->has('berakhir')
            ? ($request->input('tanggal_berakhir') ?? $request->input('tanggal_selesai') ?? $request->input('berakhir'))
            : $hukuman->tanggal_berakhir?->format('Y-m-d');
        $nomorSk = $request->input('nomor_sk') ?? $request->input('sk') ?? $hukuman->nomor_sk;
        $tingkatLower = strtolower((string) ($request->input('tingkat') ?? $hukuman->tingkat ?? ''));
        $jenisText = strtolower((string) ($request->input('jenis') ?? $hukuman->jenis ?? ''));
        $bolehTanpaTanggalBerakhir = $tingkatLower === 'ringan' || str_contains($jenisText, 'pemberhentian');

        $request->merge([
            'tanggal_mulai' => $mulai,
            'tanggal_berakhir' => $berakhir ?: null,
            'nomor_sk' => $nomorSk,
        ]);

        // Validasi eksplisit: tanggal berakhir wajib setelah tanggal mulai (tidak boleh sama atau lebih awal)
        if ($mulai && $berakhir && strtotime($berakhir) <= strtotime($mulai)) {
            return response()->json([
                'message' => 'Rentang tanggal tidak logis: Tanggal berakhir harus setelah tanggal mulai (tidak boleh tanggal yang sama atau lebih awal) (FR-06).',
                'errors' => [
                    'tanggal_berakhir' => ['Tanggal berakhir harus setelah tanggal mulai (tidak boleh berada pada tanggal yang sama atau lebih awal).'],
                ],
            ], 422);
        }

        $validated = $request->validate([
            'tingkat' => ['sometimes', 'required', 'string', function ($attr, $val, $fail) {
                if (! in_array(strtolower($val), ['ringan', 'sedang', 'berat'], true)) {
                    $fail('Tingkat hukuman harus Ringan, Sedang, atau Berat.');
                }
            }],
            'jenis' => ['nullable', 'string', 'max:255'],
            'nomor_sk' => ['sometimes', 'required', 'string', 'max:150'],
            'tanggal_mulai' => ['required', 'date'],
            'tanggal_berakhir' => $bolehTanpaTanggalBerakhir
                ? ['nullable', 'date', 'after:tanggal_mulai']
                : ['required', 'date', 'after:tanggal_mulai'],
            'uraian' => ['nullable', 'string', 'max:2000'],
            'sk' => [$hukuman->sk_path ? 'nullable' : 'required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120'],
            'jabatan_tujuan_id' => ['nullable', 'integer', 'exists:jabatan,id'],
        ], [
            'sk.required' => 'Berkas SK hukuman disiplin wajib diunggah.',
            'sk.mimes' => 'Berkas SK harus berupa PDF, JPG, atau PNG.',
            'sk.max' => 'Ukuran berkas SK maksimal 5 MB.',
            'tanggal_berakhir.after' => 'Rentang tanggal tidak logis: Tanggal berakhir harus setelah tanggal mulai (tidak boleh tanggal yang sama atau lebih awal).',
        ]);

        if (isset($validated['nomor_sk'])) {
            $dupSk = HukumanDisiplin::where('NIP', $hukuman->NIP)
                ->where('nomor_sk', trim($validated['nomor_sk']))
                ->where('id', '!=', $hukuman->id)
                ->exists();
            if ($dupSk) {
                return response()->json([
                    'message' => 'Nomor SK hukuman disiplin tersebut sudah pernah dicatat untuk pegawai ini.',
                    'errors' => [
                        'nomor_sk' => ['Nomor SK hukuman disiplin sudah terdaftar untuk pegawai ini.'],
                    ],
                ], 422);
            }
        }

        $nilaiSebelum = [
            'tingkat' => $hukuman->tingkat,
            'jenis' => $hukuman->jenis,
            'nomor_sk' => $hukuman->nomor_sk,
            'tanggal_mulai' => $hukuman->tanggal_mulai?->format('Y-m-d'),
            'tanggal_berakhir' => $hukuman->tanggal_berakhir?->format('Y-m-d'),
            'uraian' => $hukuman->uraian,
        ];

        if (isset($validated['tingkat'])) {
            $hukuman->tingkat = strtolower($validated['tingkat']);
        }
        if (array_key_exists('jenis', $validated)) {
            $hukuman->jenis = $validated['jenis'];
        }
        if (isset($validated['nomor_sk'])) {
            $hukuman->nomor_sk = trim($validated['nomor_sk']);
        }
        $hukuman->tanggal_mulai = $validated['tanggal_mulai'];
        $hukuman->tanggal_berakhir = $validated['tanggal_berakhir'];
        if (array_key_exists('uraian', $validated)) {
            $hukuman->uraian = $validated['uraian'] ? trim($validated['uraian']) : null;
        }

        $jabatanHukuman = $this->jabatanHukuman(
            $hukuman->pegawai,
            $hukuman->tingkat,
            $hukuman->jenis,
            $validated['jabatan_tujuan_id'] ?? ($request->has('jabatan_tujuan_id') ? null : $hukuman->jabatan_tujuan_id),
        );
        if ($jabatanHukuman instanceof JsonResponse) {
            return $jabatanHukuman;
        }
        $hukuman->fill($jabatanHukuman);

        if ($request->hasFile('sk')) {
            $lama = $hukuman->sk_path;
            $hukuman->fill(self::simpanSk($request->file('sk')));
            if ($lama) {
                Storage::disk('local')->delete($lama);
            }
        }

        // Revisi (termasuk setelah ditolak) kembali menunggu persetujuan PJ Unit
        $ditolakSebelumnya = $hukuman->status === HukumanDisiplin::STATUS_DITOLAK;
        $hukuman->status = HukumanDisiplin::STATUS_MENUNGGU;

        $hukuman->save();

        if ($ditolakSebelumnya && $hukuman->pegawai?->unit_id) {
            NotifikasiService::kirimKeRole(
                'pj_unit',
                (int) $hukuman->pegawai->unit_id,
                'Revisi Hukuman Disiplin',
                "Kepegawaian merevisi hukuman disiplin {$hukuman->nomor_sk} atas {$hukuman->pegawai->nama}. Mohon ditinjau kembali."
            );
        }

        /** @var Akun|null $user */
        $user = $request->user();
        AuditLog::create([
            'NIP' => $user?->NIP,
            'unit_id' => $hukuman->pegawai?->unit_id ?? $unitId,
            'aksi' => 'Ubah Hukuman Disiplin',
            'objek_type' => 'HukumanDisiplin',
            'objek_id' => $hukuman->id,
            'nilai_sebelum' => $nilaiSebelum,
            'nilai_sesudah' => [
                'tingkat' => $hukuman->tingkat,
                'jenis' => $hukuman->jenis,
                'nomor_sk' => $hukuman->nomor_sk,
                'tanggal_mulai' => $hukuman->tanggal_mulai?->format('Y-m-d'),
                'tanggal_berakhir' => $hukuman->tanggal_berakhir?->format('Y-m-d'),
                'uraian' => $hukuman->uraian,
            ],
            'alasan' => 'Pembaruan data hukuman disiplin pegawai',
            'dicatat_at' => now(),
        ]);

        return response()->json([
            'message' => 'Perubahan hukuman disiplin tersimpan dan menunggu persetujuan PJ Unit.',
            'data' => $this->formatHukuman($hukuman),
        ]);
    }
}
