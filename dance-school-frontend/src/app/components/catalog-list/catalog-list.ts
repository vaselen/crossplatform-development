import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { finalize, map, type Observable } from 'rxjs';
import { CatalogService, type CatalogSnapshot } from '../../services/catalog.service';
import { DataCard } from '../data-card/data-card';
import { DataTable, type TableColumn } from '../data-table/data-table';

type CatalogEntry = {
  id: number;
  heading: string;
  value: string | number;
};

@Component({
  selector: 'app-catalog-list',
  imports: [DataCard, DataTable],
  templateUrl: './catalog-list.html',
  styleUrl: '../catalog/catalog.css',
})
export class CatalogList implements OnInit {
  private readonly catalog = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly isTeachers = inject(ActivatedRoute).snapshot.data['section'] === 'teachers';

  protected readonly title = this.isTeachers ? 'Преподаватели' : 'Тарифы';
  protected readonly valueLabel = this.isTeachers ? 'Стиль' : 'Цена';
  protected readonly columns: TableColumn[] = [
    ['heading', this.isTeachers ? 'ФИО' : 'Срок действия'],
    ['value', this.valueLabel],
  ];

  protected readonly view = signal<'cards' | 'table'>('cards');
  protected readonly entries = signal<CatalogEntry[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly showingSavedData = signal(false);

  ngOnInit(): void {
    const request: Observable<CatalogSnapshot<CatalogEntry>> = this.isTeachers
      ? this.catalog.getPublicTeachers().pipe(map(({ items, fromCache }) => ({
        items: items.map(teacher => ({
          id: teacher.teacherId,
          heading: [teacher.lastName, teacher.firstName, teacher.middleName].filter(Boolean).join(' '),
          value: teacher.style || 'Стиль не указан',
        })),
        fromCache,
      })))
      : this.catalog.getPublicTariffs().pipe(map(({ items, fromCache }) => ({
        items: items.map(tariff => ({
          id: tariff.tariffId,
          heading: `${tariff.durationDays} дней`,
          value: tariff.price,
        })),
        fromCache,
      })));

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ items, fromCache }) => {
        this.entries.set(items);
        this.showingSavedData.set(fromCache);
      },
      error: (error: unknown) => {
        this.errorMessage.set(error instanceof Error ? error.message : 'Не удалось загрузить каталог. Попробуйте обновить страницу.');
      },
    });
  }
}
