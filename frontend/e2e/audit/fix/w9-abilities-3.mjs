// FIX ROUND / W9 — run once (from frontend/src/app/features): the new / edit / transfer routes say what they
// demand (`data: { ability }`) and are guarded (`abilityGuard`, after authGuard so /me has answered).
// Existing keys only. A user without the ability gets the forbidden page, not a form that cannot save.
//   node e2e/audit/fix/w9-abilities-3.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const IMPORT = "import { abilityGuard } from '@core/permissions/permissions';\n";
const SPEND = "['may_spend', 'owns_custody']";

const FILES = {
  'treasury/treasury.routes.ts': { new: "'may_manage_treasury'", transfer: "'may_manage_treasury'", ':id/edit': "'may_manage_treasury'" },
  'custodies/custodies.routes.ts': { new: "['may_create_custody', 'is_agent']", ':id/edit': "['may_create_custody', 'may_approve_custody']" },
  'expenses/expenses.routes.ts': { new: SPEND, ':id/edit': SPEND, ':id/edit-request': SPEND },
  'transfers/transfers.routes.ts': { new: "'may_transfer_custody'" },
  'users/users.routes.ts': { new: "'may_manage_users'", ':id/edit': "'may_manage_users'" },
  'social-cases/social-cases.routes.ts': { new: "['may_manage_social_cases', 'is_researcher']", ':id/edit': "['may_manage_social_cases', 'may_review_social_case']" },
  'settings/settings.routes.ts': { '': "'may_manage_settings'" },
};

for (const [file, byPath] of Object.entries(FILES)) {
  let text = readFileSync(file, 'utf8');
  if (text.includes('abilityGuard')) {
    console.log('already', file);
    continue;
  }
  const lines = text.split('\n');
  let done = 0;
  lines.forEach((line, i) => {
    const match = /^(\s*)\{ (canDeactivate: \[unsavedChangesGuard\], )?path: '([^']*)',/.exec(line);
    if (match === null) return;
    const ability = byPath[match[3]];
    if (ability === undefined) return;
    lines[i] = `${match[1]}{ canActivate: [abilityGuard], data: { ability: ${ability} }, ${match[2] ?? ''}path: '${match[3]}',${line.slice(match[0].length)}`;
    done += 1;
  });
  if (done !== Object.keys(byPath).length) throw new Error(`${file}: ${done} of ${Object.keys(byPath).length} routes`);
  const firstImport = lines.findIndex((line) => line.startsWith('import '));
  const lastImport = lines.map((line, i) => (line.startsWith('import ') ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  lines.splice(lastImport + 1, 0, IMPORT.trimEnd());
  writeFileSync(file, lines.join('\n'));
  console.log('patched', file, `(${done} routes)`);
}
