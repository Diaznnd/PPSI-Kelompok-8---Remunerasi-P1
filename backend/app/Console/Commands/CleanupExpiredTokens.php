<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class CleanupExpiredTokens extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'tokens:cleanup';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Cleanup expired authentication tokens (older than 30 days)';

    /**
     * Execute the console command.
     */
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
