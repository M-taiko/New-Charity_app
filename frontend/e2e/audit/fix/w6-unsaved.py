# FIX ROUND / W6 — run once (from frontend/src/app/features): every page form reports its unsaved input
# itself through `form[appUnsavedChanges]`; the six copies of `hasUnsavedChanges()` go; a save that was
# answered clears the report (`this.unsaved()?.markSaved()`), so leaving after a save asks nothing.
#   cd frontend/src/app/features && python ../../../e2e/audit/fix/w6-unsaved.py
import io
import re

FILES = [
    'custodies/pages/new/new', 'custodies/pages/edit/edit', 'expenses/pages/new/new',
    'expenses/pages/edit-request/edit-request', 'hr/pages/employee-form/employee-form',
    'hr/pages/salary-edit/salary-edit', 'procurement/pages/maintenance-new/maintenance-new',
    'procurement/pages/purchase-new/purchase-new', 'social-cases/pages/new/new', 'tasks/pages/new/new',
    'transfers/pages/new/new', 'treasury/pages/transfer/transfer', 'treasury/pages/new/new',
    'users/pages/new/new',
]

OLD_COPY = re.compile(
    r"  /\*\* UX-6\.4: dirty template form → the unsaved-changes guard warns on leave \*/\n"
    r"  private formRef = viewChild<NgForm>\('f'\);\n"
    r"  hasUnsavedChanges\(\): boolean \{\n"
    r"    const form = this\.formRef\(\);\n"
    r"    return form\?\.dirty === true && !this\.sending\?\.\(\);\n"
    r"  \}\n",
)
NEW_FIELD = (
    "  /** W6 (round 6): the form reports its unsaved input itself (`appUnsavedChanges`); a save that was answered clears it */\n"
    "  private readonly unsaved = viewChild(UnsavedChangesDirective);\n"
)
IMPORT_ANCHOR = "import { ValidSubmitDirective } from '@shared/ui/form/valid-submit.directive';\n"
IMPORT_NEW = "import { UnsavedChangesDirective } from '@shared/ui/form/unsaved-changes.directive';\n"

for name in FILES:
    path = name + '.component.ts'
    text = io.open(path, encoding='utf8').read()

    # 1. the form element carries the directive
    lines = text.split('\n')
    form_indexes = [i for i, line in enumerate(lines) if '<form ' in line and 'appValidSubmit' in line]
    assert len(form_indexes) == 1, (path, len(form_indexes))
    i = form_indexes[0]
    assert 'appUnsavedChanges' not in lines[i], path
    lines[i] = lines[i].replace('appValidSubmit', 'appValidSubmit appUnsavedChanges', 1)
    text = '\n'.join(lines)

    # 2. the copy of hasUnsavedChanges() goes (where there is one)
    copies = len(OLD_COPY.findall(text))
    text = OLD_COPY.sub(NEW_FIELD, text)
    if copies == 0:
        # the component had no copy: the field goes right before the class's first member
        m = re.search(r"\nexport class [A-Za-z0-9_]+(?: implements [A-Za-z0-9_, ]+)? \{\n", text)
        assert m, path
        text = text[:m.end()] + NEW_FIELD + text[m.end():]

    # 3. import + the component's imports array
    assert text.count(IMPORT_ANCHOR) == 1, path
    text = text.replace(IMPORT_ANCHOR, IMPORT_ANCHOR + IMPORT_NEW, 1)
    text, n = re.subn(r"imports: \[([^,\]]*), ValidSubmitDirective,", lambda mm: f"imports: [{mm.group(1)}, ValidSubmitDirective, UnsavedChangesDirective,", text, count=1)
    if n == 0:
        text, n = re.subn(r"imports: \[\s*ValidSubmitDirective", "imports: [UnsavedChangesDirective, ValidSubmitDirective", text, count=1)
    assert n == 1, (path, 'imports array')

    # 4. the save that was answered clears the report (the first success toast is the save's)
    anchor = 'this.toast.success(res.message);'
    assert text.count(anchor) >= 1, path
    pos = text.index(anchor)
    line_start = text.rfind('\n', 0, pos) + 1
    indentation = text[line_start:pos]
    if indentation.strip() == '':
        text = text[:pos] + 'this.unsaved()?.markSaved();\n' + indentation + text[pos:]
    else:
        text = text[:pos] + 'this.unsaved()?.markSaved(); ' + text[pos:]

    # 5. NgForm no longer used → out of the import
    if len(re.findall(r"\bNgForm\b", text)) == 1:
        text = re.sub(r"import \{([^}]*)\bNgForm\b,?\s*([^}]*)\} from '@angular/forms';", lambda mm: "import {" + (mm.group(1) + mm.group(2)).strip().rstrip(',').strip() + "} from '@angular/forms';", text, count=1)
        text = re.sub(r"import \{\s*\} from '@angular/forms';\n", '', text, count=1)
        text = re.sub(r"import \{ type NgForm \} from '@angular/forms';\n", '', text, count=1)

    io.open(path, 'w', encoding='utf8', newline='\n').write(text)
    print('patched', path, f'(copies replaced: {copies})')
