// FIX ROUND / W8 — run once (from frontend/): the five dialog wrappers, the quick view and the command
// palette get the one focus-restore directive, and the close button its accessible name.
//   node e2e/audit/fix/w8-dialogs.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const FILES = [
  'src/app/shared/ui/form-dialog/form-dialog.component.ts',
  'src/app/shared/ui/content-dialog/content-dialog.component.ts',
  'src/app/shared/ui/confirm-dialog/confirm-dialog.component.ts',
  'src/app/shared/ui/reason-dialog/reason-dialog.component.ts',
  'src/app/shared/ui/confirm-delete/confirm-delete.component.ts',
  'src/app/shared/ui/quick-view/quick-view.component.ts',
  'src/app/layout/command-palette/command-palette.component.ts',
];
const IMPORT_ANCHOR = "import { DialogModule } from 'primeng/dialog';\n";
const IMPORT_NEW = "import { DialogFocusRestoreDirective } from '@core/primeng/dialog-focus-restore.directive';\n";

for (const file of FILES) {
  let text = readFileSync(file, 'utf8');
  if (text.includes('appDialogFocusRestore')) {
    console.log('already', file);
    continue;
  }
  // the template: the directive on the dialog, the close button's name
  const tag = /<p-dialog appendTo="body"\n(\s*)/;
  const match = tag.exec(text);
  if (match === null) throw new Error(file + ': no <p-dialog appendTo="body"');
  const indentation = match[1];
  const extra = [`${indentation}appDialogFocusRestore`];
  if (!text.slice(match.index, match.index + 1400).includes('closeAriaLabel')) {
    extra.push(`${indentation}[closeAriaLabel]="'common.close' | translate"`);
  }
  text = text.slice(0, match.index + match[0].length) + extra.join('\n') + '\n' + text.slice(match.index + match[0].length);
  // the class: import + imports array
  if (text.split(IMPORT_ANCHOR).length !== 2) throw new Error(file + ': DialogModule import');
  text = text.replace(IMPORT_ANCHOR, IMPORT_ANCHOR + IMPORT_NEW);
  const array = /imports: \[([^\]]*)\]/;
  const arrayMatch = array.exec(text);
  if (arrayMatch === null || !arrayMatch[1].includes('DialogModule')) throw new Error(file + ': imports array');
  text = text.replace(arrayMatch[0], `imports: [${arrayMatch[1].replace('DialogModule', 'DialogModule, DialogFocusRestoreDirective')}]`);
  writeFileSync(file, text);
  console.log('patched', file, extra.length === 2 ? '(directive + close name)' : '(directive)');
}
