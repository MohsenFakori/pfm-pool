<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SyncConflict extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id', 'user_id', 'operation_id', 'device_id', 'aggregate_type',
        'aggregate_id', 'operation_type', 'base_version', 'server_version',
        'server_snapshot', 'local_payload', 'status', 'resolution', 'resolved_at',
    ];

    protected function casts(): array
    {
        return [
            'server_snapshot' => 'array',
            'local_payload' => 'array',
            'resolved_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
