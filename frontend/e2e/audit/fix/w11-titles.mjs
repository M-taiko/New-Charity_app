// FIX ROUND / W11 — run once (from frontend/src/app): a static `title="some.key"` on a component host is a
// real attribute with the key as its text. The ten sites are bound to the translated text, and the two
// hosts that carried them no longer reflect a static title.
//   node e2e/audit/fix/w11-titles.mjs
import { readFileSync, writeFileSync } from 'node:fs';

for (const name of ['treasury/pages/list/list', 'expenses/pages/new/new', 'expenses/pages/edit-request/edit-request']) {
  const file = `features/${name}.component.ts`;
  let text = readFileSync(file, 'utf8');
  let count = 0;
  text = text.replace(/<(app-form-section|app-chart-card) title="([a-z_.]+)"/g, (_match, tag, key) => {
    count += 1;
    return `<${tag} [title]="'${key}'"`;
  });
  writeFileSync(file, text);
  console.log(count, file);
}

const NOTE = 'W11 (round 6): a static title attribute on the host showed the translation key as a tooltip';
for (const file of ['shared/ui/form-section/form-section.component.ts', 'shared/ui/chart-card/chart-card.component.ts']) {
  let text = readFileSync(file, 'utf8');
  if (text.includes("'[attr.title]': 'null'")) {
    console.log('already', file);
    continue;
  }
  const existing = /host:\s*\{\n/.exec(text);
  if (existing !== null) {
    text = text.replace(existing[0], `${existing[0]}    // ${NOTE}\n    '[attr.title]': 'null',\n`);
  } else {
    const anchor = /(\n(\s*))changeDetection: ChangeDetectionStrategy/.exec(text);
    if (anchor === null) throw new Error(`${file}: no changeDetection line`);
    const indent = anchor[2];
    text = text.replace(anchor[0], `\n${indent}// ${NOTE}\n${indent}host: { '[attr.title]': 'null' },${anchor[0]}`);
  }
  writeFileSync(file, text);
  console.log('host', file);
}
