<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SyncChange extends Model
{
    public $timestamps = false;
    protected $fillable = [
        'user_id', 'aggregate_type', 'aggregate_id', 'aggregate_version',
        'change_type', 'record', 'operation_id', 'created_at',
    ];

    protected function casts(): array
    {
        return ['record' => 'array', 'created_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
