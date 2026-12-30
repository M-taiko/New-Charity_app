/**
 * Types for the vanilla pattern scripts next to this file (zad-ui.js, zad-render.js). They have no
 * exports: they register `window.ZadUI`, `window.ZadRender` and `window.ZadCharts`, and
 * `ZadUI.mount(root)` leaves an API on the root element.
 */
export {}

declare global {
  /** A page or a heading in the navigation. */
  interface ZadNavItem {
    readonly label: string
    readonly icon?: string
    /** The page's address. `'#'` is a placeholder: it keeps no tab and cannot be opened. */
    readonly href?: string
    /** Shown for the page on screen. A kept page (`fav`) is active in Quick access only. */
    readonly active?: boolean
    /** Starred: listed under Quick access. */
    readonly fav?: boolean
    readonly items?: readonly ZadNavItem[]
  }

  interface ZadNavSection {
    readonly label: string
    readonly open?: boolean
    readonly count?: number
    readonly items?: readonly ZadNavItem[]
  }

  /** A section of several pages: an accordion. */
  interface ZadNavModule {
    readonly label: string
    readonly icon?: string
    readonly open?: boolean
    readonly active?: boolean
    readonly cols?: number
    readonly loose?: readonly ZadNavItem[]
    readonly sections?: readonly ZadNavSection[]
  }

  interface ZadNavModel {
    /** Home, then each section of one page: plain links. */
    readonly roots?: readonly ZadNavItem[]
    /** The starred pages, directly under Home. */
    readonly quick?: {
      readonly label: string
      readonly icon?: string
      readonly open?: boolean
      /** Shown while nothing is starred. */
      readonly empty?: string
      readonly items?: readonly ZadNavItem[]
    }
    readonly modules?: readonly ZadNavModule[]
    /** The star buttons' names; `{label}` is the page's name. */
    readonly labels?: { readonly star?: string; readonly unstar?: string }
  }

  interface ZadDonutSlice {
    readonly label: string
    readonly value: number
    readonly color: string
  }

  interface ZadLineSeries {
    readonly label?: string
    readonly color: string
    readonly values: readonly number[]
    readonly dashed?: boolean
    readonly fill?: number
    readonly width?: number
  }

  interface ZadBarsData {
    readonly labels: readonly string[]
    readonly values: readonly number[]
    readonly previous?: readonly number[]
    readonly color?: string
  }

  /** A line of the chart tooltip: a series' name and its figure at the pointer. */
  interface ZadTooltipLine {
    readonly label: string
    readonly value: string
    readonly color?: string
  }

  interface ZadOpenTab {
    readonly href: string
    readonly label: string
  }

  interface ZadChartsApi {
    spark(host: HTMLElement, values: number[], color?: string): void
    donut(host: HTMLElement, items: ZadDonutSlice[], opts?: { center?: { value?: string; label?: string } }): void
    lines(host: HTMLElement, series: ZadLineSeries[], labels: readonly string[], opts?: { height?: number }): void
    bars(host: HTMLElement, data: ZadBarsData, opts?: { height?: number; fade?: boolean; seriesLabel?: string; previousLabel?: string }): void
    compact(value: number): string
  }

  interface ZadToastOptions {
    readonly severity?: 'info' | 'success' | 'warn' | 'danger'
    readonly summary?: string
    readonly life?: number
  }

  type ZadNavMode = 'static' | 'slim' | 'slim-plus' | 'overlay'
  type ZadFormSize = 'regular' | 'double' | 'fullscreen'

  /** What `ZadUI.mount(root)` leaves on the root element. */
  interface ZadMountedApi {
    setTheme(dark: boolean, persist?: boolean): void
    setMode(mode: ZadNavMode, persist?: boolean): void
    setNavTheme(primary: boolean): void
    /** Marks the page's link active in every copy of the menu and opens its section alone. */
    activate(link: HTMLElement): void
    closePopovers(): void
    popover(id: string, open?: boolean): void
    toast(message: string, opts?: ZadToastOptions): void
    charts: ZadChartsApi
    /** The open-page tabs: a working set kept with Ctrl+click, not a history. */
    readonly tabs: {
      list(): ZadOpenTab[]
      keep(href: string, label: string): boolean
      close(href: string): void
    }
    /** The tooltip every chart shares, for a chart drawn by another library. */
    readonly chartTip: {
      show(title: string, lines: readonly ZadTooltipLine[], x: number, y: number): void
      hide(): void
    }
    /** Sizes a form's dialog by the fields it holds and returns the size. */
    fitForm(dialog: HTMLElement): ZadFormSize
    /** For dialogs a framework opens itself; `zad:dialogclose` fires on the mask. */
    readonly dialog: {
      open(mask: HTMLElement): void
      close(mask: HTMLElement): void
    }
  }

  interface Window {
    ZadUI?: { mount(root: HTMLElement): ZadMountedApi; compact(value: number): string; money(value: number, currency?: string): string; version: string }
    ZadRender?: { nav(root: HTMLElement, model: ZadNavModel): void }
    ZadCharts?: ZadChartsApi
  }

  interface HTMLElement {
    ZadUI?: ZadMountedApi
  }
}
