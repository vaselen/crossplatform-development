import { formatDate } from '@angular/common';
import { HttpClient, type HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, type NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, type Observable } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { EditForm, type FormAction } from '../edit-form/edit-form';

export interface EditableTeacher {
  teacherId: number;
  firstName: string;
  lastName: string;
  middleName: string;
  dateOfBirth: string;
  style: string;
  rating: number;
}

type TeacherDraft = Omit<EditableTeacher, 'teacherId' | 'rating'> & { rating: number | null };

@Component({
  selector: 'app-teacher-form',
  imports: [FormsModule, EditForm],
  templateUrl: './teacher-form.html',
  styleUrl: '../edit-form/edit-form-fields.css',
})
export class TeacherForm implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly url = '/api/admin/teachers';

  readonly teacher = input<EditableTeacher | null>(null);
  readonly ownProfile = input(false);
  readonly changed = output<void>();
  readonly cancelled = output<void>();

  protected draft: TeacherDraft = {
    firstName: '',
    lastName: '',
    middleName: '',
    dateOfBirth: '',
    style: '',
    rating: null,
  };

  protected readonly today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
  protected readonly pendingAction = signal<FormAction | null>(null);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    const teacher = this.teacher();
    if (teacher) {
      const { firstName, lastName, middleName, dateOfBirth, style, rating } = teacher;
      this.draft = { firstName, lastName, middleName, dateOfBirth, style, rating };
    }
  }

  protected get birthDateInvalid(): boolean {
    const date = this.draft.dateOfBirth;
    return date !== '' && (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= '0001-01-01' || date > this.today
    );
  }

  protected get ratingInvalid(): boolean {
    const rating = this.draft.rating;
    return !this.ownProfile() && rating !== null && (
      !Number.isFinite(rating) || rating < 0 || rating > 9.99 || Number(rating.toFixed(2)) !== rating
    );
  }

  protected save(form: NgForm): void {
    if (this.pendingAction() || form.invalid || this.birthDateInvalid || this.ratingInvalid) {
      return;
    }

    const { dateOfBirth, rating } = this.draft;
    const firstName = this.draft.firstName.trim();
    const lastName = this.draft.lastName.trim();
    if (!firstName || !lastName || !dateOfBirth) {
      return;
    }

    const data = {
      firstName,
      lastName,
      middleName: this.draft.middleName.trim(),
      dateOfBirth,
      style: this.draft.style.trim(),
    };
    const teacher = this.teacher();
    if (this.ownProfile()) {
      if (teacher) {
        this.send(this.http.put<void>('/api/teacher/me', data), 'save');
      }
      return;
    }

    if (rating === null) {
      return;
    }

    const request = teacher
      ? this.http.put<void>(`${this.url}/${teacher.teacherId}`, { ...data, rating })
      : this.http.post<EditableTeacher>(this.url, { ...data, rating });
    this.send(request, 'save');
  }

  protected deleteTeacher(): void {
    const teacher = this.teacher();
    if (this.ownProfile() || !teacher || this.pendingAction()) {
      return;
    }

    const name = [teacher.lastName, teacher.firstName, teacher.middleName].filter(Boolean).join(' ');
    if (!window.confirm(`Удалить преподавателя «${name}»? Это действие нельзя отменить.`)) {
      return;
    }

    this.send(this.http.delete<void>(`${this.url}/${teacher.teacherId}`), 'delete');
  }

  private send(request: Observable<unknown>, action: FormAction): void {
    this.errorMessage.set('');
    this.pendingAction.set(action);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.pendingAction.set(null)),
    ).subscribe({
      next: () => this.changed.emit(),
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.auth.logout();
          void this.router.navigateByUrl('/login');
          return;
        }

        const message = error.error?.detail ?? error.error?.title;
        if (this.ownProfile()) {
          this.errorMessage.set(typeof message === 'string' && message ? message : 'Не удалось сохранить профиль.');
          return;
        }
        const fallback = action === 'save'
          ? 'Не удалось сохранить преподавателя.'
          : 'Не удалось удалить преподавателя.';
        this.errorMessage.set(typeof message === 'string' ? message : fallback);
      },
    });
  }
}
