/*
 * File: pkg/index.d.mts
 * Desc: Declares the public options, input values and instance API.
 * Deps: None.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */

export interface URLSource {
  url: string;
}

export type Palette =
  | "github"
  | "monokai"
  | "solarized"
  | "high-contrast"
  | "dracula"
  | "darcula"
  | "nord"
  | "catppuccin"
  | "catppuccin-frappe"
  | "catppuccin-macchiato"
  | "rose-pine"
  | "rose-pine-moon"
  | "gruvbox"
  | "gruvbox-material"
  | "tokyo-night"
  | "tokyo-storm"
  | "tokyo-moon"
  | "one"
  | "material"
  | "material-ocean"
  | "night-owl"
  | "synthwave"
  | "ayu"
  | "everforest"
  | "kanagawa"
  | "selenized"
  | "vscode"
  | "monokai-dimmed"
  | "discord"
  | "slack"
  | "bonyur"
  | "sakura"
  | "bubblegum"
  | "candy"
  | "rose-gold"
  | "lavender"
  | "cyberpunk"
  | "sunset"
  | "volcano"
  | "amber"
  | "terminal"
  | "paper"
  | "ink"
  | "ocean"
  | "forest"
  | "mint"
  | "ice"
  | "sepia"
  | (string & {});

export type Scalar = string | number | bigint | boolean | null | undefined;
export type Table = readonly (readonly Scalar[])[] | readonly Record<string, Scalar>[];
export type Value = string | URLSource | Table;

export interface Options {
  /** Treat URL-shaped strings as literal content. */
  sourceType?: "auto" | "text";
  /** @default "," */
  delimiter?: string;
  /** @default true */
  headers?: boolean;
  /** @default true */
  skipEmptyLines?: boolean;
  /** @default 50 */
  pageSize?: number;
  /** @default false */
  search?: boolean;
  /** @default false */
  columnFilters?: boolean;
  /** @default all */
  visibleColumns?: readonly (number | string)[];
  /** @default false */
  copyCells?: boolean;
  /** @default true */
  animations?: boolean;
  /** @default false */
  appearAnimation?: boolean;
  /** @default true */
  toolbar?: boolean;
  /** @default true */
  credits?: boolean;
  /** @default true */
  displayContainer?: boolean;
  /** @default true */
  statusBar?: boolean;
  /** @default false */
  columnsButton?: boolean;
  /** @default true */
  sorting?: boolean;
  /** @default true */
  pagination?: boolean;
  /** @default Container */
  theme?: "light" | "dark" | null;
  /** @default Container or GitHub */
  palette?: Palette | null;
  /** @default Container */
  fontSize?: number | string | null;
  /** @default true */
  themeToggle?: boolean;
  /** @default true */
  fontSizeControls?: boolean;
  /** @default true */
  copyButton?: boolean;
  /** @default "regular" */
  controlsSize?: "xs" | "small" | "regular" | "large" | "xl";
  /** @default true */
  controlsCompact?: boolean;
  /** @default "top" */
  controlsPosition?: "top" | "bottom";
}

export interface Controller {
  readonly ready: Promise<boolean>;
  setOptions(changes: Options): void | Promise<boolean>;
  destroy(): void;
}

export const byCSVviewer: {
  (host: HTMLElement, value?: Value, options?: Options): Controller;
  readonly VERSION: string;
  readonly initialized: true;
  parse(input: string | Table, options?: Pick<Options, "delimiter" | "headers" | "skipEmptyLines">): { columns: string[]; rows: Scalar[][] };
};
export default byCSVviewer;

export interface Instance {
  readonly ready: Promise<boolean>;
  readonly api: Controller;
  update(value: Value | undefined, options?: Options): Promise<boolean>;
  destroy(): void;
}

/** Replaces an earlier instance on this host. Each update supplies a complete options snapshot. */
export function createInstance(host: HTMLElement, value?: Value, options?: Options): Instance;
