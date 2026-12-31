import { signal, type Signal } from '@angular/core';

/** the width under which a table row keeps only its "⋯" menu — the same as page-states.scss */
const PHONE_QUERY = '(max-width: 640px)';

const query = window.matchMedia(PHONE_QUERY);
const matches = signal(query.matches);
query.addEventListener('change', (event) => {
  matches.set(event.matches);
});

/** true on a phone-wide window, and kept so as it turns — one listener for the whole app */
export const phoneWidth: Signal<boolean> = matches.asReadonly();
