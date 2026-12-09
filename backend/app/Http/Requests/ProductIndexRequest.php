<?php

namespace App\Http\Requests;

use App\Catalog\ProductFilters;
use App\Catalog\ProductSort;
use App\Enums\ProductType;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Store listing query string. List filters are comma-separated slugs
 * (?platform=steam,xbox), prices are in euros (?price_min=10), q is a search term.
 */
class ProductIndexRequest extends FormRequest
{
    private const SLUG_LIST = 'regex:/^[a-z0-9-]+(,[a-z0-9-]+)*$/';

    public function authorize(): bool
    {
        return true;    // public endpoint
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $types = implode('|', array_column(ProductType::cases(), 'value'));

        return [
            'q' => ['nullable', 'string', 'min:2', 'max:100'],
            'platform' => ['nullable', 'string', self::SLUG_LIST],
            'region' => ['nullable', 'string', self::SLUG_LIST],
            'genre' => ['nullable', 'string', self::SLUG_LIST],
            'type' => ['nullable', 'string', "regex:/^({$types})(,({$types}))*$/"],
            'price_min' => ['nullable', 'numeric', 'min:0', 'max:10000'],
            // gte only when price_min is given: Laravel's gte fails if the other field is missing.
            'price_max' => ['nullable', 'numeric', 'min:0', 'max:10000', ...($this->filled('price_min') ? ['gte:price_min'] : [])],
            'sort' => ['nullable', Rule::enum(ProductSort::class)],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }

    public function filters(): ProductFilters
    {
        return new ProductFilters(
            platforms: $this->slugList('platform'),
            regions: $this->slugList('region'),
            genres: $this->slugList('genre'),
            types: $this->slugList('type'),
            search: $this->search(),
            priceMinCents: $this->cents('price_min'),
            priceMaxCents: $this->cents('price_max'),
            sort: ProductSort::tryFrom((string) $this->validated('sort'))
                ?? ($this->search() !== null ? ProductSort::Relevance : ProductSort::Popular),
        );
    }

    public function search(): ?string
    {
        $q = trim((string) $this->validated('q'));

        return $q === '' ? null : $q;
    }

    /** @return list<string> */
    private function slugList(string $key): array
    {
        $value = $this->validated($key);

        return $value === null ? [] : array_values(array_unique(explode(',', $value)));
    }

    private function cents(string $key): ?int
    {
        $value = $this->validated($key);

        return $value === null ? null : (int) round((float) $value * 100);
    }
}
