# Round 6 / W1: the three list pages whose query handler took the search text only now take the page, the page
# size and the sort from the same event (the table announces once); the treasury list's unused onPage goes.
# Run once from frontend/src/app/features.
import io
import re


def patch(path, replacements):
    text = io.open(path, encoding='utf8').read()
    for old, new in replacements:
        assert old in text, f'{path}: not found: {old[:70]}'
        text = text.replace(old, new, 1)
    io.open(path, 'w', encoding='utf8', newline='\n').write(text)
    print('patched', path)


ONLY_TEXT = """  /**
   * N-08: the table's search box reaches the server. It used to be typed into
   * nothing: the table emitted its query and nobody listened. Paging is
   * `onPage`'s; only the text is handled here.
   */
  onQuery(query: TableQuery): void {
    if (this.params().q === query.q) {
      return;
    }
"""
FULL = """  /**
   * N-08: the table's search box reaches the server. It used to be typed into
   * nothing: the table emitted its query and nobody listened. W1 (round 6): the
   * table announces each change once — the page, the page size and the sort
   * travel in the same query as the text.
   */
  onQuery(query: TableQuery): void {
    const current = this.params();
    if (current.q === query.q && current.page === query.page && current.per_page === query.perPage && (current as { sort?: string }).sort === query.sort) {
      return;
    }
"""

# social-cases list and tasks list: the same two handlers
for path in ['social-cases/pages/list/list.component.ts', 'tasks/pages/list/list.component.ts']:
    text = io.open(path, encoding='utf8').read()
    assert ONLY_TEXT in text, path
    text = text.replace(ONLY_TEXT, FULL, 1)
    old_update = "    this.params.update((p) => ({ ...p, q: query.q, page: 1 }));\n    reloadList(this.data);\n  }\n"
    assert old_update in text, path
    text = text.replace(old_update, "    this.params.update((p) => ({ ...p, q: query.q, page: query.page, per_page: query.perPage, sort: query.sort }));\n    reloadList(this.data);\n  }\n", 1)
    # the page handler goes
    m = re.search(r"\n  onPage\(event: \{ page: number; per_page: number; sort\?: string \}\): void \{\n.*?\n  \}\n", text, re.S)
    assert m, path
    text = text[:m.start()] + text[m.end():]
    text = text.replace('          (pageChange)="onPage($event)"\n', '', 1)
    assert 'onPage' not in text, path
    io.open(path, 'w', encoding='utf8', newline='\n').write(text)
    print('patched', path)

# purchase list: the text went through setParam (page 1); one handler now
patch('procurement/pages/purchase-list/purchase-list.component.ts', [
    (ONLY_TEXT + "    this.setParam('q', query.q);\n  }\n",
     FULL + "    this.params.update((p) => ({ ...p, q: query.q, page: query.page, per_page: query.perPage, sort: query.sort }));\n    reloadList(this.data);\n  }\n"),
    ("""  onPage(event: { page: number; per_page: number; sort?: string }): void {
    // p-table re-emits onLazyLoad on every render — only reload on real changes
    const current = this.params();
    const sort = event.sort ?? '';
    if (current.page === event.page && current.per_page === event.per_page && (current as { sort?: string }).sort === sort) {
      return;
    }
    this.params.update((p) => ({ ...p, page: event.page, per_page: event.per_page, sort }));
    reloadList(this.data);
  }
""", ''),
    ('          (pageChange)="onPage($event)"\n', ''),
])

# treasury list: its page handler stayed behind (another signature)
patch('treasury/pages/list/list.component.ts', [
    ("""  onPage(event: { page: number; per_page: number; sort: string }): void {
    const current = this.params();
    if (current.page === event.page && current.per_page === event.per_page && (current as { sort?: string }).sort === event.sort) {
      return;
    }
    this.params.set({ ...current, page: event.page, per_page: event.per_page, sort: event.sort });
    this.data.reload();
  }

""", ''),
])
