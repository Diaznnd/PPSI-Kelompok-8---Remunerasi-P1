<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('role_unit', function (Blueprint $table) {
            $table->id();
            $table->foreignId('role_id')->constrained('akun')->cascadeOnDelete();
            $table->foreignId('unit_id')->nullable()->constrained('unit_kerja')->nullOnDelete();
            $table->string('peran', 50);
            $table->boolean('aktif')->default(true);
            $table->timestamps();

            $table->unique(['role_id', 'unit_id', 'peran']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('role_unit');
    }
};

