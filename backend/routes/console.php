<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Schedule cleanup expired tokens setiap hari jam 2 pagi
Schedule::command('tokens:cleanup')->daily()->at('02:00');

// Pengingat peninjauan jabatan setelah masa hukdis penurunan/pembebasan jabatan berakhir
Schedule::command('hukdis:ingatkan-pemulihan')->dailyAt('07:00');

// Jabatan pengelola yang mulai/berakhir sesuai TMT: selaraskan kolom master pegawai
Schedule::command('jabatan:sinkronkan')->dailyAt('00:30');
