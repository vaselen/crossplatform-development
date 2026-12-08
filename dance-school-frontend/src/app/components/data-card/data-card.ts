import { Component, input } from '@angular/core';

export interface CardField {
  label: string;
  value: string | number;
}

export interface CardStatus {
  text: string;
  tone: 'lavender' | 'pink';
}

@Component({
  selector: 'app-data-card',
  templateUrl: './data-card.html',
  styleUrl: './data-card.css',
})
export class DataCard {
  readonly heading = input.required<string>();
  readonly fields = input.required<readonly CardField[]>();
  readonly status = input<CardStatus | null>(null);
  readonly details = input<readonly CardField[]>([]);
}