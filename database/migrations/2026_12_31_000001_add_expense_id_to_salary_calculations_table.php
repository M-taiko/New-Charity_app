<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The expense a salary was paid with: deleting that expense puts the salary back
// to "approved", and the totals never count the same salary twice.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('salary_calculations', function (Blueprint $table) {
            if (! Schema::hasColumn('salary_calculations', 'expense_id')) {
                $table->foreignId('expense_id')->nullable()->after('paid_at')->constrained('expenses')->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        Schema::table('salary_calculations', function (Blueprint $table) {
            $table->dropConstrainedForeignId('expense_id');
        });
    }
};
