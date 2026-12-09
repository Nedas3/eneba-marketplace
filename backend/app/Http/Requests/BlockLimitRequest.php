<?php

namespace App\Http\Requests;

use App\Http\Controllers\Api\BlockController;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/** ?limit= for a homepage product block. */
class BlockLimitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;    // public endpoint
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'limit' => ['nullable', 'integer', 'min:1', 'max:'.BlockController::MAX_LIMIT],
        ];
    }

    public function limit(): int
    {
        return (int) ($this->validated('limit') ?? BlockController::DEFAULT_LIMIT);
    }
}
