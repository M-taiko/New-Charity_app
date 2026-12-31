// Settings (plan 20): organization name, email, logo.
// T4-20: async-page form states; T4-23: app-form-section + app-field.
import { Component, effect, inject, resource, signal, viewChild, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { FileUploadModule } from 'primeng/fileupload';
import { ToastService } from '@core/errors/toast.service';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { serverFieldError } from '@shared/lib/server-field-errors';
import { FormSectionComponent } from '@shared/ui/form-section/form-section.component';
import { UnsavedChangesDirective } from '@shared/ui/form/unsaved-changes.directive';
import { CanDirective } from '@core/permissions/permissions';
import type { ActionResponse, ItemResponse } from '@shared/models/api.models';

interface OrganizationSettings {
  organization_name?: string | null;
  organization_email?: string | null;
  organization_logo?: string | null;
}

/** Settings (plan 20): organization name, email, logo. */
@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [TranslatePipe, FormsModule, ButtonModule, InputTextModule, FileUploadModule, PageHeaderComponent, AsyncPageComponent, FieldComponent, FormSectionComponent, UnsavedChangesDirective, CanDirective],
  template: `
    <app-page-header [title]="'settings.title' | translate" accent="hr" iconName="sliders" />

    <app-async-page [resource]="settings" variant="form">
      <form (ngSubmit)="saveInfo()" appUnsavedChanges>
        <app-form-section>
          <app-field label="settings.org_name" controlId="org-name" [error]="serverFieldError(error(), 'organization_name')">
            <input pInputText id="org-name" [(ngModel)]="orgName" name="orgName" class="u-full" />
          </app-field>
          <app-field label="settings.org_email" controlId="org-email" [error]="serverFieldError(error(), 'organization_email')">
            <input pInputText id="org-email" type="email" [(ngModel)]="orgEmail" name="orgEmail" class="u-full" />
          </app-field>
        </app-form-section>
        <p-button type="submit" [appCan]="'may_manage_settings'" [label]="'settings.save_info' | translate" [loading]="sending()" />
      </form>
      <form (ngSubmit)="saveLogo()">
        <app-form-section>
          @if (logoUrl(); as url) {
            <app-field label="settings.current_logo"><img [src]="url" [alt]="'settings.current_logo' | translate" [style.max-height.px]="96" [style.max-width]="'100%'" /></app-field>
          }
          <app-field label="settings.logo" hint="settings.logo_hint" [error]="serverFieldError(error(), 'logo')">
            <p-fileupload mode="basic" [customUpload]="true" (onSelect)="onLogoSelect($event)" [auto]="true" [chooseLabel]="'common.choose_file' | translate" />
          </app-field>
        </app-form-section>
        <p-button type="submit" [appCan]="'may_manage_settings'" [label]="'settings.save_logo' | translate" [loading]="sending()" [disabled]="!logoFile" />
      </form>
    </app-async-page>
  `,
})
export class SettingsPage {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  orgName = signal('');
  orgEmail = signal('');
  logoFile: File | null = null;
  sending = signal(false);
  error = signal<HttpErrorResponse | null>(null);
  /** exposed to the template — templates see class members, not module imports */
  readonly serverFieldError = serverFieldError;
  /** W6: the info form reports its unsaved input; a save that was answered clears it */
  private readonly unsaved = viewChild(UnsavedChangesDirective);

  settings = resource<OrganizationSettings, unknown>({
    loader: () => firstValueFrom(this.http.get<ItemResponse<OrganizationSettings>>('/settings')).then((res) => res.data),
  });

  constructor() {
    // the form takes what is saved the moment it arrives. It used to look once,
    // 800ms after opening and one level too high in the answer: the fields stood
    // empty, and saving them erased the organisation's name and address.
    effect(() => {
      const saved = this.settings.hasValue() ? this.settings.value() : null;
      if (saved) {
        this.orgName.set(saved.organization_name ?? '');
        this.orgEmail.set(saved.organization_email ?? '');
      }
    });
  }

  readonly logoUrl = computed(() => {
    const path = this.settings.hasValue() ? this.settings.value().organization_logo : null;
    return path ? `/storage/${path}` : null;
  });

  onLogoSelect(event: { files?: File[] }): void {
    this.logoFile = event.files?.[0] ?? null;
  }

  saveInfo(): void {
    if (this.sending()) {
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    void firstValueFrom(this.http.post<ActionResponse>('/settings', { organization_name: this.orgName(), organization_email: this.orgEmail() }))
      .then((res) => { this.sending.set(false); this.unsaved()?.markSaved(); this.toast.success(res.message); })
      .catch((err: unknown) => {
        this.sending.set(false);
        this.error.set(err instanceof HttpErrorResponse ? err : null);
        this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic');
      });
  }

  saveLogo(): void {
    if (this.sending()) {
      return;
    }
    if (!this.logoFile) {
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    const body = new FormData();
    body.append('logo', this.logoFile);
    void firstValueFrom(this.http.post<ActionResponse>('/settings', body))
      .then((res) => { this.sending.set(false); this.logoFile = null; this.toast.success(res.message); this.settings.reload(); })
      .catch((err: unknown) => {
        this.sending.set(false);
        this.error.set(err instanceof HttpErrorResponse ? err : null);
        this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic');
      });
  }
}
