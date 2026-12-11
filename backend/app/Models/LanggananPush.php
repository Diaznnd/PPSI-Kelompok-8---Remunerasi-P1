<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LanggananPush extends Model
{
    protected $table = 'langganan_push';

    protected $fillable = [
        'akun_id',
        'endpoint',
        'endpoint_hash',
        'kunci_p256dh',
        'kunci_auth',
        'user_agent',
    ];

    protected $hidden = [
        'kunci_p256dh',
        'kunci_auth',
    ];

    public function akun(): BelongsTo
    {
        return $this->belongsTo(Akun::class, 'akun_id');
    }
}
