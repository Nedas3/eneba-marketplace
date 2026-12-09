<?php

namespace App\Enums;

enum ProductType: string
{
    case Game = 'game';
    case Dlc = 'dlc';
    case GiftCard = 'gift_card';
    case Subscription = 'subscription';

    public function label(): string
    {
        return match ($this) {
            self::Game => 'Game',
            self::Dlc => 'DLC',
            self::GiftCard => 'Gift card',
            self::Subscription => 'Subscription',
        };
    }
}
