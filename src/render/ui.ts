// ターミナル描画の基本部品(色・幅・罫線・バー・スパークライン・表)

export interface Style {
  color: boolean;
  truecolor: boolean;
  bold(s: string): string;
  dim(s: string): string;
  ul(s: string): string;
  fg(hex: string, s: string): string;
  accent(s: string): string;
  good(s: string): string;
  warn(s: string): string;
  bad(s: string): string;
  muted(s: string): string;
}

const ESC = "\x1b[";
const ANSI_RE = /\x1b\[[0-9;]*m/g;

function nearest256(r: number, g: number, b: number): number {
  const q = (v: number) => Math.round((v / 255) * 5);
  return 16 + 36 * q(r) + 6 * q(g) + q(b);
}

export function makeStyle(color: boolean, truecolor = true): Style {
  const wrap = (open: string, close: string) => (s: string) => (color ? `${ESC}${open}m${s}${ESC}${close}m` : s);
  const fg = (hex: string, s: string) => {
    if (!color) return s;
    const n = parseInt(hex.replace("#", ""), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return truecolor ? `${ESC}38;2;${r};${g};${b}m${s}${ESC}39m` : `${ESC}38;5;${nearest256(r, g, b)}m${s}${ESC}39m`;
  };
  return {
    color,
    truecolor,
    bold: wrap("1", "22"),
    dim: wrap("2", "22"),
    ul: wrap("4", "24"),
    fg,
    accent: (s) => fg("#58a6ff", s),
    good: (s) => fg("#3fb950", s),
    warn: (s) => fg("#d29922", s),
    bad: (s) => fg("#f85149", s),
    muted: (s) => fg("#8b949e", s),
  };
}

export function detectColor(opts: { noColor?: boolean; isTTY: boolean; env: Record<string, string | undefined> }): boolean {
  if (opts.noColor) return false;
  const e = opts.env;
  if (e.NO_COLOR !== undefined && e.NO_COLOR !== "") return false;
  if (e.FORCE_COLOR && e.FORCE_COLOR !== "0") return true;
  if (e.TERM === "dumb") return false;
  return opts.isTTY;
}

export const stripAnsi = (s: string) => s.replace(ANSI_RE, "");

function cpWidth(cp: number): number {
  if (cp === 0 || cp === 0x200d || (cp >= 0x300 && cp <= 0x36f) || (cp >= 0xfe00 && cp <= 0xfe0f)) return 0;
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1faff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  )
    return 2;
  return 1;
}

/** 表示幅(ANSI を除外、全角は 2) */
export function vw(s: string): number {
  let w = 0;
  for (const ch of stripAnsi(s)) w += cpWidth(ch.codePointAt(0)!);
  return w;
}

export function pad(s: string, w: number, align: "l" | "r" = "l"): string {
  const gap = Math.max(0, w - vw(s));
  return align === "l" ? s + " ".repeat(gap) : " ".repeat(gap) + s;
}

/** 表示幅 w に収まるよう末尾を … で切る(ANSI は維持) */
export function truncate(s: string, w: number): string {
  if (vw(s) <= w) return s;
  if (w <= 1) return w === 1 ? "…" : "";
  let out = "";
  let cur = 0;
  let i = 0;
  while (i < s.length) {
    const m = /^\x1b\[[0-9;]*m/.exec(s.slice(i));
    if (m) {
      out += m[0];
      i += m[0].length;
      continue;
    }
    const cp = s.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    const cw = cpWidth(cp);
    if (cur + cw > w - 1) break;
    out += ch;
    cur += cw;
    i += ch.length;
  }
  return out + "…" + (/\x1b\[/.test(out) ? `${ESC}0m` : "");
}

/** 単語・全角を考慮した折り返し(ANSI 無しの文字列用) */
export function wrap(text: string, w: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    let line = "";
    let lw = 0;
    const tokens = para.match(/\s+|[^\s\x00-\x7f]|[\x21-\x7e]+/g) ?? [];
    for (const t of tokens) {
      const tw = vw(t);
      if (/^\s+$/.test(t)) {
        if (lw > 0 && lw + 1 <= w) {
          line += " ";
          lw += 1;
        }
        continue;
      }
      if (lw + tw > w && lw > 0) {
        out.push(line.replace(/\s+$/, ""));
        line = "";
        lw = 0;
      }
      if (tw > w) {
        // 長すぎる語は強制分割
        for (const ch of t) {
          const cw = cpWidth(ch.codePointAt(0)!);
          if (lw + cw > w) {
            out.push(line);
            line = "";
            lw = 0;
          }
          line += ch;
          lw += cw;
        }
        continue;
      }
      line += t;
      lw += tw;
    }
    out.push(line.replace(/\s+$/, ""));
  }
  return out;
}

export function box(S: Style, title: string, lines: string[], width: number, footer?: string): string[] {
  const inner = width - 4;
  const t = ` ${title} `;
  const top = S.muted("╭─") + S.bold(t) + S.muted("─".repeat(Math.max(0, width - 3 - vw(t))) + "╮");
  const body = lines.map((l) => S.muted("│") + " " + pad(truncate(l, inner), inner) + " " + S.muted("│"));
  let bottom = S.muted(`╰${"─".repeat(width - 2)}╯`);
  if (footer) {
    const f = ` ${footer} `;
    bottom = S.muted(`╰${"─".repeat(Math.max(0, width - 3 - vw(f)))}`) + S.muted(f) + S.muted("─╯");
  }
  return [top, ...body, bottom];
}

export function rule(S: Style, width: number, label?: string): string {
  if (!label) return S.muted("─".repeat(width));
  const l = ` ${label} `;
  return S.muted("──") + S.bold(l) + S.muted("─".repeat(Math.max(0, width - 2 - vw(l))));
}

// ---- 数値・時間 ----

export function compact(n: number | null | undefined): string {
  if (n == null) return "-";
  const abs = Math.abs(n);
  const f = (v: number, u: string) => `${v >= 100 || Number.isInteger(v) ? Math.round(v) : v.toFixed(1).replace(/\.0$/, "")}${u}`;
  if (abs < 1000) return String(n);
  if (abs < 999_500) return f(n / 1e3, "k");
  if (abs < 999_500_000) return f(n / 1e6, "M");
  return f(n / 1e9, "B");
}

export function bytes(kb: number | null | undefined): string {
  if (kb == null) return "-";
  if (kb < 1024) return `${kb} KB`;
  if (kb < 1024 * 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${(kb / 1024 / 1024).toFixed(1)} GB`;
}

export function ago(iso: string | null | undefined, now: number): string {
  if (!iso) return "-";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "-";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.round(d / 30.4);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.round(d / 365)}y ago`;
}

export const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "-");

// ---- グラフ ----

const BLOCKS = "▁▂▃▄▅▆▇█";

export function sparkline(values: number[], width: number, ascii = false): string {
  if (!values.length) return "";
  const v = resample(values, width);
  const max = Math.max(...v);
  const min = Math.min(...v);
  const chars = ascii ? " .:-=+*#" : BLOCKS;
  return v
    .map((x) => {
      if (max === min) return chars[x > 0 ? 3 : 0]!;
      const idx = Math.round(((x - min) / (max - min)) * (chars.length - 1));
      return chars[idx]!;
    })
    .join("");
}

export function resample(values: number[], n: number): number[] {
  if (values.length <= n) return values;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * values.length) / n);
    const b = Math.max(a + 1, Math.floor(((i + 1) * values.length) / n));
    const slice = values.slice(a, b);
    out.push(slice.reduce((x, y) => x + y, 0) / slice.length);
  }
  return out;
}

/** 言語色の分割バー。parts は percent の合計が約 100 */
export function segBar(S: Style, parts: { color: string; percent: number }[], width: number): string {
  const total = parts.reduce((a, p) => a + p.percent, 0) || 1;
  const cells: number[] = parts.map((p) => Math.floor((p.percent / total) * width));
  let used = cells.reduce((a, b) => a + b, 0);
  // 0 幅にならないよう最小 1、残りは大きい順に配る
  cells.forEach((c, i) => {
    if (c === 0 && parts[i]!.percent > 0.4 && used < width) {
      cells[i] = 1;
      used++;
    }
  });
  let rest = width - used;
  for (let i = 0; rest > 0 && cells.length; i = (i + 1) % cells.length, rest--) cells[i]!++;
  return parts.map((p, i) => S.fg(p.color, "█".repeat(Math.max(0, cells[i]!)))).join("");
}

export function hbar(S: Style, ratio: number, width: number, color = "#58a6ff"): string {
  const full = Math.max(0, Math.min(width, Math.round(ratio * width)));
  return S.fg(color, "█".repeat(full)) + S.muted("░".repeat(width - full));
}

// ---- 表 ----

export interface Col {
  title: string;
  align?: "l" | "r";
  /** 余った幅を受け取る列 */
  flex?: boolean;
  max?: number;
}

export function table(S: Style, cols: Col[], rows: string[][], width: number, indent = 0): string[] {
  const gap = 2;
  const widths = cols.map((c, i) => Math.max(vw(c.title), ...rows.map((r) => vw(r[i] ?? ""))));
  cols.forEach((c, i) => {
    if (c.max) widths[i] = Math.min(widths[i]!, c.max);
  });
  const avail = width - indent;
  const fixed = widths.reduce((a, b) => a + b, 0) + gap * (cols.length - 1);
  const flexIdx = cols.findIndex((c) => c.flex);
  if (fixed > avail) {
    const i = flexIdx >= 0 ? flexIdx : widths.indexOf(Math.max(...widths));
    widths[i] = Math.max(8, widths[i]! - (fixed - avail));
  }
  const ind = " ".repeat(indent);
  const line = (cells: string[], head = false) =>
    ind +
    cells
      .map((c, i) => {
        const t = truncate(c, widths[i]!);
        const p = pad(t, widths[i]!, cols[i]!.align ?? "l");
        return head ? S.muted(p) : p;
      })
      .join(" ".repeat(gap))
      .replace(/\s+$/, "");
  return [line(cols.map((c) => c.title), true), ...rows.map((r) => line(r))];
}

// ---- 言語色 ----

export const LANG_COLORS: Record<string, string> = {
  TypeScript: "#3178c6", JavaScript: "#f1e05a", Python: "#3572a5", Java: "#b07219", Go: "#00add8", Rust: "#dea584",
  C: "#555555", "C++": "#f34b7d", "C#": "#178600", Ruby: "#701516", PHP: "#4f5d95", Swift: "#f05138", Kotlin: "#a97bff",
  Dart: "#00b4ab", HTML: "#e34c26", CSS: "#563d7c", SCSS: "#c6538c", Shell: "#89e051", Lua: "#000080", Vue: "#41b883",
  Svelte: "#ff3e00", Nix: "#7e7eff", Zig: "#ec915c", Haskell: "#5e5086", Elixir: "#6e4a7e", Scala: "#c22d40",
  "Objective-C": "#438eff", PowerShell: "#012456", Dockerfile: "#384d54", Makefile: "#427819", Batchfile: "#c1f12e",
  HCL: "#844fba", TeX: "#3d6117", Vim: "#199f4b", R: "#198ce7", Perl: "#0298c3", Clojure: "#db5855", "Jupyter Notebook": "#da5b0b",
  Assembly: "#6e4c13", GLSL: "#5686a5", ShaderLab: "#222c37", Jsonnet: "#0064bd", Ruby_: "#701516", Astro: "#ff5a03",
  MDX: "#fcb32c", Markdown: "#083fa1", YAML: "#cb171e", JSON: "#292929", Roff: "#ecdebe", Mustache: "#724b3b",
  "Gherkin": "#5b2063", Handlebars: "#f7931e", Pug: "#a86454", Less: "#1d365d", Sass: "#a53b70", Starlark: "#76d275",
  Erlang: "#b83998", OCaml: "#ef7a08", "F#": "#b845fc", Julia: "#a270ba", Groovy: "#4298b8", Crystal: "#000100", Nim: "#ffc200",
};
export function langColor(name: string): string {
  if (LANG_COLORS[name]) return LANG_COLORS[name]!;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `#${[0x58a6ff, 0xbc8cff, 0xf0883e, 0x56d4dd, 0xff7b72, 0xd2a8ff, 0x7ee787][h % 7]!.toString(16)}`;
}
