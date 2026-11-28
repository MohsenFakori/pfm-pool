<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SyncOperation extends Model
{
    protected $fillable = [
        'user_id', 'operation_id', 'device_id', 'aggregate_type',
        'aggregate_id', 'operation_type', 'base_version', 'status', 'result',
    ];

    protected function casts(): array
    {
        return ['result' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
