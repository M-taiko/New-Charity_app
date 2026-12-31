<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The case form offers financial, medical, food, education and housing help, and the column
// held none of them: every such case was refused by the database. The older values stay.
return new class extends Migration
{
    private const OLD = ['cash', 'monthly_salary', 'medicine', 'treatment', 'other'];

    public function up(): void
    {
        Schema::table('social_cases', function (Blueprint $table) {
            $table->enum('assistance_type', [...self::OLD, 'financial', 'medical', 'food', 'education', 'housing'])
                ->default('cash')->change();
        });
    }

    public function down(): void
    {
        // narrowing the list would refuse the cases saved since: nothing is taken back
    }
};
