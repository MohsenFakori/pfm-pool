<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SyncRecord extends Model
{
    protected $fillable = [
        'user_id', 'aggregate_type', 'aggregate_id', 'version',
        'schema_version', 'payload', 'deleted_at', 'last_sequence',
    ];

    protected function casts(): array
    {
        return ['payload' => 'array', 'deleted_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
