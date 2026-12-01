# Round 6 / W1: the fifteen server-list pages no longer bind `(pageChange)` — the table announces a change once,
# through `queryChange`. Removes the binding, the `onPage` handler (with the comment right above it) and makes
# `onQuery` take `query.sort` as it comes. Run once from frontend/src/app/features.
import io
import re

FILES = [
    'custodies/pages/list/list', 'custodies/pages/mine-movements/mine-movements', 'custodies/pages/movements/movements',
    'custodies/pages/return-requests/return-requests', 'expenses/pages/edit-requests/edit-requests', 'expenses/pages/list/list',
    'expenses/pages/mine/mine', 'hr/pages/salary-history-list/salary-history-list', 'procurement/pages/suppliers/suppliers',
    'social-cases/pages/mine/mine', 'transfers/pages/list/list', 'treasury/pages/list/list',
]
for name in FILES:
    path = f'{name}.component.ts'
    lines = io.open(path, encoding='utf8').read().split('\n')
    out = []
    removed_binding = removed_method = 0
    i = 0
    while i < len(lines):
        line = lines[i]
        if '(pageChange)="onPage($event)"' in line:
            removed_binding += 1
            i += 1
            continue
        if re.match(r'^  onPage\(event: \{ page: number; per_page: number; sort\?: string \}\): void \{$', line):
            # a comment block directly above belongs to the method
            while out and out[-1].strip().startswith(('*', '/**')) and not out[-1].strip().startswith('*/'):
                out.pop()
            # pop until (and including) the opening '/**'
            k = len(out) - 1
            while k >= 0 and out[k].strip() != '/**':
                if not out[k].strip().startswith('*'):
                    break
                k -= 1
            if k >= 0 and out[k].strip() == '/**':
                del out[k:]
            # the method body: to the first line that is exactly the class-member closing brace
            j = i + 1
            while j < len(lines) and lines[j] != '  }':
                j += 1
            removed_method += 1
            i = j + 1
            # no double blank line left behind
            while out and out[-1].strip() == '' and len(out) > 1 and out[-2].strip() == '':
                out.pop()
            continue
        out.append(line)
        i += 1
    text = '\n'.join(out)
    n_sort = text.count("sort: query.sort !== '' ? query.sort : p.sort,")
    text = text.replace("sort: query.sort !== '' ? query.sort : p.sort,", 'sort: query.sort,')
    io.open(path, 'w', encoding='utf8', newline='\n').write(text)
    print(f'{name}: binding {removed_binding}, method {removed_method}, sort line {n_sort}')
