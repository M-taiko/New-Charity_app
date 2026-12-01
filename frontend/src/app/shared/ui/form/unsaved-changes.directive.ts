import { Directive, DestroyRef, contentChildren, effect, inject } from '@angular/core';
import { NgControl, NgForm } from '@angular/forms';
import { UnsavedChangesService } from '@core/guards/unsaved-changes.guard';

/**
 * W6 (round 6): `form[appUnsavedChanges]` — the form reports its unsaved input to the one place
 * that asks before it is lost (`UnsavedChangesService`: the route guard and `beforeunload`).
 * A form is "unsaved" from the first keystroke until `markSaved()` — which a page calls when its
 * save was answered, before it leaves or to let the form be edited again.
 *
 *   <form appValidSubmit appUnsavedChanges …>     …  this.unsaved().markSaved();  // on success
 */
@Directive({
  selector: 'form[appUnsavedChanges]',
  exportAs: 'appUnsavedChanges',
})
export class UnsavedChangesDirective {
  private readonly form = inject(NgForm);
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly holder = Symbol('form');

  /** every control in the form; `dirty` is no signal, so their events are what re-reads it */
  private readonly controls = contentChildren(NgControl, { descendants: true });

  constructor() {
    effect((onCleanup) => {
      const subscriptions = this.controls().map((control) => {
        const events = control.control?.events;
        if (events === undefined) {
          return null;
        }
        return events.subscribe(() => {
          this.sync();
        });
      });
      this.sync();
      onCleanup(() => {
        for (const subscription of subscriptions) {
          subscription?.unsubscribe();
        }
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.unsaved.set(this.holder, false);
    });
  }

  /** the save was answered: nothing is unsaved any more (the form is pristine again, ready for the next edit) */
  markSaved(): void {
    this.form.control.markAsPristine();
    this.unsaved.set(this.holder, false);
  }

  private sync(): void {
    this.unsaved.set(this.holder, this.form.dirty === true);
  }
}
