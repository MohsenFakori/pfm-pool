<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Profile extends Model
{
    protected $fillable = [
        'user_id',
        'display_name',
        'timezone',
        'locale',
        'calendar_type',
        'digit_style',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
