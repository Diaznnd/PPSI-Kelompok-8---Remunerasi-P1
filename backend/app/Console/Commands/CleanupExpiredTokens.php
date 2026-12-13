<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class CleanupExpiredTokens extends Command
{
    protected $signature = 'tokens:cleanup';

    protected $description = 'Cleanup expired authentication tokens (older than 30 days)';

    public function handle()
    {
        $expiryDate = now()->subDays(30);
        
        $deleted = DB::table('personal_access_tokens')
            ->where('created_at', '<', $expiryDate)
            ->delete();

        $this->info("Deleted {$deleted} expired tokens (older than 30 days)");
        
        return 0;
    }
}
