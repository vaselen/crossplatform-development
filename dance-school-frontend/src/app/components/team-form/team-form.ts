import { HttpClient, type HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, type NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CatalogService, type CatalogTeacher } from '../../services/catalog.service';
import { EditForm, type FormAction } from '../edit-form/edit-form';

interface TeamDraft {
  name: string;
  teacherId: number | null;
  minAge: number | null;
  maxAge: number | null;
  maxStudents: number | null;
}

export interface EditableTeam {
  teamId: number;
  name: string;
  teacherId: number;
  minAge: number;
  maxAge: number;
  maxStudents: number;
}

@Component({
  selector: 'app-team-form',
  imports: [FormsModule, EditForm],
  templateUrl: './team-form.html',
  styleUrl: '../edit-form/edit-form-fields.css',
})
export class TeamForm implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly catalog = inject(CatalogService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly team = input<EditableTeam | null>(null);

  readonly saved = output<void>();
  readonly deleted = output<void>();
  readonly cancelled = output<void>();

  protected draft: TeamDraft = {
    name: '',
    teacherId: null,
    minAge: null,
    maxAge: null,
    maxStudents: null,
  };

  protected readonly teachers = signal<CatalogTeacher[]>([]);
  protected readonly loadingTeachers = signal(true);
  protected readonly teachersLoadFailed = signal(false);
  protected readonly pendingAction = signal<FormAction | null>(null);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    const team = this.team();

    if (team) {
      this.draft = {
        name: team.name,
        teacherId: team.teacherId,
        minAge: team.minAge,
        maxAge: team.maxAge,
        maxStudents: team.maxStudents,
      };
    }
    this.catalog.getTeachers().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingTeachers.set(false)),
    ).subscribe({
      next: teachers => this.teachers.set(teachers),
      error: () => this.teachersLoadFailed.set(true),
    });
  }

  protected get ageRangeInvalid(): boolean {
    const { minAge, maxAge } = this.draft;
    return minAge !== null && maxAge !== null && maxAge < minAge;
  }

  protected save(form: NgForm): void {
    if (this.pendingAction() || this.loadingTeachers() || this.teachers().length === 0) {
      return;
    }

    const name = this.draft.name.trim();
    const { teacherId, minAge, maxAge, maxStudents } = this.draft;

    if (!name || teacherId === null || minAge === null || maxAge === null || maxStudents === null) {
      this.errorMessage.set('Заполните все поля формы.');
      return;
    }

    if (form.invalid) {
      this.errorMessage.set('Проверьте возраст и вместимость. В этих полях нужны целые числа.');
      return;
    }

    if (this.ageRangeInvalid) {
      this.errorMessage.set('Возраст «до» должен быть не меньше возраста «от».');
      return;
    }

    this.errorMessage.set('');
    this.pendingAction.set('save');

    const team = this.team();
    const data = { name, teacherId, minAge, maxAge, maxStudents };
    const url = '/api/admin/teams';

    const request = team
      ? this.http.put(`${url}/${team.teamId}`, data)
      : this.http.post(url, data);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.pendingAction.set(null)),
    ).subscribe({
      next: () => this.saved.emit(),
      error: (error: HttpErrorResponse) => this.showRequestError(error, 'Не удалось сохранить команду.'),
    });
  }

  protected deleteTeam(): void {
    const team = this.team();

    if (!team || this.pendingAction()) {
      return;
    }

    if (!window.confirm(`Удалить команду «${team.name}»? Это действие нельзя отменить.`)) {
      return;
    }

    this.errorMessage.set('');
    this.pendingAction.set('delete');

    this.http.delete<void>(`/api/admin/teams/${team.teamId}`).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.pendingAction.set(null)),
    ).subscribe({
      next: () => this.deleted.emit(),
      error: (error: HttpErrorResponse) => this.showRequestError(error, 'Не удалось удалить команду.'),
    });
  }

  private showRequestError(error: HttpErrorResponse, fallbackMessage: string): void {
    if (error.status === 401) {
      this.auth.logout();
      void this.router.navigateByUrl('/login');
      return;
    }

    const message = error.error?.title;
    this.errorMessage.set(
      typeof message === 'string' ? message : fallbackMessage,
    );
  }
}
