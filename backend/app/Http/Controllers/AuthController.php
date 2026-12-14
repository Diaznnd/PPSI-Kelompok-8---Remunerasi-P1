<?php

namespace App\Http\Controllers;

use App\Models\Akun;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $request->validate([
            'username' => 'required|string',
            'password' => 'required|string',
        ]);

        $identitas = trim((string) $request->username);

        $akun = Akun::where('aktif', true)
            ->where(function ($q) use ($identitas) {
                $q->where('username', $identitas)
                    ->orWhere('NIP', $identitas)
                    ->orWhereHas('pegawai', fn ($pq) => $pq->where('email', $identitas));

                if (str_ends_with(strtolower($identitas), '@unand.ac.id')) {
                    $localPart = substr($identitas, 0, -strlen('@unand.ac.id'));
                    if ($localPart !== '') {
                        $q->orWhere('username', $localPart);
                    }
                }
            })
            ->first();

        if (! $akun || ! Hash::check($request->password, $akun->password)) {
            throw ValidationException::withMessages([
                'username' => ['Username, email, NIP, atau kata sandi salah.'],
            ]);
        }

        $roles = collect($akun->daftar_peran)->pluck('peran')->unique();
        $abilities = [];
        foreach ($roles as $role) {
            $abilities = array_merge($abilities, $this->getAbilitiesForRole((string) $role));
        }
        $abilities = array_values(array_unique($abilities));

        $tokenBaru = $akun->createToken('auth-token', $abilities);
        $token = $tokenBaru->plainTextToken;

        $primaryUnit = $akun->roleUnits()->where('aktif', true)->whereNotNull('unit_id')->with('unitKerja')->first()?->unitKerja?->nama
            ?? $akun->pegawai?->unitKerja?->nama;
        $namaLengkap = $akun->pegawai?->nama ?? $akun->username;

        return response()->json([
            'token' => $token,
            'akun' => [
                'id' => $akun->id,
                'username' => $akun->username,
                'email' => $akun->pegawai?->email,
                'login_at' => $tokenBaru->accessToken->created_at?->toIso8601String(),
                'nama' => $namaLengkap,
                'unit_nama' => $primaryUnit,
                'peran' => is_object($akun->peran) ? $akun->peran->value : (string) $akun->peran,
                'NIP' => $akun->NIP,
                'daftar_peran' => $akun->daftar_peran,
                'pegawai_id' => $akun->pegawai_id,
            ],
            'abilities' => $abilities,
            'sesi_tanpa_aktivitas_menit' => (int) config('sanctum.idle_timeout', 30),
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Berhasil logout',
        ]);
    }

    public function me(Request $request)
    {
        $akun = $request->user();
        $tokenAktif = $akun->currentAccessToken();
        $abilities = $tokenAktif->abilities ?? [];

        $primaryUnit = $akun->roleUnits()->where('aktif', true)->whereNotNull('unit_id')->with('unitKerja')->first()?->unitKerja?->nama
            ?? $akun->pegawai?->unitKerja?->nama;
        $namaLengkap = $akun->pegawai?->nama ?? $akun->username;

        return response()->json([
            'id' => $akun->id,
            'username' => $akun->username,
            'email' => $akun->pegawai?->email,
            'login_at' => $tokenAktif instanceof PersonalAccessToken
                ? $tokenAktif->created_at?->toIso8601String()
                : null,
            'nama' => $namaLengkap,
            'unit_nama' => $primaryUnit,
            'peran' => is_object($akun->peran) ? $akun->peran->value : (string) $akun->peran,
            'NIP' => $akun->NIP,
            'daftar_peran' => $akun->daftar_peran,
            'pegawai_id' => $akun->pegawai_id,
            'abilities' => $abilities,
            'sesi_tanpa_aktivitas_menit' => (int) config('sanctum.idle_timeout', 30),
        ]);
    }

    private function getAbilitiesForRole(string $peran): array
    {
        return match ($peran) {
            'pegawai' => [
                'pengajuan:create',
                'pengajuan:read-own',
                'pengajuan:update-own',
                'dokumen:upload-own',
                'profil:read-own',
                'profil:update-own',
            ],
            'kepegawaian' => [
                'pengajuan:read-all',
                'pengajuan:verify',
                'pengajuan:reject',
                'pegawai:read-all',
                'pegawai:create',
                'pegawai:update',
                'akun:create',
                'akun:update',
                'dokumen:read-all',
            ],
            'bendahara' => [
                'pengajuan:read-verified',
                'pengajuan:approve',
                'pengajuan:reject',
                'pembayaran:create',
                'pembayaran:read-all',
                'laporan:generate',
                'dokumen:read-all',
            ],
            'verifikator' => [
                'pengajuan:read-all',
                'pengajuan:verify',
                'pengajuan:reject',
                'pengajuan:request-revision',
                'dokumen:read-all',
                'dokumen:verify',
            ],
            'penanggung_jawab' => [
                'pengajuan:read-unit',
                'pengajuan:approve-unit',
                'pengajuan:reject-unit',
                'pegawai:read-unit',
                'laporan:read-unit',
                'dokumen:read-unit',
            ],
            'upt_remunerasi' => [
                'pengajuan:read-all',
                'pengajuan:approve-final',
                'pengajuan:reject',
                'pembayaran:read-all',
                'pembayaran:process',
                'laporan:read-all',
                'laporan:generate',
                'dokumen:read-all',
                'pengaturan:manage',
            ],
            default => [],
        };
    }

    public function checkAbility(Request $request, string $ability)
    {
        return response()->json([
            'has_ability' => $request->user()->tokenCan($ability),
        ]);
    }

    public function updatePassword(Request $request)
    {
        $request->validate([
            'current_password' => 'required|string',
            'new_password' => ['required', 'string', 'min:8', 'regex:/[A-Z]/', 'regex:/[0-9]/', 'confirmed', 'different:current_password'],
        ], [
            'current_password.required' => 'Kata sandi lama wajib diisi.',
            'new_password.required' => 'Kata sandi baru wajib diisi.',
            'new_password.min' => 'Kata sandi baru minimal 8 karakter.',
            'new_password.regex' => 'Kata sandi baru harus mengandung huruf kapital dan angka.',
            'new_password.confirmed' => 'Konfirmasi kata sandi baru tidak cocok.',
            'new_password.different' => 'Kata sandi baru harus berbeda dari kata sandi lama.',
        ]);

        $akun = $request->user();

        if (! Hash::check($request->current_password, $akun->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Kata sandi lama tidak sesuai.'],
            ]);
        }

        $akun->password = Hash::make($request->new_password);
        $akun->save();

        return response()->json([
            'message' => 'Kata sandi berhasil diubah.',
        ]);
    }
}
