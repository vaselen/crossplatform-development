import { formatDate } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, type NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService, type RegisterStudentFormData } from '../../services/auth.service';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink],
  styleUrl: './register.css',
  templateUrl: './register.html',
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly data: RegisterStudentFormData = {
    firstName: '',
    lastName: '',
    middleName: '',
    dateOfBirth: '',
    phone: '',
    login: '',
    password: '',
  };

  protected readonly today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal('');

  protected get birthDateInvalid(): boolean {
    const date = this.data.dateOfBirth;
    return date !== '' && (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= '0001-01-01' || date > this.today
    );
  }

  protected register(form: NgForm): void {
    if (form.invalid || this.birthDateInvalid || this.submitting()) {
      return;
    }

    this.errorMessage.set('');
    this.submitting.set(true);

    this.auth.registerStudent({ ...this.data }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.submitting.set(false)),
    ).subscribe({
      next: () => {
        this.data.password = '';
        void this.router.navigateByUrl('/cabinet');
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 409) {
          const message = error.error?.title;
          this.errorMessage.set(
            typeof message === 'string' ? message : 'Попробуйте выбрать другой логин.',
          );
        } else if (error.status === 400) {
          this.errorMessage.set('Проверьте данные в форме.');
        } else if (error.status === 0) {
          this.errorMessage.set('Не удалось связаться с сервером.');
        } else {
          this.errorMessage.set('Не удалось зарегистрироваться. Попробуйте ещё раз.');
        }
      },
    });
  }
}
