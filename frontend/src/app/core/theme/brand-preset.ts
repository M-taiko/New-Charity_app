import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

// Naguib Selim Foundation — PrimeNG preset rebuilt on the charity palette
// (RD-1.3). Light: bronze-brown #633F19 on warm white. Dark: apricot-gold
// #F1BC8C on espresso. Semantic scales
// are built from success #10B981 / danger #E11D48 / warning #F59E0B / info
// #3B82F6 with darker hover/active steps and the RD-1.1 soft tints.
//
// Shape follows the Zad UI pattern: a control is its .z-btn / .z-input — the
// control radius, one base line and .5rem .75rem of padding (the app's one
// --control-h), the small one its .z-btn-sm; an overlay takes the popover
// radius and a dialog the card radius. The radius tokens are the pattern's own
// CSS variables, so PrimeNG and the kit never drift.
const INK = '#2D1600'; // on-primary-container — deepest brand step
const BRAND = '#633F19'; // primary
const BRAND_HOVER = '#4F3113';
const PRIMARY_CONTAINER = '#E9E2D4';
const SECONDARY = '#7E562E';
const SECONDARY_CONTAINER = '#F6ECE6';
const WHITE = '#FFFFFF';
const SURFACE = '#FFF8F5'; // page surface
const CONTAINER = '#FCF2EB'; // surface-container — the pattern's surface-50
const CONTAINER_HIGH = '#F0E6E0'; // surface-container-high
const OUTLINE = '#D4C3B7';
const TEXT = '#1F1B17';
const MUTED = '#50453B';

// Dark scheme: espresso surfaces, apricot-gold primary
const D_PRIMARY = '#F1BC8C';
const D_ON_PRIMARY = '#492904';
const D_PRIMARY_HOVER = '#F7CDA6';
const D_BG = '#17130F';
const D_SURFACE = '#231F1B';
const D_RAISED = '#2E2925';
const D_BORDER = '#50453B';
const D_BORDER_STRONG = '#6B5D52';
const D_TEXT = '#EAE1DB';
const D_MUTED = '#D4C3B7';

// Semantic action colors (RD-1.1) — 500s carry the identity, 600/700 are the
// hover/active steps, 50/100 are the Stitch solid tints for soft surfaces.
const GREEN = '#10B981';
const GREEN_HOVER = '#0B8A61';
const GREEN_ACTIVE = '#087A54';
const GREEN_SOFT = '#ECFDF5';

const RED = '#E11D48';
const RED_HOVER = '#BE123C';
const RED_ACTIVE = '#9F1239';
const RED_SOFT = '#FFF1F2';

const AMBER = '#F59E0B';
const AMBER_HOVER = '#B45309';
const AMBER_ACTIVE = '#92400E';
const AMBER_SOFT = '#FFFBEB';

const BLUE = '#3B82F6';
const BLUE_HOVER = '#2563EB';
const BLUE_ACTIVE = '#1D4ED8';
const BLUE_SOFT = '#EFF6FF';

export const brandPreset = definePreset(Aura, {
  // Primitive color scales: consumed by button/tag/message/toast/badge
  // severities success, danger, warn and info.
  primitive: {
    green: {
      50: GREEN_SOFT,
      100: '#D1FAE5',
      200: '#A7F3D0',
      300: '#6EE7B7',
      400: '#34D399',
      500: GREEN,
      600: GREEN_HOVER,
      700: GREEN_ACTIVE,
      800: GREEN_HOVER,
      900: GREEN_ACTIVE,
      950: '#064E3B',
    },
    red: {
      50: RED_SOFT,
      100: '#FFE4E6',
      200: '#FECDD3',
      300: '#FDA4AF',
      400: '#FB7185',
      500: RED,
      600: RED_HOVER,
      700: RED_ACTIVE,
      800: RED_HOVER,
      900: RED_ACTIVE,
      950: '#4C0519',
    },
    orange: {
      50: AMBER_SOFT,
      100: '#FEF3C7',
      200: '#FDE68A',
      300: '#FCD34D',
      400: '#FBBF24',
      500: AMBER,
      600: AMBER_HOVER,
      700: AMBER_ACTIVE,
      800: AMBER_HOVER,
      900: AMBER_ACTIVE,
      950: '#451A03',
    },
    blue: {
      50: BLUE_SOFT,
      100: '#DBEAFE',
      200: '#BFDBFE',
      300: '#93C5FD',
      400: '#60A5FA',
      500: BLUE,
      600: BLUE_HOVER,
      700: BLUE_ACTIVE,
      800: BLUE_HOVER,
      900: BLUE_ACTIVE,
      950: '#172554',
    },
  },
  semantic: {
    primary: {
      50: PRIMARY_CONTAINER,
      100: PRIMARY_CONTAINER,
      200: SECONDARY_CONTAINER,
      300: SECONDARY,
      400: SECONDARY,
      500: BRAND,
      600: BRAND,
      700: BRAND_HOVER,
      800: BRAND_HOVER,
      900: INK,
      950: INK,
    },
    surface: {
      0: WHITE,
      50: SURFACE,
      100: CONTAINER,
      200: CONTAINER_HIGH,
      300: OUTLINE,
      400: MUTED,
      500: TEXT,
      600: BRAND,
      700: BRAND,
      800: BRAND_HOVER,
      900: INK,
      950: INK,
    },
    colorScheme: {
      light: {
        primary: { color: BRAND, contrastColor: WHITE, hoverColor: BRAND_HOVER, activeColor: BRAND_HOVER },
        content: { background: WHITE, hoverBackground: CONTAINER, borderColor: OUTLINE },
        // the kit's input is the card's own white with the field border
        formField: { background: WHITE, borderColor: OUTLINE },
        text: { color: TEXT, mutedColor: MUTED, hoverColor: TEXT },
        focusRing: { color: BRAND },
        // Overlay lists: white panels, container hover, primary-container selection
        overlay: {
          select: { background: '{content.background}', borderColor: '{content.border.color}', color: '{text.color}' },
          popover: { background: '{content.background}', borderColor: '{content.border.color}', color: '{text.color}' },
        },
        highlight: {
          background: '{surface.100}',
          focusBackground: '{surface.200}',
          color: '{text.color}',
          focusColor: '{text.color}',
        },
        list: {
          option: { focusBackground: '{surface.100}', focusColor: '{text.color}' },
        },
        navigation: {
          item: { focusColor: '{text.color}' },
        },
      },
      dark: {
        // dark theme: espresso surfaces + apricot-gold primary — same as CSS tokens
        primary: { color: D_PRIMARY, contrastColor: D_ON_PRIMARY, hoverColor: D_PRIMARY_HOVER, activeColor: D_PRIMARY_HOVER },
        content: { background: D_SURFACE, hoverBackground: D_RAISED, borderColor: D_BORDER },
        formField: { background: D_BG, borderColor: D_BORDER },
        text: { color: D_TEXT, mutedColor: D_MUTED, hoverColor: D_TEXT },
        focusRing: { color: D_PRIMARY },
        overlay: {
          select: { background: D_SURFACE, borderColor: D_BORDER, color: D_TEXT },
          popover: { background: D_SURFACE, borderColor: D_BORDER, color: D_TEXT },
        },
        highlight: {
          background: D_BORDER,
          focusBackground: D_BORDER_STRONG,
          color: WHITE,
          focusColor: WHITE,
        },
        list: {
          option: { focusBackground: D_RAISED, focusColor: D_TEXT },
        },
      },
    },
  },
  components: {
    dialog: {
      root: { borderRadius: 'var(--z-radius-xl)' },
    },
    menu: { root: { borderRadius: 'var(--z-radius-lg)' } },
    select: {
      root: { borderRadius: 'var(--z-control-radius)' },
      overlay: { borderRadius: 'var(--z-radius-lg)' },
    },
    multiselect: {
      root: { borderRadius: 'var(--z-control-radius)' },
      overlay: { borderRadius: 'var(--z-radius-lg)' },
    },
    inputtext: { root: { borderRadius: 'var(--z-control-radius)' } },
    // W14 (round 6): the label asks for 600 — the pattern's 500 reads lighter
    // in Arabic than the weight the design measured for
    button: { root: { borderRadius: 'var(--z-control-radius)', label: { fontWeight: '600' } } },
    formField: {
      root: { borderRadius: 'var(--z-control-radius)' },
    },
    datatable: {
      header: { background: 'var(--z-surface-50)', borderColor: 'var(--z-border)' },
    },
  },
});
