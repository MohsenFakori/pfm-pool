<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sync_devices', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('name', 100);
            $table->string('platform', 32)->nullable();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'revoked_at']);
        });

        Schema::create('sync_records', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('aggregate_type', 40);
            // Existing client IDs are prefixed ULID-like strings, not UUIDs.
            $table->string('aggregate_id', 64);
            $table->unsignedInteger('version')->default(1);
            $table->unsignedSmallInteger('schema_version')->default(1);
            $table->json('payload');
            $table->timestamp('deleted_at')->nullable();
            $table->unsignedBigInteger('last_sequence')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'aggregate_type', 'aggregate_id'], 'sync_records_owner_aggregate_unique');
            $table->index(['user_id', 'aggregate_type', 'updated_at'], 'sync_records_owner_type_updated_idx');
        });

        Schema::create('sync_operations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('operation_id');
            $table->uuid('device_id');
            $table->string('aggregate_type', 40);
            $table->string('aggregate_id', 64);
            $table->string('operation_type', 16);
            $table->unsignedInteger('base_version');
            $table->string('status', 24);
            $table->json('result')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'operation_id'], 'sync_operations_owner_operation_unique');
            $table->index(['user_id', 'device_id', 'created_at'], 'sync_operations_owner_device_idx');
        });

        Schema::create('sync_changes', function (Blueprint $table): void {
            $table->bigIncrements('id');
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('aggregate_type', 40);
            $table->string('aggregate_id', 64);
            $table->unsignedInteger('aggregate_version');
            $table->string('change_type', 16);
            $table->json('record')->nullable();
            $table->uuid('operation_id');
            $table->timestamp('created_at')->useCurrent();
            $table->index(['user_id', 'id'], 'sync_changes_owner_sequence_idx');
            $table->index(['user_id', 'aggregate_type', 'aggregate_id'], 'sync_changes_owner_aggregate_idx');
        });

        Schema::create('sync_conflicts', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('operation_id');
            $table->uuid('device_id');
            $table->string('aggregate_type', 40);
            $table->string('aggregate_id', 64);
            $table->string('operation_type', 16);
            $table->unsignedInteger('base_version');
            $table->unsignedInteger('server_version');
            $table->json('server_snapshot')->nullable();
            $table->json('local_payload')->nullable();
            $table->string('status', 24)->default('open');
            $table->string('resolution', 24)->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'status', 'created_at'], 'sync_conflicts_owner_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sync_conflicts');
        Schema::dropIfExists('sync_changes');
        Schema::dropIfExists('sync_operations');
        Schema::dropIfExists('sync_records');
        Schema::dropIfExists('sync_devices');
    }
};
