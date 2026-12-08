import { Component, input, output } from '@angular/core';

export type FormAction = 'save' | 'delete' | 'extra';

@Component({
  selector: 'app-edit-form',
  templateUrl: './edit-form.html',
  styleUrl: './edit-form.css',
})
export class EditForm {
  readonly title = input.required<string>();
  readonly pendingAction = input<FormAction | null>(null);
  readonly showSave = input(true);
  readonly saveLabel = input('Сохранить');
  readonly saveDisabled = input(false);
  readonly extraActionLabel = input<string | null>(null);
  readonly deleteLabel = input<string | null>(null);
  readonly errorMessage = input('');

  readonly cancelled = output<void>();
  readonly extraActionRequested = output<void>();
  readonly deleteRequested = output<void>();
}
