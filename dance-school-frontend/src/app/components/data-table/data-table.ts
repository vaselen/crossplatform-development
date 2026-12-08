import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';

export type TableColumn = [field: string, label: string, format?: 'date'];
export type TableRow = Record<string, string | number | null>;

@Component({
  selector: 'app-data-table',
  imports: [DatePipe],
  templateUrl: './data-table.html',
  styleUrl: './data-table.css',
})
export class DataTable {
  readonly columns = input.required<readonly TableColumn[]>();
  readonly rows = input.required<readonly TableRow[]>();
  readonly sortableColumns = input<readonly string[]>([]);
  readonly sortColumn = input<string | null>(null);
  readonly ascending = input(true);
  readonly editable = input(false);
  readonly editLabel = input('Редактировать');
  readonly editDisabled = input(false);
  readonly editIds = input<ReadonlySet<string | number> | null>(null);
  readonly dangerAction = input(false);
  readonly sortChange = output<string>();
  readonly rowEdit = output<string | number>();
}
