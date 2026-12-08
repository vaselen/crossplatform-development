import type { TableColumn as Column } from '../../components/data-table/data-table';

export interface CabinetSection {
  title: string;
  url: string;
  columns: Column[];
  profile?: boolean;
  cardView?: 'subscriptions';
  editableId?: 'teamId' | 'teacherId' | 'studentId' | 'tariffId' | 'subscriptionId' | 'userId';
  editLabel?: string;
  showTeamMembers?: boolean;
}

interface CabinetSettings {
  title: string;
  sections: CabinetSection[];
}

const teamColumns: Column[] = [
  ['name', 'Название'],
  ['teacherName', 'Преподаватель'],
  ['ageRange', 'Возраст'],
  ['studentsCount', 'Участники'],
  ['freeSlots', 'Свободные места'],
];

const nameColumns: Column[] = [
  ['lastName', 'Фамилия'],
  ['firstName', 'Имя'],
];

const profileColumns: Column[] = [
  ...nameColumns,
  ['middleName', 'Отчество'],
  ['dateOfBirth', 'Дата рождения', 'date'],
  ['age', 'Возраст'],
];

const studentColumns: Column[] = [
  ...nameColumns,
  ['age', 'Возраст'],
  ['phone', 'Телефон'],
];

const teacherColumns: Column[] = [
  ...nameColumns,
  ['age', 'Возраст'],
  ['style', 'Стиль'],
  ['rating', 'Рейтинг'],
];

const subscriptionColumns: Column[] = [
  ['teamName', 'Команда'],
  ['purchaseDate', 'Дата оформления', 'date'],
  ['endDate', 'Окончание', 'date'],
  ['tariffPrice', 'Цена'],
  ['subscriptionStatus', 'Статус'],
];

export const cabinets: Record<'Admin' | 'Teacher' | 'Student', CabinetSettings> = {
  Admin: {
    title: 'Кабинет администратора',
    sections: [
      { title: 'Команды', url: '/api/admin/teams', columns: teamColumns, editableId: 'teamId' },
      { title: 'Ученики', url: '/api/admin/students', columns: studentColumns, editableId: 'studentId' },
      { title: 'Преподаватели', url: '/api/admin/teachers', columns: teacherColumns, editableId: 'teacherId' },
      {
        title: 'Тарифы',
        url: '/api/admin/tariffs?includeArchive=true',
        columns: [['durationDays', 'Продолжительность, дней'], ['price', 'Цена'], ['isArchive', 'Статус']],
        editableId: 'tariffId',
        editLabel: 'Управлять',
      },
      {
        title: 'Абонементы',
        url: '/api/admin/subscriptions',
        columns: [['studentName', 'Ученик'], ...subscriptionColumns],
        editableId: 'subscriptionId',
        editLabel: 'Отменить',
      },
      {
        title: 'Аккаунты',
        url: '/api/admin/accounts',
        columns: [['login', 'Логин'], ['role', 'Роль']],
        editableId: 'userId',
      },
    ],
  },
  Teacher: {
    title: 'Кабинет преподавателя',
    sections: [
      {
        title: 'Мои команды',
        url: '/api/teacher/me/teams',
        columns: teamColumns.filter(([field]) => field !== 'teacherName'),
        showTeamMembers: true,
        editLabel: 'Состав команды',
      },
      {
        title: 'Профиль',
        url: '/api/teacher/me',
        columns: [...profileColumns, ['style', 'Стиль'], ['rating', 'Рейтинг']],
        profile: true,
      },
    ],
  },
  Student: {
    title: 'Кабинет ученика',
    sections: [
      {
        title: 'Абонементы',
        url: '/api/student/me/subscriptions',
        columns: subscriptionColumns,
        cardView: 'subscriptions',
        editableId: 'subscriptionId',
        editLabel: 'Отменить',
      },
      {
        title: 'Мои команды',
        url: '/api/student/me/teams',
        columns: [['teamName', 'Команда'], ['teacherName', 'Преподаватель']],
      },
      {
        title: 'Профиль',
        url: '/api/student/me',
        columns: [...profileColumns, ['phone', 'Телефон']],
        profile: true,
      },
    ],
  },
};
