<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class SearchSuggestRequest extends FormRequest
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
            'q' => ['required', 'string', 'min:2', 'max:100'],
        ];
    }

    public function search(): string
    {
        return trim((string) $this->validated('q'));
    }
}
