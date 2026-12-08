import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { catchError, map, of, throwError, timeout, TimeoutError, type Observable } from 'rxjs';

export interface CatalogTeam {
  teamId: number;
  name: string;
  teacherId: number;
  teacherName: string;
  minAge: number;
  maxAge: number;
  freeSlots: number;
}

export interface CatalogTeacher {
  teacherId: number;
  firstName: string;
  lastName: string;
  middleName: string;
  style: string;
}

export interface CatalogTariff {
  tariffId: number;
  durationDays: number;
  price: number;
}

export interface TeamFilters {
  teacherId?: number;
  age?: number;
  onlyAvailable?: boolean;
}

export interface CatalogSnapshot<T> {
  items: T[];
  fromCache: boolean;
}

type CatalogSection = 'teams' | 'teachers' | 'tariffs';

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);

  getTeams(filters: TeamFilters = {}) {
    let params = new HttpParams();

    if (filters.teacherId !== undefined) {
      params = params.set('teacherId', filters.teacherId);
    }
    if (filters.age !== undefined) {
      params = params.set('age', filters.age);
    }
    if (filters.onlyAvailable) {
      params = params.set('onlyAvailable', true);
    }

    return this.http.get<CatalogTeam[]>('/api/catalog/teams', { params });
  }

  getTeachers() {
    return this.http.get<CatalogTeacher[]>('/api/catalog/teachers');
  }

  getTariffs() {
    return this.http.get<CatalogTariff[]>('/api/catalog/tariffs');
  }

  getPublicTeams(filters: TeamFilters = {}) {
    const { teacherId, age, onlyAvailable } = filters;
    const hasFilters = teacherId !== undefined || age !== undefined || onlyAvailable;
    const filterSaved = hasFilters ? (teams: CatalogTeam[]) => teams.filter(team =>
      (teacherId === undefined || team.teacherId === teacherId) &&
      (age === undefined || (team.minAge <= age && age <= team.maxAge)) &&
      (!onlyAvailable || team.freeSlots > 0),
    ) : undefined;

    return this.loadPublic('teams', this.getTeams(filters), filterSaved);
  }

  getPublicTeachers() {
    return this.loadPublic('teachers', this.getTeachers());
  }

  getPublicTariffs() {
    return this.loadPublic('tariffs', this.getTariffs());
  }

  private loadPublic<T>(section: CatalogSection, request: Observable<T[]>, filterSaved?: (items: T[]) => T[]): Observable<CatalogSnapshot<T>> {
    const key = `dance-school-catalog-v1:${section}`;

    return request.pipe(
      timeout({ first: 4000 }),
      map(items => {
        // A filtered response must not replace the complete snapshot.
        if (!filterSaved) {
          try {
            localStorage.setItem(key, JSON.stringify(items));
          } catch {
            // The online catalog still works when local storage is unavailable.
          }
        }
        return { items, fromCache: false };
      }),
      catchError((error: unknown) => {
        const unavailable = error instanceof TimeoutError ||
          (error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500));
        if (!unavailable) {
          return throwError(() => error);
        }

        try {
          const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
          if (Array.isArray(saved)) {
            const items = saved as T[];
            return of({ items: filterSaved ? filterSaved(items) : items, fromCache: true });
          }
        } catch {
          // Browsers may disable storage, and a saved snapshot may be unreadable.
        }

        return throwError(() => new Error('Сохранённой копии пока нет. Откройте раздел при доступном сервере.'));
      }),
    );
  }
}
