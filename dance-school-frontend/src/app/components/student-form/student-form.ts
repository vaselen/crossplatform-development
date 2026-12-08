import { formatDate } from '@angular/common';
import { HttpClient, type HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, type NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, type Observable } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { EditForm, type FormAction } from '../edit-form/edit-form';

export interface EditableStudent {
  studentId: number;
  firstName: string;
  lastName: string;
  middleName: string;
  dateOfBirth: string;
  phone: string;
}

type StudentDraft = Omit<EditableStudent, 'studentId'>;

@Component({
  selector: 'app-student-form',
  imports: [FormsModule, EditForm],
  templateUrl: './student-form.html',
  styleUrl: '../edit-form/edit-form-fields.css',
})
export class StudentForm implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly url = '/api/admin/students';

  readonly student = input<EditableStudent | null>(null);
  readonly ownProfile = input(false);
  readonly changed = output<void>();
  readonly cancelled = output<void>();

  protected draft: StudentDraft = {
    firstName: '',
    lastName: '',
    middleName: '',
    dateOfBirth: '',
    phone: '',
  };

  protected readonly today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
  protected readonly pendingAction = signal<FormAction | null>(null);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    const student = this.student();
    if (student) {
      const { firstName, lastName, middleName, dateOfBirth, phone } = student;
      this.draft = { firstName, lastName, middleName, dateOfBirth, phone };
    }
  }

  protected get birthDateInvalid(): boolean {
    const date = this.draft.dateOfBirth;
    return date !== '' && (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= '0001-01-01' || date > this.today
    );
  }

  protected get phoneFormatInvalid(): boolean {
    if (!this.ownProfile() || this.draft.phone === this.student()?.phone) {
      return false;
    }

    const phone = this.draft.phone.trim();
    const digits = phone.replace(/\D/g, '');
    const formattedNumber = /^\+?(?:\d|\(\d+\))(?:[ -]?(?:\d|\(\d+\)))*$/;
    return phone !== '' && (!formattedNumber.test(phone) || digits.length < 10 || digits.length > 15);
  }

  protected save(form: NgForm): void {
    if (this.pendingAction() || form.invalid || this.birthDateInvalid || this.phoneFormatInvalid) {
      return;
    }

    const student = this.student();
    const { dateOfBirth } = this.draft;
    const firstName = this.draft.firstName.trim();
    const lastName = this.draft.lastName.trim();
    const phone = this.ownProfile() && this.draft.phone === student?.phone
      ? this.draft.phone
      : this.draft.phone.trim();
    if (!firstName || !lastName || !dateOfBirth || phone.length > 20) {
      return;
    }

    const data: StudentDraft = {
      firstName,
      lastName,
      middleName: this.draft.middleName.trim(),
      dateOfBirth,
      phone,
    };
    if (this.ownProfile()) {
      if (student) {
        this.send(this.http.put<void>('/api/student/me', data), 'save');
      }
      return;
    }

    const request = student
      ? this.http.put<void>(`${this.url}/${student.studentId}`, data)
      : this.http.post<EditableStudent>(this.url, data);
    this.send(request, 'save');
  }

  protected deleteStudent(): void {
    const student = this.student();
    if (this.ownProfile() || !student || this.pendingAction()) {
      return;
    }

    const name = [student.lastName, student.firstName, student.middleName].filter(Boolean).join(' ');
    if (!window.confirm(`Удалить ученика «${name}»? Это действие нельзя отменить.`)) {
      return;
    }

    this.send(this.http.delete<void>(`${this.url}/${student.studentId}`), 'delete');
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
          ? 'Не удалось сохранить ученика.'
          : 'Не удалось удалить ученика.';
        this.errorMessage.set(typeof message === 'string' ? message : fallback);
      },
    });
  }
}
