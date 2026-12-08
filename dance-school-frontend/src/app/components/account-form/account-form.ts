import { HttpClient, type HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, type NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, forkJoin, type Observable } from 'rxjs';
import { AuthService, type Account, type AccountRole } from '../../services/auth.service';
import { EditForm, type FormAction } from '../edit-form/edit-form';

interface ProfileName {
  firstName: string;
  lastName: string;
  middleName: string | null;
}

interface ProfileOption {
  id: number;
  name: string;
}

@Component({
  selector: 'app-account-form',
  imports: [FormsModule, EditForm],
  templateUrl: './account-form.html',
  styleUrl: '../edit-form/edit-form-fields.css',
})
export class AccountForm implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly url = '/api/admin/accounts';

  readonly account = input<Account | null>(null);
  readonly changed = output<void>();
  readonly cancelled = output<void>();

  protected login = '';
  protected password = '';
  protected role: AccountRole | null = null;
  protected profileId: number | null = null;

  private readonly students = signal<ProfileOption[]>([]);
  private readonly teachers = signal<ProfileOption[]>([]);
  protected readonly loadingProfiles = signal(true);
  protected readonly profilesError = signal('');
  protected readonly pendingAction = signal<FormAction | null>(null);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    const account = this.account();
    if (account) {
      this.login = account.login;
      this.role = account.role;
      this.profileId = account.role === 'Student' ? account.studentId : account.teacherId;
    }

    const currentId = account?.userId;
    forkJoin({
      accounts: this.http.get<Account[]>(this.url),
      students: this.http.get<(ProfileName & { studentId: number })[]>('/api/admin/students'),
      teachers: this.http.get<(ProfileName & { teacherId: number })[]>('/api/admin/teachers'),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingProfiles.set(false)),
    ).subscribe({
      next: ({ accounts, students, teachers }) => {
        const otherAccounts = accounts.filter(item => item.userId !== currentId);
        const linkedStudents = new Set(otherAccounts.map(item => item.studentId));
        const linkedTeachers = new Set(otherAccounts.map(item => item.teacherId));

        this.students.set(students
          .filter(student => !linkedStudents.has(student.studentId))
          .map(student => ({ id: student.studentId, name: this.profileName(student) })));
        this.teachers.set(teachers
          .filter(teacher => !linkedTeachers.has(teacher.teacherId))
          .map(teacher => ({ id: teacher.teacherId, name: this.profileName(teacher) })));
      },
      error: (error: HttpErrorResponse) => this.showError(error, 'Не удалось загрузить профили.', this.profilesError),
    });
  }

  protected get needsProfile(): boolean {
    return this.role === 'Student' || this.role === 'Teacher';
  }

  protected get profiles(): readonly ProfileOption[] {
    return this.role === 'Student' ? this.students() : this.teachers();
  }

  protected get profileUnavailable(): boolean {
    return this.needsProfile && (
      this.loadingProfiles() || !this.profiles.some(profile => profile.id === this.profileId)
    );
  }

  protected selectRole(role: AccountRole | null): void {
    if (role !== this.role) {
      this.role = role;
      this.profileId = null;
      this.errorMessage.set('');
    }
  }

  protected save(form: NgForm): void {
    const { role, profileId, password } = this;
    const login = this.login.trim();
    const account = this.account();
    if (
      this.pendingAction() || form.invalid || this.profileUnavailable ||
      role === null || !login || login.length > 100 ||
      (!account && (password.length < 8 || !password.trim()))
    ) {
      return;
    }

    const data = {
      login,
      role,
      studentId: role === 'Student' ? profileId : null,
      teacherId: role === 'Teacher' ? profileId : null,
    };
    const request = account
      ? this.http.put<void>(`${this.url}/${account.userId}`, data)
      : this.auth.createAccount({ ...data, password });
    this.send(request, 'save', 'Не удалось сохранить аккаунт.');
  }

  protected deleteAccount(): void {
    const account = this.account();
    if (!account || this.pendingAction()) {
      return;
    }

    if (!window.confirm(`Удалить аккаунт «${account.login}»? Это действие нельзя отменить.`)) {
      return;
    }

    this.send(this.http.delete<void>(`${this.url}/${account.userId}`), 'delete', 'Не удалось удалить аккаунт.');
  }

  private send(request: Observable<unknown>, action: FormAction, fallback: string): void {
    const account = this.account();
    const signedIn = account ? this.auth.getActiveSession()?.account : undefined;
    const ownAccount = account && signedIn && (typeof signedIn.userId === 'number'
      ? signedIn.userId === account.userId
      : signedIn.login === account.login);

    this.errorMessage.set('');
    this.pendingAction.set(action);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.pendingAction.set(null)),
    ).subscribe({
      next: () => {
        this.password = '';
        if (ownAccount) {
          this.returnToLogin();
        } else {
          this.changed.emit();
        }
      },
      error: (error: HttpErrorResponse) => this.showError(error, fallback),
    });
  }

  private showError(error: HttpErrorResponse, fallback: string, target = this.errorMessage): void {
    if (error.status === 401) {
      this.returnToLogin();
      return;
    }

    const message = error.error?.title;
    target.set(typeof message === 'string' ? message : fallback);
  }

  private returnToLogin(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }

  private profileName(profile: ProfileName): string {
    return [profile.lastName, profile.firstName, profile.middleName].filter(Boolean).join(' ');
  }
}
