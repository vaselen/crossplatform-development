import { HttpClient, type HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, type NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, forkJoin, type Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CatalogService, type CatalogTariff, type CatalogTeam } from '../../services/catalog.service';
import { EditForm } from '../edit-form/edit-form';

interface EligibleStudent {
  studentId: number;
  firstName: string;
  lastName: string;
  middleName: string;
  age: number;
}

@Component({
  selector: 'app-subscription-form',
  imports: [FormsModule, EditForm],
  templateUrl: './subscription-form.html',
  styleUrl: '../edit-form/edit-form-fields.css',
})
export class SubscriptionForm implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly catalog = inject(CatalogService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private studentsRequest?: Subscription;

  readonly forStudent = input(false);
  readonly changed = output<void>();
  readonly closed = output<void>();

  protected teamId: number | null = null;
  protected studentId: number | null = null;
  protected tariffId: number | null = null;

  protected readonly teams = signal<CatalogTeam[]>([]);
  protected readonly students = signal<EligibleStudent[]>([]);
  protected readonly tariffs = signal<CatalogTariff[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadingStudents = signal(false);
  protected readonly pendingAction = signal<'save' | null>(null);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    forkJoin({
      teams: this.catalog.getTeams({ onlyAvailable: true }),
      tariffs: this.catalog.getTariffs(),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ teams, tariffs }) => {
        this.teams.set(teams);
        this.tariffs.set(tariffs);
      },
      error: (error: HttpErrorResponse) => this.showError(error, 'Не удалось загрузить команды и тарифы.'),
    });
  }

  protected get purchaseUnavailable(): boolean {
    return this.loading() || this.loadingStudents() ||
      this.teamId === null || this.tariffId === null || (!this.forStudent() && this.studentId === null);
  }

  protected selectTeam(teamId: number | null): void {
    if (this.pendingAction()) {
      return;
    }

    this.studentsRequest?.unsubscribe();
    this.teamId = teamId;
    this.studentId = null;
    this.students.set([]);
    this.errorMessage.set('');
    if (teamId === null || this.forStudent()) {
      return;
    }

    this.loadingStudents.set(true);
    this.studentsRequest = this.http.get<EligibleStudent[]>(`/api/admin/teams/${teamId}/eligible-students`).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingStudents.set(false)),
    ).subscribe({
      next: students => this.students.set(students),
      error: (error: HttpErrorResponse) => this.showError(error, 'Не удалось загрузить список учеников.'),
    });
  }

  protected purchase(form: NgForm): void {
    const { teamId, studentId, tariffId } = this;
    if (
      this.pendingAction() || form.invalid || this.loading() || this.loadingStudents() ||
      teamId === null || tariffId === null || (!this.forStudent() && studentId === null)
    ) {
      return;
    }

    this.errorMessage.set('');
    this.pendingAction.set('save');

    const request = this.forStudent()
      ? this.http.post('/api/student/me/subscriptions', { teamId, tariffId })
      : this.http.post('/api/admin/subscriptions', { studentId, teamId, tariffId });

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.pendingAction.set(null)),
    ).subscribe({
      next: () => this.changed.emit(),
      error: (error: HttpErrorResponse) => this.showError(error, 'Не удалось оформить абонемент.'),
    });
  }

  private showError(error: HttpErrorResponse, fallback: string): void {
    if (error.status === 401) {
      this.auth.logout();
      void this.router.navigateByUrl('/login');
      return;
    }

    const message = error.error?.title;
    this.errorMessage.set(typeof message === 'string' ? message : fallback);
  }
}
