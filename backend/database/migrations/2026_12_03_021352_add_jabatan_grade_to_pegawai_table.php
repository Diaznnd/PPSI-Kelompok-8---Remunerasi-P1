<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Step 1: Add columns as nullable first
        Schema::table('pegawai', function (Blueprint $table) {
            $table->foreignId('jabatan_id')
                ->nullable()
                ->after('unit_id')
                ->constrained('jabatan')
                ->cascadeOnDelete();
                
            $table->foreignId('grade_id')
                ->nullable()
                ->after('jabatan_id')
                ->constrained('grade')
                ->cascadeOnDelete();
        });
        
        // Step 2: Assign default jabatan & grade to existing pegawai
        $gradeTerendah = DB::table('grade')->orderBy('nilai', 'asc')->first();
        
        if ($gradeTerendah) {
            $jabatanDefault = DB::table('jabatan')->where('kode_id', $gradeTerendah->id)->first();
            
            if ($jabatanDefault) {
                DB::table('pegawai')->update([
                    'jabatan_id' => $jabatanDefault->id,
                    'grade_id' => $gradeTerendah->id,
                ]);
                
                echo "✅ Default jabatan & grade assigned to all pegawai\n";
            }
        }
        
        // Step 2.5: Auto-fix any pegawai yang masih NULL (dari seeder yang belum updated)
        $stillNull = DB::table('pegawai')
            ->whereNull('jabatan_id')
            ->orWhereNull('grade_id')
            ->count();
            
        if ($stillNull > 0) {
            $gradeTerendah = DB::table('grade')->orderBy('nilai', 'asc')->first();
            $jabatanDefault = DB::table('jabatan')->where('kode_id', $gradeTerendah->id)->first();
            
            if ($gradeTerendah && $jabatanDefault) {
                DB::statement("
                    UPDATE pegawai 
                    SET jabatan_id = ?, grade_id = ?
                    WHERE jabatan_id IS NULL OR grade_id IS NULL
                ", [$jabatanDefault->id, $gradeTerendah->id]);
                
                echo "✅ Auto-fixed {$stillNull} pegawai with NULL jabatan/grade\n";
            }
        }
        
        // Kolom jabatan_id dan grade_id tetap nullable agar pegawai baru dapat ditambahkan
        // sebelum usulan jabatan/grade (FR-04) ditetapkan oleh UPT Remunerasi.

        
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('pegawai', function (Blueprint $table) {
            $table->dropForeign(['jabatan_id']);
            $table->dropForeign(['grade_id']);
            $table->dropColumn(['jabatan_id', 'grade_id']);
        });
    }
};
