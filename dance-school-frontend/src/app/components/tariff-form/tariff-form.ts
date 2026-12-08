import { HttpClient, type HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, type NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, type Observable } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { EditForm, type FormAction } from '../edit-form/edit-form';

export interface Tariff {
  tariffId: number;
  durationDays: number;
  price: number;
  isArchive: boolean;
}

@Component({
  selector: 'app-tariff-form',
  imports: [FormsModule, EditForm],
  templateUrl: './tariff-form.html',
  styleUrl: '../edit-form/edit-form-fields.css',
})
export class TariffForm {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly url = '/api/admin/tariffs';

  readonly tariff = input<Tariff | null>(null);
  readonly changed = output<void>();
  readonly cancelled = output<void>();

  protected durationDays: number | null = null;
  protected price: number | null = null;
  protected readonly maxDuration = 2_147_483_647;
  protected readonly maxPrice = 99_999_999.99;
  protected readonly pendingAction = signal<FormAction | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly formattedPrice = computed(() =>
    this.tariff()?.price.toLocaleString('ru-RU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) ?? '',
  );

  protected get durationInvalid(): boolean {
    const days = this.durationDays;
    return days !== null && (!Number.isInteger(days) || days < 1 || days > this.maxDuration);
  }

  protected get priceInvalid(): boolean {
    const price = this.price;
    return price !== null && (
      !Number.isFinite(price) || price < 0 || price > this.maxPrice || Number(price.toFixed(2)) !== price
    );
  }

  protected get archiveActionLabel(): string | null {
    const tariff = this.tariff();
    if (!tariff) {
      return null;
    }

    if (this.pendingAction() === 'extra') {
      return tariff.isArchive ? 'Восстанавливаем…' : 'Архивируем…';
    }

    return tariff.isArchive ? 'Восстановить' : 'Архивировать';
  }

  protected save(form: NgForm): void {
    const { durationDays, price } = this;
    if (
      this.tariff() || this.pendingAction() || form.invalid || durationDays === null || price === null ||
      this.durationInvalid || this.priceInvalid
    ) {
      return;
    }

    this.send(this.http.post<Tariff>(this.url, { durationDays, price }), 'save', 'Не удалось создать тариф.');
  }

  protected changeArchiveStatus(): void {
    const tariff = this.tariff();
    if (!tariff || this.pendingAction()) {
      return;
    }

    const operation = tariff.isArchive ? 'restore' : 'archive';
    const fallback = tariff.isArchive ? 'Не удалось восстановить тариф.' : 'Не удалось архивировать тариф.';
    this.send(this.http.post<void>(`${this.url}/${tariff.tariffId}/${operation}`, null), 'extra', fallback);
  }

  protected deleteTariff(): void {
    const tariff = this.tariff();
    if (!tariff || this.pendingAction()) {
      return;
    }

    if (!window.confirm(`Удалить тариф на ${tariff.durationDays} дн. с ценой ${this.formattedPrice()}? Это действие нельзя отменить.`)) {
      return;
    }

    this.send(this.http.delete<void>(`${this.url}/${tariff.tariffId}`), 'delete', 'Не удалось удалить тариф.');
  }

  private send(request: Observable<unknown>, action: FormAction, fallback: string): void {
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

        const message = error.error?.title;
        this.errorMessage.set(typeof message === 'string' ? message : fallback);
      },
    });
  }
}
