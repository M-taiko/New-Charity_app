// FIX ROUND / W10 — run once (from frontend/src/app): every control that had no accessible name gets one.
//   A. a p-select / p-multiselect inside <app-field controlId="X"> is named by the field's label id
//   B. the filter panel's selects and date pickers are named by their own label
//   C–F. the toolbar select on the treasury detail, the roles select on the user detail, the chat
//        composer and the line-items number inputs get a name
//   node e2e/audit/fix/w10-names.mjs
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir) => readdirSync(dir).flatMap((entry) => {
  const full = join(dir, entry);
  if (statSync(full).isDirectory()) return walk(full);
  return entry.endsWith('.ts') ? [full] : [];
});

const edit = (file, pairs) => {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: missing ${from.slice(0, 70)}`);
    text = text.replace(from, to);
  }
  writeFileSync(file, text);
  console.log('patched', file);
};

// ── A ──────────────────────────────────────────────────────────────────────────────────────────────
let named = 0;
for (const file of walk('.')) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes('<app-field') || (!text.includes('<p-select') && !text.includes('<p-multiselect'))) continue;
  /** replacements from the end backwards, so earlier offsets stay valid */
  const edits = [];
  for (const field of text.matchAll(/<app-field\b([^>]*)>([\s\S]*?)<\/app-field>/g)) {
    const id = /controlId="([^"]+)"/.exec(field[1])?.[1];
    if (id === undefined) continue;
    const body = field[2];
    const bodyStart = field.index + field[0].indexOf(body);
    for (const control of body.matchAll(/<p-(select|multiselect)\b/g)) {
      // the element up to its ">", to see whether it is named already
      const elementEnd = body.indexOf('>', control.index);
      const element = body.slice(control.index, elementEnd);
      if (element.includes('ariaLabelledBy') || element.includes('ariaLabel')) continue;
      edits.push({ at: bodyStart + control.index + control[0].length, insert: ` [ariaLabelledBy]="'${id}-label'"` });
    }
  }
  if (edits.length === 0) continue;
  let next = text;
  for (const e of edits.sort((a, b) => b.at - a.at)) next = next.slice(0, e.at) + e.insert + next.slice(e.at);
  writeFileSync(file, next);
  named += edits.length;
  console.log(edits.length, file.replaceAll('\\', '/'));
}
console.log(`A: ${named} select(s) named by their field's label`);

// ── B: the filter panel ──────────────────────────────────────────────────────────────────────────
edit('shared/ui/table-filters/table-filters.component.ts', [
  ['<span class="table-filters__label">{{ def.label | translate }}</span>', '<span class="table-filters__label" [attr.id]="\'filter-label-\' + def.key">{{ def.label | translate }}</span>'],
  ['<p-select appendTo="body" [options]="optionsFor(def)" optionLabel="label" optionValue="value"\n                            [ngModel]="draftValue(def.key)" (ngModelChange)="setDraft(def.key, $event)"',
   '<p-select appendTo="body" [ariaLabelledBy]="\'filter-label-\' + def.key" [options]="optionsFor(def)" optionLabel="label" optionValue="value"\n                            [ngModel]="draftValue(def.key)" (ngModelChange)="setDraft(def.key, $event)"'],
  ['<p-multiselect appendTo="body" [options]="optionsFor(def)" optionLabel="label"', '<p-multiselect appendTo="body" [ariaLabelledBy]="\'filter-label-\' + def.key" [options]="optionsFor(def)" optionLabel="label"'],
  ['<p-select appendTo="body" [options]="yesNo" optionLabel="label" optionValue="value"', '<p-select appendTo="body" [ariaLabelledBy]="\'filter-label-\' + def.key" [options]="yesNo" optionLabel="label" optionValue="value"'],
  ['<p-datepicker appendTo="body" view="date" dateFormat="yy-mm-dd" [showIcon]="true"\n                                  [placeholder]="\'common.from\' | translate"',
   '<p-datepicker appendTo="body" [ariaLabelledBy]="\'filter-label-\' + def.key" view="date" dateFormat="yy-mm-dd" [showIcon]="true"\n                                  [placeholder]="\'common.from\' | translate"'],
  ['<p-datepicker appendTo="body" view="date" dateFormat="yy-mm-dd" [showIcon]="true"\n                                  [placeholder]="\'common.to\' | translate"',
   '<p-datepicker appendTo="body" [ariaLabelledBy]="\'filter-label-\' + def.key" view="date" dateFormat="yy-mm-dd" [showIcon]="true"\n                                  [placeholder]="\'common.to\' | translate"'],
  ['<p-datepicker appendTo="body" view="month" dateFormat="yy-mm"\n                                [ngModel]="draftValue(def.key)"', '<p-datepicker appendTo="body" [ariaLabelledBy]="\'filter-label-\' + def.key" view="month" dateFormat="yy-mm"\n                                [ngModel]="draftValue(def.key)"'],
]);

// ── C: the treasury detail's type filter (a toolbar select with a placeholder only) ─────────────────
edit('features/treasury/pages/detail/detail.component.ts', [
  ['              <p-select appendTo="body"\n                [options]="typeOptions"', '              <p-select appendTo="body" [ariaLabel]="\'common.type\' | translate"\n                [options]="typeOptions"'],
]);

// ── D: the roles select on the user detail — named by the section heading above it ───────────────────
edit('features/users/pages/detail/detail.component.ts', [
  ['          <h3 class="form-section__title">{{ \'user.form.roles\' | translate }}</h3>', '          <h3 class="form-section__title" id="user-detail-roles-title">{{ \'user.form.roles\' | translate }}</h3>'],
  ['<p-select appendTo="body" [options]="roleOptions" optionLabel="label" optionValue="value" [(ngModel)]="selectedRoles"', '<p-select appendTo="body" [ariaLabelledBy]="\'user-detail-roles-title\'" [options]="roleOptions" optionLabel="label" optionValue="value" [(ngModel)]="selectedRoles"'],
]);

// ── E: the chat composer — a field without a label text: its placeholder names it ─────────────────────
edit('features/chat/pages/chat/chat.component.ts', [
  ['            [(ngModel)]="draft"\n            name="draft"\n            [placeholder]="\'chat.placeholder\' | translate"', '            [(ngModel)]="draft"\n            name="draft"\n            [attr.aria-label]="\'chat.placeholder\' | translate"\n            [placeholder]="\'chat.placeholder\' | translate"'],
]);

// ── F: the line-items number inputs — the name sat on the host, never on the input ─────────────────────
edit('shared/ui/line-items-editor/line-items-editor.component.ts', [
  ['            [showButtons]="true"\n            [attr.aria-label]="\'expense.form.line_items.quantity\' | translate"', '            [showButtons]="true"\n            [ariaLabel]="\'expense.form.line_items.quantity\' | translate"'],
  ['            mode="decimal"\n            [attr.aria-label]="\'expense.form.line_items.unit_price\' | translate"', '            mode="decimal"\n            [ariaLabel]="\'expense.form.line_items.unit_price\' | translate"'],
]);
