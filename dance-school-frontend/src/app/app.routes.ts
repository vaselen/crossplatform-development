import { Routes } from '@angular/router';
import { Catalog } from './components/catalog/catalog';
import { CatalogList } from './components/catalog-list/catalog-list';
import { Login } from './components/login/login';
import { authGuard } from './guards/auth.guard';
import { Cabinet } from './components/cabinet/cabinet';
import { Register } from './components/register/register';

export const routes: Routes = [
  { path: '', component: Catalog },
  { path: 'teachers', component: CatalogList, data: { section: 'teachers' } },
  { path: 'tariffs', component: CatalogList, data: { section: 'tariffs' } },
  { path: 'login', component: Login },
  { path: 'register', component: Register },
  { path: 'cabinet', component: Cabinet, canActivate: [authGuard] },
];
