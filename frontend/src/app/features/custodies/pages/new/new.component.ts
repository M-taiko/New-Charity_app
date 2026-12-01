import { ChangeDetectionStrategy, Component, inject, resource, signal, viewChild } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import type { NgForm } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { TextareaModule } from 'primeng/textarea';
import { SelectModule } from 'primeng/select';
import { DatePickerModule } from 'primeng/datepicker';
import { ToastService } from '@core/errors/toast.service';
import { AuthService } from '@core/auth/auth.service';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { serverFieldError } from '@shared/lib/server-field-errors';
import { isoToDate, toIsoDate } from '@shared/lib/date';
import { FormSectionComponent } from '@shared/ui/form-section/form-section.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import type { ActionResponse, ItemResponse, Lookups } from '@shared/models/api.models';
import { ValidSubmitDirective } from '@shared/ui/form/valid-submit.directive';
import { CanDirective } from '@core/permissions/permissions';
import { UnsavedChangesDirective } from '@shared/ui/form/unsaved-changes.directive';

type Variant = 'agent' | 'for-agent' | 'personal';

/**
 * Custody creation — the three Blade variants in one form (plan 20 + T3-15):
 * accountant creates for an agent (agent + treasury with a live "balance
 * after"), agent request for self (no treasury — the manager decides it on
 * approval), and the manager/accountant personal custody (`for_self`).
 * Visibility mirrors CustodyController@create / the Blade variants.
 */
@Component({
  selector: 'app-custody-form',
  standalone: true,
  imports: [UnsavedChangesDirective, ValidSubmitDirective, CanDirective, TranslatePipe, RouterLink, FormsModule, ButtonModule, InputNumberModule, TextareaModule, SelectModule, DatePickerModule, PageHeaderComponent, FieldComponent, FormSectionComponent, MoneyPipe, ActionButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="title() | translate" [subtitle]="subtitle() | translate" accent="custodies" iconName="wallet">
      <div actions>
        <p-button [label]="'common.back_to_list' | translate" size="small" [text]="true" routerLink="/custodies" />
      </div>
    </app-page-header>

    <div class="detail-grid">
      <form (ngSubmit)="vs.validate() && submit()" #f="ngForm" appValidSubmit appUnsavedChanges #vs="appValidSubmit">
        <app-form-section>
          @if (variant() === 'for-agent') {
            <app-field label="custody.create.agent" controlId="agent" [required]="true" [error]="serverFieldError(error(), 'agent_id')">
              <p-select [ariaLabelledBy]="'agent-label'" appendTo="body" inputId="agent" [options]="users()" optionLabel="name" optionValue="id"
                [filter]="true" [(ngModel)]="agentId" name="agent" required styleClass="u-full" [autofocus]="false" />
            </app-field>
            <app-field label="custody.create.treasury" controlId="treasury" [required]="true" hint="common.hint_treasury_balance" [error]="serverFieldError(error(), 'treasury_id')">
              <p-select [ariaLabelledBy]="'treasury-label'" appendTo="body" inputId="treasury" [options]="treasuries()" optionLabel="name" optionValue="id"
                [(ngModel)]="treasuryId" name="treasury" required (ngModelChange)="onTreasury()" styleClass="u-full" [autofocus]="false" >
              <!-- T7-11: the available balance rides every option's text -->
              <ng-template let-option #item>
                <div class="u-flex-between">
                  <span>{{ option.name }}</span>
                  <span class="u-bidi u-small">{{ option.balance | money }}</span>
                </div>
              </ng-template>
            </p-select>
              @if (selectedTreasury(); as t) {
                <span class="field__hint">
                  {{ 'custody.create.treasury_balance' | translate }}: <span class="u-bidi">{{ t.balance | money }}</span> —
                  {{ 'custody.create.balance_after' | translate }}: <span class="u-bidi">{{ balanceAfter() | money }}</span>
                </span>
              }
            </app-field>
          }
          <app-field label="custody.create.amount" controlId="amount" [required]="true" hint="common.hint_max_amount" [error]="serverFieldError(error(), 'amount')">
            <p-inputnumber [locale]="'en-US'" inputId="amount" name="amount" [(ngModel)]="amount" mode="decimal" [minFractionDigits]="2"
              [min]="0.01" [max]="maxAmount()" required styleClass="u-full" />
            @if (maxAmount() !== null) {
              <span class="field__hint">{{ 'custody.create.max_amount' | translate }}: <span class="u-bidi">{{ maxAmount() | money }}</span></span>
            }
          </app-field>
          <app-field [label]="dateLabel()" controlId="issued" [required]="true" [error]="serverFieldError(error(), 'issued_date')">
            <p-datepicker appendTo="body" inputId="issued" name="issued" [(ngModel)]="issuedDate" dateFormat="yy-mm-dd"
              [showIcon]="true" required styleClass="u-full" />
            @if (variant() === 'agent') {
              <span class="field__hint">{{ 'custody.create.request_date' | translate }}: <span class="u-bidi">{{ today }}</span></span>
            }
          </app-field>
          <app-field label="common.notes" controlId="notes" [error]="serverFieldError(error(), 'notes')">
            <textarea pTextarea id="notes" name="notes" rows="2" [(ngModel)]="notes" class="u-full"></textarea>
          </app-field>
        </app-form-section>
        @if (alert(); as msg) { <div class="dialog__alert" role="alert">{{ msg }}</div> }
        <div class="sticky-actions">
          <app-action-button kind="back" label="common.back" [route]="['/custodies']" />
          <p-button type="submit" [appCan]="['may_create_custody', 'is_agent']" [label]="submitLabel() | translate" [loading]="sending()" [disabled]="sending() || overBalance()" />
        </div>
      </form>

      <!-- D-09: the "معلومات مهمة" box is a COLLAPSIBLE callout — open on
           desktop, collapsed to its title on phones (it was a tall bullet
           wall pushing the form down) -->
      <aside class="chart-card">
        <details class="info-callout" [open]="infoOpen()" (toggle)="onInfoToggle($event)">
          <summary class="info-callout__summary">
            <span class="chart-card__title">{{ 'custody.create.info_title' | translate }}</span>
          </summary>
          <ul class="u-column u-gap-1 u-small">
            @for (hint of hints(); track hint) {
              <li>{{ hint | translate }}</li>
            }
          </ul>
        </details>
      </aside>
    </div>
  `,
})
export class CustodyFormPage implements OnInit {
  protected readonly toIsoDate = toIsoDate;
  protected readonly isoToDate = isoToDate;

  private http = inject(HttpClient);
  private router = inject(Router);
  private toast = inject(ToastService);
  private auth = inject(AuthService);

  /** W6 (round 6): the form reports its unsaved input itself (`appUnsavedChanges`); a save that was answered clears it */
  private readonly unsaved = viewChild(UnsavedChangesDirective);


  variant = signal<Variant>('personal');
  agentId = signal<number | null>(null);
  treasuryId = signal<number | null>(null);
  amount = signal<number | null>(null);
  issuedDate = signal<string>(new Date().toISOString().slice(0, 10));
  notes = signal('');
  sending = signal(false);

  /** D-09: the info callout starts open on desktop, collapsed on phones */
  readonly infoOpen = signal(typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);

  onInfoToggle(event: Event): void {
    const details = event.target as HTMLDetailsElement | null;
    if (details) {
      this.infoOpen.set(details.open);
    }
  }
  error = signal<HttpErrorResponse | null>(null);
  /** exposed to the template — templates see class members, not module imports */
  readonly serverFieldError = serverFieldError;
  readonly today = new Date().toISOString().slice(0, 10);

  lookups = resource<Lookups, unknown>({
    loader: () =>
      firstValueFrom(this.http.get<ItemResponse<Lookups>>('/lookups')).then((r) => r.data),
  });

  treasuries(): { id: number; name: string; balance: string }[] {
    try {
      return this.lookups.value()?.treasuries ?? [];
    } catch {
      return [];
    }
  }

  users(): { id: number; name: string }[] {
    try {
      return this.lookups.value()?.users ?? [];
    } catch {
      return [];
    }
  }

  selectedTreasury(): { id: number; name: string; balance: string } | null {
    const id = this.treasuryId();
    return this.treasuries().find((t) => t.id === id) ?? null;
  }

  /**
   * Same routing as CustodyController@create: an explicit ?for= wins;
   * otherwise agents request for themselves, everyone else personally.
   */
  ngOnInit(): void {
    const url = this.router.url;
    if (url.includes('for=agent')) {
      this.variant.set('for-agent');
    } else if (url.includes('for=self')) {
      this.variant.set('personal');
    } else if (this.isAgent()) {
      this.variant.set('agent');
    } else {
      this.variant.set('personal');
    }
  }

  private isAgent(): boolean {
    return this.auth.can('is_agent');
  }

  title(): string {
    return {
      agent: 'custody.create.agent_title',
      'for-agent': 'custody.create.for_agent_title',
      personal: 'custody.create.personal_title',
    }[this.variant()];
  }

  subtitle(): string {
    return {
      agent: 'custody.create.subtitle_agent',
      'for-agent': 'custody.create.subtitle_for_agent',
      personal: 'custody.create.subtitle_personal',
    }[this.variant()];
  }

  submitLabel(): string {
    return this.variant() === 'for-agent' ? 'custody.create.submit_create' : 'custody.create.submit_request';
  }

  dateLabel(): string {
    return this.variant() === 'for-agent' ? 'custody.create.issued_date' : 'custody.create.request_date';
  }

  /** the Blade info panels, per variant */
  hints(): string[] {
    const agentHints = [
      'custody.create.hints_agent.h1',
      'custody.create.hints_agent.h2',
      'custody.create.hints_agent.h3',
      'custody.create.hints_agent.h4',
      'custody.create.hints_agent.h5',
    ];
    const forAgentHints = [
      'custody.create.hints_for_agent.h1',
      'custody.create.hints_for_agent.h2',
      'custody.create.hints_for_agent.h3',
      'custody.create.hints_for_agent.h4',
      'custody.create.hints_for_agent.h5',
    ];
    const personalHints = [
      'custody.create.hints_personal.h1',
      'custody.create.hints_personal.h2',
      'custody.create.hints_personal.h3',
      'custody.create.hints_personal.h4',
      'custody.create.hints_personal.h5',
      'custody.create.hints_personal.h6',
    ];
    if (this.variant() === 'agent') {
      return agentHints;
    }
    return this.variant() === 'for-agent' ? forAgentHints : personalHints;
  }

  /** a chosen treasury caps the amount (server re-validates with the same rule) */
  maxAmount(): number | null {
    const t = this.selectedTreasury();
    return this.variant() === 'for-agent' && t ? parseFloat(t.balance) : null;
  }

  overBalance(): boolean {
    const max = this.maxAmount();
    const amount = this.amount();
    return max !== null && amount !== null && amount > max;
  }

  /** for-agent only: the treasury balance after disbursing the amount */
  balanceAfter(): string {
    const t = this.selectedTreasury();
    if (!t) {
      return '0.00';
    }
    return (parseFloat(t.balance) - (this.amount() ?? 0)).toFixed(2);
  }

  onTreasury(): void {
    // dropping back under the cap clears the inline overflow state
    const amount = this.amount();
    const max = this.maxAmount();
    if (amount !== null && max !== null && amount <= max) {
      this.error.set(null);
    }
  }

  /** the general alert text — the server message or the generic fallback key */
  alert(): string | null {
    const err = this.error();
    if (err === null) {
      return null;
    }
    return err.error?.message ?? 'errors.generic';
  }

  submit(): void {
    if (this.sending()) {
      return;
    }
    if (this.amount() === null || this.overBalance()) {
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    const body: Record<string, unknown> = {
      amount: this.amount(),
      issued_date: this.issuedDate(),
      notes: this.notes(),
    };
    if (this.variant() === 'for-agent' && this.agentId() !== null) {
      body.agent_id = this.agentId();
      if (this.treasuryId() !== null) {
        body.treasury_id = this.treasuryId();
      }
    } else if (this.variant() === 'personal') {
      // personal custody (Blade personal-request hidden field): the manager
      // chooses the treasury during approval, so none is sent here
      body.for_self = true;
    }
    void firstValueFrom(this.http.post<ActionResponse>('/custodies', body))
      .then((res) => {
        this.sending.set(false);
        this.unsaved()?.markSaved();
        this.toast.success(res.message);
        void this.router.navigateByUrl(this.variant() === 'agent' ? '/custodies/mine/movements' : '/custodies');
      })
      .catch((err: unknown) => {
        this.sending.set(false);
        this.error.set(err instanceof HttpErrorResponse ? err : null);
      });
  }
}
