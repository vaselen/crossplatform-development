import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { defer, switchMap, tap } from 'rxjs';

interface LoginCredentials {
  login: string;
  password: string;
}

export interface RegisterStudentFormData {
  firstName: string;
  lastName: string;
  middleName: string;
  dateOfBirth: string;
  phone: string;
  login: string;
  password: string;
}

export type AccountRole = 'Student' | 'Teacher' | 'Admin';

export interface Account {
  userId: number;
  login: string;
  role: AccountRole;
  studentId: number | null;
  teacherId: number | null;
}

type CreateAccountFormData = Omit<Account, 'userId'> & { password: string };

interface AuthResponse {
  token: string;
  expiresAt: string;
  account: Account;
}

const sessionStorageKey = 'dance-school-session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly currentSession = signal<AuthResponse | null>(null);

  readonly session = this.currentSession.asReadonly();

  constructor() {
    try {
      const savedSession = sessionStorage.getItem(sessionStorageKey);

      if (savedSession !== null) {
        this.currentSession.set(JSON.parse(savedSession) as AuthResponse | null);
        this.getActiveSession();
      }
    } catch {
      this.logout();
    }
  }

  login({ login, password }: LoginCredentials) {
    return this.postWithPassword<AuthResponse>('/api/auth/login', password, { login }).pipe(
      tap(response => this.setSession(response)),
    );
  }

  registerStudent({ password, ...profile }: RegisterStudentFormData) {
    return this.postWithPassword<AuthResponse>('/api/auth/register', password, profile).pipe(
      tap(response => this.setSession(response)),
    );
  }

  createAccount({ password, ...account }: CreateAccountFormData) {
    return this.postWithPassword<Account>('/api/admin/accounts', password, account);
  }

  getActiveSession(): AuthResponse | null {
    const session = this.session();

    if (session?.token && session.account && Date.parse(session.expiresAt) > Date.now()) {
      return session;
    }

    this.logout();
    return null;
  }

  logout(): void {
    this.setSession(null);
  }

  private postWithPassword<T>(url: string, password: string, fields: object) {
    return defer(async () => {
      const bytes = new TextEncoder().encode(password);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    }).pipe(
      switchMap(passwordDigest => this.http.post<T>(url, { ...fields, passwordDigest })),
    );
  }

  private setSession(session: AuthResponse | null): void {
    this.currentSession.set(session);

    try {
      if (session) {
        sessionStorage.setItem(sessionStorageKey, JSON.stringify(session));
      } else {
        sessionStorage.removeItem(sessionStorageKey);
      }
    } catch {
      // Если хранилище недоступно, сессия продолжает работать в памяти.
    }
  }
}
