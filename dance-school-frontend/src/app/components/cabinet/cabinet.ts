import { HttpClient, type HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal, computed, LOCALE_ID } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize, type Subscription } from 'rxjs';
import { AuthService, type Account } from '../../services/auth.service';
import { cabinets, type CabinetSection } from './cabinet-sections';
import { DatePipe, formatDate } from '@angular/common';
import { DataTable, type TableRow, type TableColumn } from '../data-table/data-table';
import { DataCard, type CardStatus } from '../data-card/data-card';
import { TeamForm, type EditableTeam } from '../team-form/team-form';
import { TeacherForm, type EditableTeacher } from '../teacher-form/teacher-form';
import { StudentForm, type EditableStudent } from '../student-form/student-form';
import { TariffForm, type Tariff } from '../tariff-form/tariff-form';
import { SubscriptionForm } from '../subscription-form/subscription-form';
import { AccountForm } from '../account-form/account-form';

type CabinetRow = Record<string, string | number | boolean | null>;
type CabinetEditor =
  | { idField: 'teamId'; record: EditableTeam | null }
  | { idField: 'teacherId'; record: EditableTeacher | null }
  | { idField: 'studentId'; record: EditableStudent | null }
  | { idField: 'tariffId'; record: Tariff | null }
  | { idField: 'subscriptionId'; record: null }
  | { idField: 'userId'; record: Account | null };

@Component({
  selector: 'app-cabinet',
  imports: [DatePipe, DataTable, DataCard, TeamForm, TeacherForm, StudentForm, TariffForm, SubscriptionForm, AccountForm],
  styleUrl: './cabinet.css',
  templateUrl: './cabinet.html',
})
export class Cabinet implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);
  private readonly activeSession = this.auth.getActiveSession();
  private request?: Subscription;
  private rosterRequest?: Subscription;

  protected readonly cabinet = this.activeSession ? cabinets[this.activeSession.account.role] : null;
  protected readonly addLabels: Record<CabinetEditor['idField'], string> = {
    teamId: 'Добавить команду',
    teacherId: 'Добавить преподавателя',
    studentId: 'Добавить ученика',
    tariffId: 'Добавить тариф',
    subscriptionId: 'Оформить абонемент',
    userId: 'Добавить аккаунт',
  };

  protected readonly menuOpen = signal(true);
  protected readonly editor = signal<CabinetEditor | null>(null);
  protected readonly activeSection = signal<CabinetSection | null>(null);
  protected readonly rows = signal<CabinetRow[]>([]);
  protected readonly subscriptionView = signal<'cards' | 'table'>('table');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly cancellingSubscription = signal(false);
  protected readonly subscriptionActionError = signal('');
  protected readonly teamRoster = signal<{
    name: string;
    rows: TableRow[] | null;
    error: string;
  } | null>(null);

  protected readonly rosterColumns: TableColumn[] = [
    ['lastName', 'Фамилия'],
    ['firstName', 'Имя'],
    ['middleName', 'Отчество'],
    ['age', 'Возраст'],
    ['endDate', 'Абонемент до', 'date'],
  ];

  protected readonly cancellableSubscriptionIds = computed(() => {
    const ids = new Set<number>();
    for (const row of this.rows()) {
      const id = row['subscriptionId'];
      if (typeof id === 'number' && row['isActiveNow'] === true && row['isCancelled'] === false) {
        ids.add(id);
      }
    }
    return ids;
  });

  protected readonly tableRows = computed(() => {
    const section = this.activeSection();

    if (!section || section.profile) {
      return [];
    }

    return this.rows().map(row => {
      const tableRow: TableRow = {};

      for (const [field, , format] of section.columns) {
        tableRow[field] = format === 'date'
          ? this.dateValue(row, field)
          : this.displayValue(row, field);
      }
      const idField = section.showTeamMembers ? 'teamId' : section.editableId;
      const id = idField ? row[idField] : null;
      if (typeof id === 'number') {
        tableRow['id'] = id;
        if (section.editableId === 'teacherId' || section.editableId === 'studentId') {
          tableRow['name'] = [row['lastName'], row['firstName'], row['middleName']].filter(Boolean).join(' ');
        } else if (section.editableId === 'tariffId') {
          tableRow['name'] = `тариф №${id}`;
        } else if (section.editableId === 'subscriptionId') {
          tableRow['name'] = `абонемент №${id}`;
        } else if (section.editableId === 'userId') {
          tableRow['name'] = tableRow['login'];
        }
      }

      return tableRow;
    });
  });

  protected readonly subscriptionCards = computed(() => {
    if (this.activeSection()?.cardView !== 'subscriptions') {
      return [];
    }

    return this.rows().map(row => ({
      id: typeof row['subscriptionId'] === 'number' ? row['subscriptionId'] : null,
      heading: String(this.displayValue(row, 'teamName')),
      fields: [
        { label: 'Цена', value: this.displayValue(row, 'tariffPrice') },
        { label: 'Окончание', value: this.formatCardDate(row, 'endDate') },
      ],
      status: this.subscriptionStatus(row),
      details: [
        { label: 'Дата оформления', value: this.formatCardDate(row, 'purchaseDate') },
      ],
    }));
  });

  ngOnInit(): void {
    const firstSection = this.cabinet?.sections[0];

    if (!firstSection) {
      void this.router.navigateByUrl('/login');
      return;
    }

    this.openSection(firstSection);
  }

  protected openSection(section: CabinetSection): void {
    this.closeTeamRoster();
    this.editor.set(null);
    this.request?.unsubscribe();
    this.activeSection.set(section);
    this.rows.set([]);
    this.errorMessage.set('');
    this.subscriptionActionError.set('');
    this.loading.set(true);

    this.request = this.http.get<CabinetRow | CabinetRow[]>(section.url).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (result) => {
        this.rows.set(Array.isArray(result) ? result : [result]);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);

        if (error.status === 401) {
          this.auth.logout();
          void this.router.navigateByUrl('/login');
        } else if (error.status === 403) {
          this.errorMessage.set('У вас нет доступа к этим данным.');
        } else {
          this.errorMessage.set('Не удалось загрузить раздел.');
        }
      },
    });
  }

  protected openProfileEditor(): void {
    const profile = this.rows()[0];
    if (!this.activeSection()?.profile || !profile || this.editor()) {
      return;
    }

    const role = this.activeSession?.account.role;
    if (role === 'Student') {
      this.editStudent(profile);
    } else if (role === 'Teacher') {
      this.editTeacher(profile);
    }
  }

  protected addRecord(): void {
    const idField = this.activeSection()?.editableId;
    if (!idField || this.editor() || (idField === 'subscriptionId' && this.cancellingSubscription())) {
      return;
    }

    if (idField === 'subscriptionId') {
      this.subscriptionActionError.set('');
    }

    this.editor.set({ idField, record: null });
  }

  protected editRecord(id: string | number): void {
    const section = this.activeSection();

    if (section?.showTeamMembers && typeof id === 'number') {
      this.openTeamRoster(id);
      return;
    }

    const idField = section?.editableId;
    if (!idField || this.editor()) {
      return;
    }

    const row = this.rows().find(item => item[idField] === id);
    if (!row) {
      return;
    }

    if (idField === 'teamId') {
      this.editTeam(row);
    } else if (idField === 'teacherId') {
      this.editTeacher(row);
    } else if (idField === 'studentId') {
      this.editStudent(row);
    } else if (idField === 'tariffId') {
      this.editTariff(row);
    } else if (idField === 'userId') {
      this.editAccount(row);
    } else if (typeof id === 'number' && this.cancellableSubscriptionIds().has(id)) {
      this.cancelSubscription(id, row);
    }
  }

  private openTeamRoster(teamId: number): void {
    const name = this.rows().find(row => row['teamId'] === teamId)?.['name'];
    if (typeof name !== 'string') {
      return;
    }

    this.rosterRequest?.unsubscribe();
    this.teamRoster.set({ name, rows: null, error: '' });

    this.rosterRequest = this.http.get<TableRow[]>(`/api/teacher/teams/${teamId}/students`).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: rows => this.teamRoster.set({ name, rows, error: '' }),
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.auth.logout();
          void this.router.navigateByUrl('/login');
          return;
        }

        this.teamRoster.set({
          name,
          rows: null,
          error: 'Не удалось загрузить состав команды.',
        });
      },
    });
  }

  protected closeTeamRoster(): void {
    this.rosterRequest?.unsubscribe();
    this.teamRoster.set(null);
  }

  private editTeam(team: CabinetRow): void {
    const { teamId, name, teacherId, minAge, maxAge, maxStudents } = team;

    if (
      typeof teamId === 'number' &&
      typeof name === 'string' &&
      typeof teacherId === 'number' &&
      typeof minAge === 'number' &&
      typeof maxAge === 'number' &&
      typeof maxStudents === 'number'
    ) {
      this.editor.set({ idField: 'teamId', record: { teamId, name, teacherId, minAge, maxAge, maxStudents } });
    }
  }

  private editTeacher(teacher: CabinetRow): void {
    const { teacherId, firstName, lastName, middleName, dateOfBirth, style, rating } = teacher;

    if (
      typeof teacherId === 'number' &&
      typeof firstName === 'string' &&
      typeof lastName === 'string' &&
      typeof dateOfBirth === 'string' &&
      typeof style === 'string' &&
      typeof rating === 'number'
    ) {
      this.editor.set({
        idField: 'teacherId',
        record: { teacherId, firstName, lastName, middleName: typeof middleName === 'string' ? middleName : '', dateOfBirth, style, rating },
      });
    }
  }

  private editStudent(student: CabinetRow): void {
    const { studentId, firstName, lastName, middleName, dateOfBirth, phone } = student;

    if (
      typeof studentId === 'number' &&
      typeof firstName === 'string' &&
      typeof lastName === 'string' &&
      typeof dateOfBirth === 'string'
    ) {
      this.editor.set({
        idField: 'studentId',
        record: {
          studentId, firstName, lastName, dateOfBirth,
          middleName: typeof middleName === 'string' ? middleName : '',
          phone: typeof phone === 'string' ? phone : '',
        },
      });
    }
  }

  private editTariff(tariff: CabinetRow): void {
    const { tariffId, durationDays, price, isArchive } = tariff;

    if (
      typeof tariffId === 'number' &&
      typeof durationDays === 'number' &&
      typeof price === 'number' &&
      typeof isArchive === 'boolean'
    ) {
      this.editor.set({ idField: 'tariffId', record: { tariffId, durationDays, price, isArchive } });
    }
  }

  private editAccount(account: CabinetRow): void {
    const { userId, login, role, studentId, teacherId } = account;

    if (
      typeof userId === 'number' && typeof login === 'string' &&
      (role === 'Student' || role === 'Teacher' || role === 'Admin')
    ) {
      this.editor.set({
        idField: 'userId',
        record: {
          userId,
          login,
          role,
          studentId: typeof studentId === 'number' ? studentId : null,
          teacherId: typeof teacherId === 'number' ? teacherId : null,
        },
      });
    }
  }

  private cancelSubscription(id: number, row: CabinetRow): void {
    const section = this.activeSection();
    if (section?.editableId !== 'subscriptionId' || this.cancellingSubscription()) {
      return;
    }

    const student = this.displayValue(row, 'studentName');
    const team = this.displayValue(row, 'teamName');
    const subscription = section.cardView === 'subscriptions'
      ? `абонемент в команду «${team}»`
      : `абонемент ученика «${student}» в команде «${team}»`;
    if (!window.confirm(`Отменить ${subscription}? Восстановить его будет нельзя.`)) {
      return;
    }

    this.subscriptionActionError.set('');
    this.cancellingSubscription.set(true);
    this.http.post(`${section.url}/${id}/cancel`, null).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.cancellingSubscription.set(false)),
    ).subscribe({
      next: () => {
        if (this.activeSection() === section) {
          this.reloadEditableSection();
        }
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.auth.logout();
          void this.router.navigateByUrl('/login');
        } else if (this.activeSection() === section) {
          const message = error.error?.title;
          this.subscriptionActionError.set(typeof message === 'string' ? message : 'Не удалось отменить абонемент.');
        }
      },
    });
  }

  protected reloadEditableSection(): void {
    const section = this.activeSection();

    if (section?.editableId || section?.profile) {
      this.openSection(section);
    }
  }

  protected dateValue(row: CabinetRow, field: string): string | null {
    const value = row[field];
    return typeof value === 'string' && value !== '' ? value : null;
  }

  private formatCardDate(row: CabinetRow, field: string): string {
    const value = this.dateValue(row, field);
    return value ? formatDate(value, 'dd.MM.yyyy', this.locale) : '—';
  }

  private subscriptionStatus(row: CabinetRow): CardStatus {
    if (row['isCancelled']) {
      return { text: 'Отменён', tone: 'pink' };
    }

    return row['isActiveNow']
      ? { text: 'Действует', tone: 'lavender' }
      : { text: 'Истёк', tone: 'pink' };
  }

  protected displayValue(row: CabinetRow, field: string): string | number {
    if (field === 'ageRange') {
      const minAge = row['minAge'];
      const maxAge = row['maxAge'];

      return typeof minAge === 'number' && typeof maxAge === 'number'
        ? `${minAge}–${maxAge} лет`
        : '—';
    }
    if (field === 'subscriptionStatus') {
      return this.subscriptionStatus(row).text;
    }

    const value = row[field];
    if (typeof value === 'boolean') {
      if (field === 'isArchive') {
        return value ? 'В архиве' : 'Действует';
      }
      return value ? 'Да' : 'Нет';
    }

    return value == null || value === '' ? '—' : value;
  }
}
