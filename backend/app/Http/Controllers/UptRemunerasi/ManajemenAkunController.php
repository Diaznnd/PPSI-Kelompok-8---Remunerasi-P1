<?php

namespace App\Http\Controllers\UptRemunerasi;

use App\Http\Controllers\Controller;
use App\Models\Akun;
use App\Models\AuditLog;
use App\Models\Pegawai;
use App\Models\RoleUnit;
use App\Models\UnitKerja;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class ManajemenAkunController extends Controller
{
    protected function authorizeUpt(Request $request): void
    {
        $user = $request->user();
        if (!$user || !$user->hasRole('upt_remunerasi')) {
            abort(403, 'Akses ditolak: Anda tidak memiliki wewenang sebagai UPT Remunerasi.');
        }
    }

    protected function normalizePeran(?string $peran): string
    {
        $key = strtolower(trim((string) $peran));
        return match ($key) {
            'bendahara', 'bendahara unit' => 'bendahara',
            'kepegawaian', 'bidang kepegawaian unit', 'kepegawaian unit' => 'kepegawaian',
            'penanggung_jawab', 'penanggung jawab remunerasi unit', 'pj remunerasi unit', 'pj unit' => 'penanggung_jawab',
            'verifikator' => 'verifikator',
            'upt_remunerasi', 'upt remunerasi' => 'upt_remunerasi',
            default => 'pegawai',
        };
    }

    /**
     * Daftar seluruh akun pengguna beserta penugasan peran dan unit kerjanya
     */
    public function index(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $query = Akun::with(['roleUnits.unitKerja']);

        if ($request->filled('q')) {
            $q = $request->query('q');
            $query->where(function ($sub) use ($q) {
                $sub->where('username', 'like', "%{$q}%")
                    ->orWhere('NIP', 'like', "%{$q}%");
            });
        }

        $lastLogins = DB::table('personal_access_tokens')
            ->where('tokenable_type', Akun::class)
            ->selectRaw('tokenable_id, MAX(COALESCE(last_used_at, created_at)) as last_login')
            ->groupBy('tokenable_id')
            ->pluck('last_login', 'tokenable_id');

        $list = $query->orderBy('username')->get()->map(function ($acc) use ($lastLogins) {
            // Pegawai info jika ada
            $pegawai = Pegawai::with('unitKerja')->where('NIP', $acc->NIP)->first();

            $peranUtama = is_object($acc->peran) ? $acc->peran->value : (string) $acc->peran;
            $firstRoleUnit = $acc->roleUnits->first();
            $lastLoginRaw = $lastLogins->get($acc->id);

            return [
                'id' => $acc->id,
                'pegawai_id' => $acc->NIP ?? $acc->id,
                'username' => $acc->username,
                'NIP' => $acc->NIP,
                'nama' => $pegawai?->nama ?? $acc->username,
                'email' => $acc->username . '@unand.ac.id',
                'peran' => $peranUtama,
                'peran_utama' => $peranUtama,
                'unit_asal' => $pegawai?->unitKerja?->nama ?? '-',
                'unit_id' => $firstRoleUnit?->unit_id ?? $pegawai?->unit_id,
                'unit' => [
                    'id' => $firstRoleUnit?->unit_id ?? $pegawai?->unit_id,
                    'nama' => $firstRoleUnit?->unitKerja?->nama ?? $pegawai?->unitKerja?->nama ?? 'Universitas',
                ],
                'pegawai' => $pegawai ? ['NIP' => $pegawai->NIP, 'nama' => $pegawai->nama, 'aktif' => $pegawai->aktif] : null,
                'aktif' => $acc->aktif,
                'last_login' => $lastLoginRaw
                    ? Carbon::parse($lastLoginRaw)->locale('id')->translatedFormat('d M Y, H.i').' WIB'
                    : null,
                'daftar_peran' => $acc->daftar_peran,
                'created_at' => $acc->created_at?->toIso8601String(),
                'role_units' => $acc->roleUnits->map(fn ($ru) => [
                    'id' => $ru->id,
                    'peran' => $ru->peran,
                    'unit_id' => $ru->unit_id,
                    'unit_nama' => $ru->unitKerja?->nama ?? 'Universitas',
                    'aktif' => $ru->aktif,
                ]),
            ];
        });

        return response()->json([
            'success' => true,
            'total' => $list->count(),
            'data' => $list,
        ]);
    }

    /**
     * Buat akun baru atau tambah penugasan peran unit
     */
    public function store(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'username' => 'required|string|max:50|unique:akun,username',
            'NIP' => 'nullable|string|max:30',
            'password' => 'nullable|string|min:4',
            'peran' => 'required|string|max:50',
            'unit_id' => 'nullable|exists:unit_kerja,id',
            'roles' => 'nullable|array', // Multi-role assignments
        ]);

        return DB::transaction(function () use ($validated, $request) {
            $user = $request->user();
            $peran = $this->normalizePeran($validated['peran']);

            $akun = Akun::create([
                'username' => $validated['username'],
                'NIP' => $validated['NIP'] ?? null,
                'password' => Hash::make($validated['password'] ?? 'password'),
                'peran' => $peran,
                'aktif' => true,
            ]);

            // Buat penugasan peran unit utama jika bukan hanya pegawai
            if ($peran !== 'pegawai') {
                RoleUnit::create([
                    'role_id' => $akun->id,
                    'unit_id' => $validated['unit_id'] ?? null,
                    'peran' => $peran,
                    'aktif' => true,
                ]);
            }

            // Jika ada multi-roles tambahan
            if (!empty($validated['roles'])) {
                foreach ($validated['roles'] as $r) {
                    RoleUnit::firstOrCreate([
                        'role_id' => $akun->id,
                        'unit_id' => $r['unit_id'] ?? null,
                        'peran' => $this->normalizePeran($r['peran']),
                    ], ['aktif' => true]);
                }
            }

            // Jika memiliki NIP, tambahkan peran pegawai otomatis
            if (!empty($validated['NIP'])) {
                $pegawai = Pegawai::where('NIP', $validated['NIP'])->first();
                RoleUnit::firstOrCreate([
                    'role_id' => $akun->id,
                    'unit_id' => $pegawai?->unit_id,
                    'peran' => 'pegawai',
                ], ['aktif' => true]);
            }

            // Audit log
            AuditLog::create([
                'NIP' => $user->NIP,
                'aksi' => 'Pembuatan Akun Pengguna',
                'objek_type' => 'Akun',
                'objek_id' => $akun->id,
                'nilai_sesudah' => ['username' => $akun->username, 'peran' => $peran],
                'alasan' => 'Registrasi akun pengguna baru dan penugasan RBAC oleh UPT',
                'dicatat_at' => Carbon::now(),
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Akun pengguna berhasil dibuat.',
                'data' => $akun->fresh(['roleUnits.unitKerja']),
                'akun' => $akun->fresh(['roleUnits.unitKerja']),
            ], 201);
        });
    }

    /**
     * Perbarui penugasan peran dan unit kerja akun
     */
    public function update(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $akun = Akun::findOrFail($id);

        $validated = $request->validate([
            'peran' => 'nullable|string|max:50',
            'unit_id' => 'nullable|exists:unit_kerja,id',
            'roles' => 'nullable|array',
        ]);

        return DB::transaction(function () use ($akun, $validated, $request) {
            $user = $request->user();
            $peran = !empty($validated['peran']) ? $this->normalizePeran($validated['peran']) : null;

            if ($peran) {
                $akun->peran = $peran;
                $akun->save();
            }

            // Jika diberikan array roles baru atau peran+unit_id, sinkronkan RoleUnit
            if (isset($validated['roles'])) {
                RoleUnit::where('role_id', $akun->id)->delete();

                foreach ($validated['roles'] as $r) {
                    RoleUnit::create([
                        'role_id' => $akun->id,
                        'unit_id' => $r['unit_id'] ?? null,
                        'peran' => $this->normalizePeran($r['peran']),
                        'aktif' => true,
                    ]);
                }
            } elseif ($peran) {
                RoleUnit::where('role_id', $akun->id)
                    ->where('peran', '!=', 'pegawai')
                    ->delete();

                if ($peran !== 'pegawai') {
                    RoleUnit::create([
                        'role_id' => $akun->id,
                        'unit_id' => $validated['unit_id'] ?? null,
                        'peran' => $peran,
                        'aktif' => true,
                    ]);
                }
            }

            // Tetap pastikan peran pegawai terpasang jika ada NIP
            if ($akun->NIP) {
                $peg = Pegawai::where('NIP', $akun->NIP)->first();
                RoleUnit::firstOrCreate([
                    'role_id' => $akun->id,
                    'unit_id' => $peg?->unit_id,
                    'peran' => 'pegawai',
                ], ['aktif' => true]);
            }

            // Audit log
            AuditLog::create([
                'NIP' => $user->NIP,
                'aksi' => 'Perubahan Hak Akses / Multi-Role Akun',
                'objek_type' => 'Akun',
                'objek_id' => $akun->id,
                'alasan' => 'Pembaruan penugasan peran dan isolasi unit kerja oleh UPT',
                'dicatat_at' => Carbon::now(),
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Penugasan peran dan hak akses akun berhasil diperbarui.',
                'akun' => $akun->fresh(['roleUnits.unitKerja']),
            ]);
        });
    }

    /**
     * Aktif / Nonaktifkan status akun
     */
    public function toggleStatus(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $akun = Akun::findOrFail($id);
        $akun->aktif = !$akun->aktif;
        $akun->save();

        return response()->json([
            'success' => true,
            'message' => 'Status akun ' . $akun->username . ' berhasil diubah.',
            'aktif' => $akun->aktif,
        ]);
    }

    /**
     * Reset password akun
     */
    public function resetPassword(Request $request, string $id): JsonResponse
    {
        $this->authorizeUpt($request);

        $akun = Akun::findOrFail($id);
        $newPass = $request->input('password', 'password');
        $akun->password = Hash::make($newPass);
        $akun->save();

        return response()->json([
            'success' => true,
            'message' => 'Kata sandi untuk akun ' . $akun->username . ' berhasil direset.',
        ]);
    }

    /**
     * Tugaskan / ganti pejabat unit kerja (bendahara, kepegawaian, penanggung_jawab)
     */
    public function assignUnitRole(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'unit_id' => 'required|exists:unit_kerja,id',
            'peran' => 'required|string|in:bendahara,kepegawaian,penanggung_jawab',
            'nip' => 'required|string|exists:pegawai,NIP',
            'nomor_sk' => 'nullable|string|max:100',
            'catatan' => 'nullable|string|max:255',
        ]);

        $pegawai = Pegawai::where('NIP', $validated['nip'])->firstOrFail();

        return DB::transaction(function () use ($validated, $pegawai, $request) {
            $actor = $request->user();
            $peran = $validated['peran'];
            $unitId = (int) $validated['unit_id'];

            // Cari atau buat akun untuk pegawai terpilih
            $akun = Akun::where('NIP', $pegawai->NIP)->first();
            if (!$akun) {
                $baseUsername = strtolower(preg_replace('/[^a-z0-9]/i', '.', explode(',', $pegawai->nama)[0]));
                $baseUsername = trim(preg_replace('/\.+/', '.', $baseUsername), '.') ?: $pegawai->NIP;
                $username = Akun::where('username', $baseUsername)->exists()
                    ? $baseUsername . '.' . substr($pegawai->NIP, -4)
                    : $baseUsername;

                $akun = Akun::create([
                    'username' => $username,
                    'NIP' => $pegawai->NIP,
                    'password' => Hash::make('password'),
                    'peran' => $peran,
                    'aktif' => true,
                ]);
            }

            // Cek konflik tugas: Bendahara tidak boleh merangkap Verifikator aktif
            if ($peran === 'bendahara' && $akun->hasRole('verifikator')) {
                abort(422, 'Bendahara Unit tidak boleh merangkap sebagai Verifikator aktif.');
            }

            // Cabut pemegang peran sebelumnya di unit yang sama
            $previousRoles = RoleUnit::where('unit_id', $unitId)
                ->where('peran', $peran)
                ->where('role_id', '!=', $akun->id)
                ->get();

            foreach ($previousRoles as $prev) {
                $prevAkun = Akun::find($prev->role_id);
                $prev->delete();

                if ($prevAkun) {
                    $masihAda = RoleUnit::where('role_id', $prevAkun->id)
                        ->where('peran', '!=', 'pegawai')
                        ->where('aktif', true)
                        ->first();
                    $prevAkun->peran = $masihAda?->peran ?? 'pegawai';
                    $prevAkun->save();
                }
            }

            // Pasang peran baru
            RoleUnit::updateOrCreate(
                [
                    'role_id' => $akun->id,
                    'unit_id' => $unitId,
                    'peran' => $peran,
                ],
                ['aktif' => true]
            );

            // Pastikan peran pegawai juga ada
            RoleUnit::firstOrCreate([
                'role_id' => $akun->id,
                'unit_id' => $pegawai->unit_id,
                'peran' => 'pegawai',
            ], ['aktif' => true]);

            $akun->peran = $peran;
            $akun->save();

            AuditLog::create([
                'NIP' => $actor->NIP,
                'aksi' => 'Penugasan Pejabat Unit',
                'objek_type' => 'RoleUnit',
                'objek_id' => $unitId,
                'nilai_sesudah' => [
                    'unit_id' => $unitId,
                    'peran' => $peran,
                    'nip' => $pegawai->NIP,
                    'nama' => $pegawai->nama,
                    'nomor_sk' => $validated['nomor_sk'] ?? null,
                ],
                'alasan' => $validated['catatan'] ?? 'Penugasan pejabat unit melalui Akun & Hak Akses',
                'dicatat_at' => Carbon::now(),
            ]);

            return response()->json([
                'success' => true,
                'message' => "Penugasan {$peran} berhasil ditetapkan kepada {$pegawai->nama}.",
            ]);
        });
    }

    /**
     * Tambah atau cabut peran tingkat universitas (verifikator / upt_remunerasi)
     */
    public function manageSystemRole(Request $request): JsonResponse
    {
        $this->authorizeUpt($request);

        $validated = $request->validate([
            'peran' => 'required|string|in:verifikator,upt_remunerasi',
            'aksi' => 'required|string|in:assign,revoke',
            'nip' => 'required|string|exists:pegawai,NIP',
            'nomor_sk' => 'nullable|string|max:100',
            'alasan' => 'nullable|string|max:255',
        ]);

        $pegawai = Pegawai::where('NIP', $validated['nip'])->firstOrFail();

        return DB::transaction(function () use ($validated, $pegawai, $request) {
            $actor = $request->user();
            $peran = $validated['peran'];
            $akun = Akun::where('NIP', $pegawai->NIP)->first();

            if ($validated['aksi'] === 'assign') {
                if (!$akun) {
                    $baseUsername = strtolower(preg_replace('/[^a-z0-9]/i', '.', explode(',', $pegawai->nama)[0]));
                    $baseUsername = trim(preg_replace('/\.+/', '.', $baseUsername), '.') ?: $pegawai->NIP;
                    $username = Akun::where('username', $baseUsername)->exists()
                        ? $baseUsername . '.' . substr($pegawai->NIP, -4)
                        : $baseUsername;

                    $akun = Akun::create([
                        'username' => $username,
                        'NIP' => $pegawai->NIP,
                        'password' => Hash::make('password'),
                        'peran' => $peran,
                        'aktif' => true,
                    ]);
                }

                // Pemisahan tugas: Verifikator tidak boleh merangkap Bendahara atau UPT Remunerasi
                if ($peran === 'verifikator' && ($akun->hasRole('bendahara') || $akun->hasRole('upt_remunerasi'))) {
                    abort(422, 'Verifikator tidak boleh merangkap sebagai Bendahara atau Admin UPT Remunerasi.');
                }
                if ($peran === 'upt_remunerasi' && $akun->hasRole('verifikator')) {
                    abort(422, 'Admin UPT Remunerasi tidak boleh merangkap sebagai Verifikator.');
                }

                RoleUnit::updateOrCreate(
                    ['role_id' => $akun->id, 'unit_id' => null, 'peran' => $peran],
                    ['aktif' => true]
                );

                RoleUnit::firstOrCreate([
                    'role_id' => $akun->id,
                    'unit_id' => $pegawai->unit_id,
                    'peran' => 'pegawai',
                ], ['aktif' => true]);

                $akun->peran = $peran;
                $akun->save();

                AuditLog::create([
                    'NIP' => $actor->NIP,
                    'aksi' => 'Penugasan Peran Universitas',
                    'objek_type' => 'Akun',
                    'objek_id' => $akun->id,
                    'nilai_sesudah' => ['peran' => $peran, 'nip' => $pegawai->NIP, 'nomor_sk' => $validated['nomor_sk'] ?? null],
                    'alasan' => $validated['alasan'] ?? 'Penugasan peran tingkat universitas',
                    'dicatat_at' => Carbon::now(),
                ]);

                return response()->json([
                    'success' => true,
                    'message' => "Peran {$peran} berhasil diberikan kepada {$pegawai->nama}.",
                ]);
            }

            // Revoke
            if (!$akun) {
                abort(404, 'Akun pegawai tidak ditemukan.');
            }

            if ($peran === 'upt_remunerasi') {
                if ($actor->id === $akun->id) {
                    abort(422, 'Anda tidak dapat mencabut peran UPT Remunerasi dari akun Anda sendiri.');
                }
                $activeUptCount = Akun::where('aktif', true)
                    ->where(function ($q) {
                        $q->where('peran', 'upt_remunerasi')
                            ->orWhereHas('roleUnits', fn ($ru) => $ru->where('peran', 'upt_remunerasi')->where('aktif', true));
                    })
                    ->count();
                if ($activeUptCount <= 1) {
                    abort(422, 'Sistem wajib memiliki minimal satu admin UPT Remunerasi yang aktif.');
                }
            }

            RoleUnit::where('role_id', $akun->id)->where('peran', $peran)->delete();
            $sisaRole = RoleUnit::where('role_id', $akun->id)
                ->where('peran', '!=', 'pegawai')
                ->where('aktif', true)
                ->first();
            $akun->peran = $sisaRole?->peran ?? 'pegawai';
            $akun->save();

            AuditLog::create([
                'NIP' => $actor->NIP,
                'aksi' => 'Pencabutan Peran Universitas',
                'objek_type' => 'Akun',
                'objek_id' => $akun->id,
                'nilai_sesudah' => ['peran_dicabut' => $peran, 'nip' => $pegawai->NIP],
                'alasan' => $validated['alasan'] ?? 'Pencabutan peran tingkat universitas',
                'dicatat_at' => Carbon::now(),
            ]);

            return response()->json([
                'success' => true,
                'message' => "Peran {$peran} untuk {$pegawai->nama} berhasil dicabut.",
            ]);
        });
    }
}
