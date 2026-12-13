<?php

namespace App\Models;

use App\Enums\Peran;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class Akun extends Authenticatable
{
    use HasApiTokens;

    protected $table = 'akun';

    protected $fillable = [
        'NIP',
        'pegawai_id',
        'username',
        'password',
        'peran',
        'aktif',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'peran' => Peran::class,
            'aktif' => 'boolean',
        ];
    }

    public function roleUnits(): HasMany
    {
        return $this->hasMany(RoleUnit::class, 'role_id');
    }

    public function hasRole(string $roleName): bool
    {
        $roleName = strtolower(trim($roleName));

        $currentPeran = is_object($this->peran) ? $this->peran->value : (string) $this->peran;
        if (strtolower($currentPeran) === $roleName) {
            return true;
        }

        if ($roleName === 'pegawai' && !empty($this->NIP)) {
            return true;
        }

        return $this->roleUnits()->where('aktif', true)->where('peran', $roleName)->exists();
    }

    public function getDaftarPeranAttribute(): array
    {
        $roles = [];

        $currentPeran = is_object($this->peran) ? $this->peran->value : (string) $this->peran;
        if (!empty($currentPeran)) {
            $roles[$currentPeran] = [
                'peran' => $currentPeran,
                'unit_id' => null,
                'unit_nama' => null,
            ];
        }

        if (!empty($this->NIP)) {
            $roles['pegawai'] = [
                'peran' => 'pegawai',
                'unit_id' => null,
                'unit_nama' => null,
            ];
        }

        $assigned = $this->roleUnits()->with('unitKerja')->where('aktif', true)->get();
        foreach ($assigned as $ru) {
            $roles[$ru->peran . '_' . ($ru->unit_id ?? 'all')] = [
                'peran' => $ru->peran,
                'unit_id' => $ru->unit_id,
                'unit_nama' => $ru->unitKerja?->nama,
            ];
        }

        return array_values($roles);
    }

    public function pegawai(): BelongsTo
    {
        return $this->belongsTo(Pegawai::class, 'NIP', 'NIP');
    }

    public function unitKerja(): BelongsToMany
    {
        return $this->belongsToMany(UnitKerja::class, 'role_unit', 'role_id', 'unit_id');
    }

    public function notifikasi(): HasMany
    {
        return $this->hasMany(Notifikasi::class, 'akun_id');
    }

    public function dokumenPendukung(): HasMany
    {
        return $this->hasMany(DokumenPendukung::class, 'akun_id');
    }

    public function usulanJabatan(): HasMany
    {
        return $this->hasMany(UsulanJabatan::class, 'akun_id');
    }

    public function hukumanDisiplin(): HasMany
    {
        return $this->hasMany(HukumanDisiplin::class, 'akun_id');
    }
}
