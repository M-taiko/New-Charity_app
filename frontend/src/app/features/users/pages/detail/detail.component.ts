// User details (plan 20): identity card + role assignment (several roles allowed).
// T3-60: manage_users block — edit link + delete (ConfirmDelete); the current
// user can never delete themselves (client guard; server would allow it).
//
// Redesigned 2026-12: an identity card (avatar, name, contact, the roles as
// chips, the status), and a roles editor that works — the API returns the
// user's roles as NAMES while the assign-roles endpoint takes role IDS. The
// old editor preselected the names into a list of ids (nothing was selected)
// and "save" sent the names back, which matched no role and would have
// stripped them all. The editor now preselects by id and saves only a change.
import { computed, ChangeDetectionStrategy, Component, inject, input, resource, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import type { HttpErrorResponse } from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { MultiSelectModule } from 'primeng/multiselect';
import { ToastService } from '@core/errors/toast.service';
import { AuthService } from '@core/auth/auth.service';
import { ApiClient } from '@core/http/api-client';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent, type LoadableResource } from '@shared/ui/async-page/async-page.component';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import { AvatarComponent } from '@shared/ui/avatar/avatar.component';
import { IconComponent } from '@shared/ui/icon/icon.component';
import type { ActionResponse, ItemResponse } from '@shared/models/api.models';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';

interface UserDetail {
  id: number; name: string; email: string; phone: string | null;
  roles: string[]; is_active: boolean; profile_picture?: string | null;
}

/** one role of /lookups — the id `POST /users/{id}/assign-roles` takes */
interface RoleOption {
  id: number;
  name: string;
}

@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [TranslatePipe, RouterLink, FormsModule, ButtonModule, MultiSelectModule, PageHeaderComponent, AsyncPageComponent, ConfirmDeleteComponent, AvatarComponent, IconComponent, ActionButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="headerTitle()" [subtitle]="'user.detail.title' | translate" accent="hr" iconName="users">
      <div actions class="u-flex u-gap-2">
        @if (safeValue(); as u) {
          @if (canManage) {
            <p-button [label]="'common.edit' | translate" size="small" [routerLink]="['/users', u.id, 'edit']" />
            @if (isSelf(u.id)) {
              <span class="u-muted u-small" [title]="'user.detail.delete_self_hint' | translate">{{ 'user.detail.delete_self_hint' | translate }}</span>
            } @else {
              <app-action-button kind="delete" label="common.delete" size="small" (action)="deleteDialog()?.open()" />
            }
          }
        }
        <p-button [label]="'common.back_to_list' | translate" size="small" [text]="true" routerLink="/users" />
      </div>
    </app-page-header>

    <app-async-page [resource]="pageResource" variant="detail" [backLink]="['/users']">
      @if (safeValue(); as u) {
        <!-- who they are: the avatar, the name, how to reach them, what they may do -->
        <section class="card-hero">
          <header class="card-hero__band">
            <span>{{ 'user.detail.title' | translate }}</span>
            <app-icon name="users" [size]="18" />
          </header>
          <div class="card-hero__body">
            <div class="user-detail__identity">
              <span class="user-detail__avatar">
                <app-avatar [name]="u.name" [picture]="u.profile_picture ?? null" [size]="56" />
              </span>
              <div class="user-detail__who">
                <span class="user-detail__name">{{ u.name }}</span>
                <span class="user-detail__contact">
                  <a class="u-bidi" dir="ltr" [href]="'mailto:' + u.email">{{ u.email }}</a>
                  @if (u.phone) {
                    <a class="u-bidi" dir="ltr" [href]="'tel:' + u.phone">{{ u.phone }}</a>
                  }
                </span>
                <div class="user-detail__roles">
                  @for (role of u.roles; track role) {
                    <span class="stamp stamp--info">{{ role }}</span>
                  } @empty {
                    <span class="u-muted u-small">{{ 'user.detail.no_roles' | translate }}</span>
                  }
                </div>
              </div>
              <span class="stamp stamp--lg" [class.stamp--success]="u.is_active" [class.stamp--neutral]="!u.is_active">
                {{ (u.is_active ? 'user.detail.active' : 'user.detail.inactive') | translate }}
              </span>
            </div>
          </div>
        </section>

        <!-- what they may do: a manager assigns the roles; the roles come from /lookups with their ids -->
        @if (canManage) {
          <section class="form-section u-mt-4">
            <h3 class="form-section__title" id="user-detail-roles-title">{{ 'user.form.roles' | translate }}</h3>
            <p class="field__hint">{{ 'user.form.roles_hint' | translate }}</p>
            <p-multiselect
              appendTo="body"
              inputId="user-detail-roles"
              [ariaLabelledBy]="'user-detail-roles-title'"
              [options]="roles()"
              optionLabel="name"
              optionValue="id"
              display="chip"
              [(ngModel)]="selectedRoles"
              name="selectedRoles"
              styleClass="u-full"
              [placeholder]="'common.choose' | translate"
            />
            <div class="u-flex u-justify-end u-mt-3">
              <p-button [label]="'common.save' | translate" [disabled]="!rolesChanged()" [loading]="sending()" (onClick)="saveRoles(u.id)" />
            </div>
          </section>
        }
        <app-confirm-delete #deleteDialog [path]="'/users/' + u.id + '/delete'" [entity]="u.name" (deleted)="onDeleted()" />
      }
    </app-async-page>
  `,
})
export class UserDetailPage {
  private http = inject(HttpClient);
  private api = inject(ApiClient);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private translate = inject(TranslateService);
  id = input.required<number>();
  sending = signal(false);

  /** every role the API knows, with the ids the assign endpoint takes */
  readonly roles = signal<RoleOption[]>([]);

  /** the role ids chosen in the editor, and the ones the user had when the page loaded */
  selectedRoles: number[] = [];
  private initialRoles: number[] = [];

  /** the delete dialog lives inside the loaded branch — reach it via viewChild */
  deleteDialog = viewChild(ConfirmDeleteComponent);

  /** manage_users block (T3-60) — same permission as the Blade view */
  readonly canManage = this.auth.can('may_manage_users');

  /** deleting the signed-in account is blocked client-side (server would allow it) */
  isSelf(userId: number): boolean {
    return this.auth.me()?.id === userId;
  }

  constructor() {
    void firstValueFrom(this.api.loadLookups())
      .then((lookups) => {
        this.roles.set(lookups.roles);
        // the roles may arrive after the user: preselect against them once both are here
        this.preselect(this.safeValue()?.roles ?? []);
      })
      .catch(() => { return undefined; });
  }

  /** the user's roles come as names — the editor wants the ids they are in /lookups */
  private preselect(roleNames: readonly string[]): void {
    const ids = roleNames
      .map((name) => this.roles().find((role) => role.name === name)?.id)
      .filter((id): id is number => id !== undefined);
    this.selectedRoles = [...ids];
    this.initialRoles = [...ids];
  }

  /** save is for a change — an unchanged editor has nothing to send */
  rolesChanged(): boolean {
    const now = [...this.selectedRoles].sort((a, b) => a - b).join(',');
    const before = [...this.initialRoles].sort((a, b) => a - b).join(',');
    return now !== before;
  }

  data = resource<UserDetail, { id: number }>({
    params: () => ({ id: this.id() }),
    loader: ({ params }) =>
      firstValueFrom(this.http.get<ItemResponse<UserDetail>>('/users/' + params.id)).then((r) => {
        this.preselect(r.data.roles);
        return r.data;
      }),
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

  /** header title outside the async states: the user's name once loaded, the generic key otherwise */
  headerTitle(): string {
    return this.safeValue()?.name ?? 'user.detail.title';
  }

  onDeleted(): void {
    void this.router.navigate(['/users']);
  }

  saveRoles(userId: number): void {
    if (this.sending() || !this.rolesChanged()) {
      return;
    }
    this.sending.set(true);
    void firstValueFrom(this.http.post<ActionResponse>('/users/' + userId + '/assign-roles', { roles: this.selectedRoles }))
      .then((res) => {
        this.sending.set(false);
        // the endpoint may answer with a redirect rather than JSON — then the page says it itself
        this.toast.success(res?.message ?? this.translate.instant('user.detail.roles_saved'));
        this.data.reload();
      })
      .catch((err: unknown) => {
        this.sending.set(false);
        this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic');
      });
  }
}
