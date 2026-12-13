<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('tokens:cleanup')->daily()->at('02:00');

Schedule::command('hukdis:ingatkan-pemulihan')->dailyAt('07:00');

Schedule::command('jabatan:sinkronkan')->dailyAt('00:30');
