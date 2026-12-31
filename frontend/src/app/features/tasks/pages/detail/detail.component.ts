// Task details (plan 20 + T3-80): full status flow, comments thread with the
// author's role label, delegation, delete. Visibility mirrors tasks/show.blade.php
// and TaskController re-enforces it server-side:
//   - manager/accountant: complete + cancel while open, reopen when closed, delete
//   - assignee (non-manager): start (in_progress) only, only while pending
//   - delegate: creator, assignee, manager or accountant, while the task is open
import { computed, ChangeDetectionStrategy, Component, inject, input, resource, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import type { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { SelectModule } from 'primeng/select';
import { ToastService } from '@core/errors/toast.service';
import { AuthService } from '@core/auth/auth.service';
import { ApiClient } from '@core/http/api-client';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent, type LoadableResource } from '@shared/ui/async-page/async-page.component';
import { KeyValueListComponent } from '@shared/ui/key-value-list/key-value-list.component';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import { PrintSheetComponent } from '@shared/ui/print-sheet/print-sheet.component';
import { ConfirmDialogComponent } from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { UnsavedChangesDirective } from '@shared/ui/form/unsaved-changes.directive';
import { UserChipComponent } from '@shared/ui/user-chip/user-chip.component';
import { DatetimePipe } from '@shared/pipes/datetime.pipe';
import { RelativeTimePipe } from '@shared/pipes/relative-time.pipe';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import { FieldComponent } from '@shared/ui/field/field.component';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { Router } from '@angular/router';

interface TaskComment {
  id: number;
  user: string | null;
  body: string;
  created_at: string | null;
}

interface TaskDetail {
  id: number;
  title: string;
  description: string | null;
  created_by: string | null;
  assigned_to: string | null;
  assigned_to_id: number;
  status: string;
  priority: string;
  due_date: string | null;
  completed_at: string | null;
  created_at: string | null;
  comments: TaskComment[];
}

@Component({
  selector: 'app-task-detail',
  standalone: true,
  imports: [FieldComponent, TranslatePipe, FormsModule, ButtonModule, TextareaModule, SelectModule, PageHeaderComponent, AsyncPageComponent, KeyValueListComponent, StatusStampComponent, PrintSheetComponent, ConfirmDialogComponent, ConfirmDeleteComponent, FormDialogComponent, UnsavedChangesDirective, UserChipComponent, RelativeTimePipe, EnumLabelPipe, ActionButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-print-sheet [title]="'task.detail.title' | translate">
      <app-page-header [title]="headerTitle()" accent="tasks" iconName="list-check">
        <div actions class="u-flex u-gap-2 u-flex-wrap">
          <!-- T6-10: max 3 visible buttons; status decisions live in the sticky bar -->
          <app-action-button kind="back" label="common.back_to_list" size="small" [route]="['/tasks']" />
        </div>
      </app-page-header>

      <app-async-page [resource]="pageResource" variant="detail" [backLink]="['/tasks']">
        @if (safeValue(); as item) {
          <!-- T6-10: one sticky action bar — primary decision first, destructive last -->
          <div class="sticky-actions u-flex u-gap-2 u-flex-wrap">
            @if (canStart(item)) {
              <p-button [label]="'task.detail.start' | translate" size="small" (onClick)="setStatus('in_progress')" [loading]="sending()" />
            }
            @if (isManager() && isOpen(item)) {
              <app-action-button kind="complete" label="task.detail.complete" size="small" (action)="setStatus('completed')" [loading]="sending()" />
            }
            @if (canDelegate(item)) {
              <app-action-button kind="delegate" label="task.detail.delegate" size="small" (action)="openDelegate()" />
            }
            @if (isManager() && isOpen(item)) {
              <app-action-button kind="close" label="common.cancel" size="small" (action)="cancelDlg()?.open()" [loading]="sending()" />
            }
            @if (isManager() && isClosed(item)) {
              <app-action-button kind="reopen" label="task.detail.reopen" size="small" (action)="setStatus('pending')" [loading]="sending()" />
            }
            @if (isManager()) {
              <app-action-button kind="delete" label="common.delete" size="small" (action)="deleteDlg()?.open()" />
            }
          </div>
          <div class="u-flex u-gap-2 u-flex-wrap u-mb-4">
            <app-status-stamp [status]="item.status" namespace="task" [large]="true" />
            <span class="stamp">{{ item.priority | enumLabel: 'priority' }}</span>
          </div>

          <div class="u-flex u-gap-4 u-flex-wrap u-mb-4">
            <span class="u-flex u-gap-1 u-min-0">
              <span class="u-muted u-small">{{ 'task.detail.creator' | translate }}:</span>
              <app-user-chip [name]="item.created_by ?? '—'" />
            </span>
            <span class="u-flex u-gap-1 u-min-0">
              <span class="u-muted u-small">{{ 'task.detail.assignee' | translate }}:</span>
              <app-user-chip [name]="item.assigned_to ?? '—'" />
            </span>
          </div>

          <app-key-value-list class="facts-card" [items]="keyValues(item)" />

          <section class="form-section u-mt-4">
            <h3 class="form-section__title">{{ 'task.detail.comments' | translate }} ({{ item.comments.length }})</h3>
            @if (item.comments.length === 0) {
              <p class="u-muted">{{ 'task.detail.empty_comments' | translate }}</p>
            } @else {
              <ul class="timeline u-gap-3">
                @for (comment of item.comments; track comment.id) {
                  <li class="u-column u-gap-1">
                    <div class="u-flex u-gap-2 u-flex-wrap">
                      <app-user-chip [name]="comment.user ?? '—'" />
                      @if (commentRole(comment.user); as role) {
                        <span class="stamp stamp--neutral u-small">{{ role }}</span>
                      }
                      <span class="u-muted u-small u-bidi">{{ comment.created_at | relativeTime }}</span>
                    </div>
                    <p class="chat__body u-m-0">{{ comment.body }}</p>
                  </li>
                }
              </ul>
            }

            @if (isOpen(item)) {
              <form class="u-column u-gap-2 u-mt-4" (ngSubmit)="addComment()" appUnsavedChanges>
                <label class="field__label u-visually-hidden" for="task-comment">{{ 'task.detail.comment_placeholder' | translate }}</label>
                <textarea
                  id="task-comment"
                  pInputTextarea
                  rows="3"
                  name="body"
                  class="u-full"
                  [(ngModel)]="commentBody"
                  [maxlength]="2000"
                  [placeholder]="'task.detail.comment_placeholder' | translate"
                ></textarea>
                <div class="u-flex u-justify-end">
                  <p-button type="submit" [label]="'task.detail.send' | translate" size="small" [loading]="sending()" [disabled]="!commentBody().trim() || sending()" />
                </div>
              </form>
            } @else {
              <p class="u-muted u-small">{{ 'task.detail.comments_locked' | translate }}</p>
            }
          </section>

          <app-confirm-dialog
            #cancelDialog
            [header]="'common.confirm'"
            [message]="'task.detail.cancel_message'"
            [context]="{ name: item.title }"
            (confirmed)="setStatus('cancelled')"
          />
          <app-confirm-delete #deleteDialog [path]="'/tasks/' + item.id + '/delete'" [entity]="item.title" (deleted)="onDeleted()" />
          <app-form-dialog
            [header]="'task.detail.delegate' | translate"
            [submitLabel]="'task.detail.delegate_confirm' | translate"
            [sending]="delegateSending()"
            [error]="delegateError()"
            [(visible)]="delegateOpen"
            (submit)="delegate(item)"
          >
            @if (delegateInvalid()) {
              <p class="field__error" role="alert">{{ 'common.required_field' | translate }}</p>
            }
            <app-field label="task.form.assignee" controlId="delegate-user" [required]="true">
              <p-select [ariaLabelledBy]="'delegate-user-label'"
                inputId="delegate-user"
                appendTo="body"
                [options]="delegateUsers()"
                optionLabel="name"
                optionValue="id"
                [(ngModel)]="delegateUserId"
                name="assigned_to"
                styleClass="u-full"
              required />
            </app-field>
          </app-form-dialog>
        }
      </app-async-page>
    </app-print-sheet>
  `,
})
export class TaskDetailPage {
  private api = inject(ApiClient);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private router = inject(Router);

  private readonly dt = new DatetimePipe();
  private readonly enumPipe = inject(EnumLabelPipe);

  id = input.required<number>();
  sending = signal(false);
  /** W6: the comment form reports its unsaved text */
  private readonly commentUnsaved = viewChild(UnsavedChangesDirective);

  /** the cancel/delete dialogs live inside the loaded branch — reach them via viewChild */
  cancelDlg = viewChild(ConfirmDialogComponent);
  deleteDlg = viewChild(ConfirmDeleteComponent);

  /** delegate dialog state */
  delegateOpen = signal(false);
  delegateSending = signal(false);
  delegateError = signal<HttpErrorResponse | null>(null);
  delegateInvalid = signal(false);
  delegateUserId = signal<number | null>(null);
  private lookupUsers = signal<{ id: number; name: string; roles: string[] }[]>([]);

  commentBody = signal('');

  data = resource<TaskDetail, { id: number }>({
    params: () => ({ id: this.id() }),
    loader: ({ params }) => firstValueFrom(this.api.get<TaskDetail>('/tasks/' + params.id)),
  });

  /** (data.hasValue() ? data.value() : null) throws on an errored resource (e.g. 404) — null keeps the template alive */
  readonly safeValue = computed(() => {
    try {
      return this.data.value() ?? null;
    } catch {
      return null;
    }
  });

  /** T4-20: a non-throwing resource view — raw ResourceRef.value() throws on a failed load */
  readonly pageResource: LoadableResource = {
    value: () => this.safeValue() ?? undefined,
    error: () => {
      try {
        return this.data.error();
      } catch {
        return undefined;
      }
    },
    isLoading: () => this.data.isLoading(),
    reload: () => {
      this.data.reload();
    },
  };

  /** header title outside the async states: the task's title once loaded, the generic key otherwise */
  headerTitle(): string {
    return this.safeValue()?.title ?? 'task.detail.title';
  }

  constructor() {
    void firstValueFrom(this.api.loadLookups()).then((lookups) => {
      this.lookupUsers.set(lookups.users);
    });
  }

  /** manager/accountant = the Blade @php $isManager branch */
  isManager(): boolean {
    return this.auth.can('is_manager') || this.auth.can('is_accountant');
  }

  isOpen(item: TaskDetail): boolean {
    return item.status !== 'completed' && item.status !== 'cancelled';
  }

  isClosed(item: TaskDetail): boolean {
    return !this.isOpen(item);
  }

  /** assignee (non-manager) may start a pending task — TaskController enforces the rest */
  canStart(item: TaskDetail): boolean {
    return !this.isManager() && this.auth.me()?.id === item.assigned_to_id && item.status === 'pending';
  }

  /**
   * Delegate: creator, current assignee, manager or accountant, while open.
   * The read API exposes the creator as a NAME only, so the creator check is a
   * name comparison against the signed-in account (documented limitation).
   */
  canDelegate(item: TaskDetail): boolean {
    if (!this.isOpen(item)) {
      return false;
    }
    return (
      this.isManager() ||
      this.auth.me()?.id === item.assigned_to_id ||
      (item.created_by !== null && this.auth.me()?.name === item.created_by)
    );
  }

  /** the author's role label — the API returns names only, matched against /lookups */
  commentRole(name: string | null): string | null {
    if (!name) {
      return null;
    }
    return this.lookupUsers().find((u) => u.name === name)?.roles[0] ?? null;
  }

  /** delegate targets: every visible user except the current assignee (server: different) */
  delegateUsers(): { id: number; name: string }[] {
    const current = this.safeValue()?.assigned_to_id;
    return this.lookupUsers().filter((u) => u.id !== current).map((u) => ({ id: u.id, name: u.name }));
  }

  keyValues(item: TaskDetail): { label: string; value: string }[] {
    const values: { label: string; value: string }[] = [
      { label: 'task.form.priority', value: this.enumPipe.transform(item.priority, 'priority') },
      { label: 'task.list.col_due', value: this.dt.transform(item.due_date, false) },
      { label: 'common.date', value: this.dt.transform(item.created_at, false) },
    ];
    if (item.completed_at) {
      values.push({ label: 'task.detail.completed_at', value: this.dt.transform(item.completed_at, false) });
    }
    if (item.description) {
      values.push({ label: 'task.form.description', value: item.description });
    }
    return values;
  }

  setStatus(status: string): void {
    this.act('status', { status });
  }

  addComment(): void {
    const body = this.commentBody().trim();
    if (!body) {
      return;
    }
    this.act('comment', { body }, () => {
      this.commentBody.set('');
      // W6: the comment was sent — nothing is unsaved any more
      this.commentUnsaved()?.markSaved();
    });
  }

  openDelegate(): void {
    this.delegateError.set(null);
    this.delegateInvalid.set(false);
    this.delegateUserId.set(null);
    this.delegateOpen.set(true);
  }

  delegate(task: TaskDetail): void {
    if (this.delegateSending()) {
      return;
    }
    if (this.delegateUserId() === null || this.delegateUserId() === task.assigned_to_id) {
      this.delegateInvalid.set(true);
      return;
    }
    this.delegateInvalid.set(false);
    this.delegateSending.set(true);
    void firstValueFrom(this.api.action(`/tasks/${task.id}/delegate`, { assigned_to: this.delegateUserId() }))
      .then((res) => {
        this.delegateSending.set(false);
        this.delegateOpen.set(false);
        this.toast.success(res.message);
        // passed on by its assignee, the task is no longer theirs to open
        if (!this.auth.can('may_view_all_records') && task.created_by !== this.auth.me()?.name) {
          void this.router.navigateByUrl('/tasks');
          return;
        }
        this.data.reload();
      })
      .catch((err: unknown) => {
        this.delegateSending.set(false);
        this.delegateError.set((err as HttpErrorResponse));
      });
  }

  onDeleted(): void {
    void this.router.navigate(['/tasks']);
  }

  private act(path: string, body: Record<string, unknown>, onDone?: () => void): void {
    this.sending.set(true);
    void firstValueFrom(this.api.action(`/tasks/${this.id()}/${path}`, body)).then((res) => {
      this.sending.set(false);
      this.toast.success(res.message);
      if (onDone) {
        onDone();
      }
      this.data.reload();
    }).catch((err: unknown) => {
      this.sending.set(false);
      this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic', (err as HttpErrorResponse).error?.code);
    });
  }
}
