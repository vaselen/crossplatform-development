import type { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, type NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly credentials = {
    login: '',
    password: '',
  };

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal('');

  protected login(form: NgForm): void {
    if (form.invalid || this.submitting()) {
      return;
    }

    this.errorMessage.set('');
    this.submitting.set(true);

    this.auth.login({ ...this.credentials }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.submitting.set(false)),
    ).subscribe({
      next: () => {
        this.credentials.password = '';
        void this.router.navigateByUrl('/cabinet');
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.errorMessage.set('Неверный логин или пароль.');
        } else if (error.status === 0) {
          this.errorMessage.set('Не удалось связаться с сервером.');
        } else {
          this.errorMessage.set('Не удалось войти. Попробуйте ещё раз.');
        }
      },
    });
  }
}