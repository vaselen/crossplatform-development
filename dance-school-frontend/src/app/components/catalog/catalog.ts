import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {CatalogService, type CatalogTeacher, type CatalogTeam, type TeamFilters,} from '../../services/catalog.service';
import { DataTable, type TableColumn, type TableRow } from '../data-table/data-table';
import { DataCard, type CardField, type CardStatus } from '../data-card/data-card';

interface TeamCard extends CatalogTeam {
  style: string;
}

type SortColumn = 'name' | 'freeSlots';

@Component({
  selector: 'app-catalog',
  imports: [FormsModule, DataTable, DataCard],
  styleUrl: './catalog.css',
  templateUrl: './catalog.html',
})
export class Catalog implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly teams = signal<TeamCard[]>([]);
  protected readonly teachers = signal<CatalogTeacher[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly showingSavedData = signal(false);

  protected readonly search = signal('');
  protected readonly filtersOpen = signal(false);
  protected readonly filterCount = signal(0);

  protected teacherId: number | null = null;
  protected age: number | null = null;
  protected onlyAvailable = false;

  protected readonly view = signal<'cards' | 'table'>('cards');
  protected readonly sortColumn = signal<SortColumn>('name');
  protected readonly ascending = signal(true);

  protected readonly visibleTeams = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('ru');
    return this.teams().filter(team => team.name.toLocaleLowerCase('ru').includes(query));
  });

  protected readonly sortedTeams = computed(() => {
    const column = this.sortColumn();
    const direction = this.ascending() ? 1 : -1;

    return [...this.visibleTeams()].sort((first, second) => {
      const result = column === 'name'
        ? first.name.localeCompare(second.name, 'ru')
        : first.freeSlots - second.freeSlots;
      return result * direction;
    });
  });

  protected readonly cardItems = computed(() =>
    this.visibleTeams().map(team => {
      const hasPlaces = team.freeSlots > 0;

      const status: CardStatus = {
        text: hasPlaces ? 'Есть места' : 'Мест нет',
        tone: hasPlaces ? 'lavender' : 'pink',
      };

      const details: CardField[] = [
        { label: 'Преподаватель', value: team.teacherName },
      ];

      if (hasPlaces) {
        details.push({ label: 'Свободных мест', value: team.freeSlots });
      }

      return {
        id: team.teamId,
        heading: team.name,
        fields: [
          { label: 'Стиль', value: team.style },
          { label: 'Возраст', value: `${team.minAge}–${team.maxAge} лет` },
        ],
        status,
        details,
      };
    }),
  );

  protected readonly tableColumns: TableColumn[] = [
    ['name', 'Название'],
    ['style', 'Стиль'],
    ['teacherName', 'Преподаватель'],
    ['ageRange', 'Возраст'],
    ['freeSlots', 'Свободные места'],
  ];

  protected readonly tableRows = computed<TableRow[]>(() =>
    this.sortedTeams().map(team => ({
      id: team.teamId,
      name: team.name,
      style: team.style,
      teacherName: team.teacherName,
      ageRange: `${team.minAge}–${team.maxAge} лет`,
      freeSlots: team.freeSlots,
    })),
  );

  ngOnInit(): void {
    this.loadTeams();
  }

  protected applyFilters(): void {
    if (this.loading()) {
      return;
    }

    this.loadTeams({
      teacherId: this.teacherId ?? undefined,
      age: this.age ?? undefined,
      onlyAvailable: this.onlyAvailable,
    });
  }

  protected resetFilters(): void {
    this.teacherId = null;
    this.age = null;
    this.onlyAvailable = false;
    this.applyFilters();
  }

  protected sortBy(column: string): void {
    if (column !== 'name' && column !== 'freeSlots') {
      return;
    }

    if (this.sortColumn() === column) {
      this.ascending.update(ascending => !ascending);
    } else {
      this.sortColumn.set(column);
      this.ascending.set(true);
    }
  }

  private loadTeams(filters: TeamFilters = {}): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.filterCount.set(
      Number(filters.teacherId !== undefined) +
      Number(filters.age !== undefined) +
      Number(filters.onlyAvailable === true),
    );

    forkJoin({
      teams: this.catalogService.getPublicTeams(filters),
      teachers: this.catalogService.getPublicTeachers(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ teams, teachers }) => {
        this.showingSavedData.set(teams.fromCache || teachers.fromCache);
        this.teachers.set(teachers.items);
        this.teams.set(teams.items.map(team => ({
          ...team,
          style: teachers.items.find(teacher => teacher.teacherId === team.teacherId)?.style || 'Стиль не указан',
        })));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.showingSavedData.set(false);
        this.errorMessage.set(error instanceof Error ? error.message : 'Не удалось загрузить каталог. Попробуйте обновить страницу.');
        this.loading.set(false);
      },
    });
  }
}
