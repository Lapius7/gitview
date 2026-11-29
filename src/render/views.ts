import type {
  Branch, Commit, Contributor, Item, LangShare, Release, Repo, RepoBrief, StarSeries, Tag, TreeEntry, User,
} from "../model.ts";
import {
  ago, box, bytes, compact, day, hbar, langColor, pad, rule, segBar, sparkline, table, truncate, vw, wrap, type Style,
} from "./ui.ts";

export interface Ctx {
  S: Style;
  width: number;
  now: number;
}

const GREEN = ["#2d333b", "#0e4429", "#006d32", "#26a641", "#39d353"];

function statLine(S: Style, items: [string, string, string?][]): string {
  return items.map(([icon, val, label]) => `${S.warn(icon)} ${S.bold(val)}${label ? " " + S.muted(label) : ""}`).join("   ");
}

/** ラベル付きの 2 列グリッド */
function kvGrid(S: Style, rows: [string, string][], inner: number): string[] {
  const live = rows.filter(([, v]) => v && v !== "-");
  const lw = Math.max(...live.map(([k]) => k.length), 0);
  const cellW = (inner - 3) / 2;
  const fmt = (k: string, v: string) => S.muted(pad(k, lw)) + "  " + v;
  const two = live.every(([k, v]) => lw + 2 + vw(v) <= cellW) && inner >= 70;
  if (!two) return live.map(([k, v]) => fmt(k, v));
  const out: string[] = [];
  for (let i = 0; i < live.length; i += 2) {
    const a = fmt(live[i]![0], live[i]![1]);
    const b = live[i + 1] ? fmt(live[i + 1]![0], live[i + 1]![1]) : "";
    out.push(b ? pad(a, Math.floor(cellW)) + "   " + b : a);
  }
  return out;
}

function langLegend(S: Style, langs: LangShare[], inner: number): string[] {
  const top = langs.slice(0, 8);
  const rest = langs.slice(8).reduce((a, l) => a + l.percent, 0);
  const items = top.map((l) => `${S.fg(langColor(l.name), "●")} ${l.name} ${S.muted(l.percent.toFixed(1) + "%")}`);
  if (rest > 0.05) items.push(`${S.muted("●")} Other ${S.muted(rest.toFixed(1) + "%")}`);
  const lines: string[] = [];
  let cur = "";
  for (const it of items) {
    if (cur && vw(cur) + 3 + vw(it) > inner) {
      lines.push(cur);
      cur = it;
    } else cur = cur ? cur + "   " + it : it;
  }
  if (cur) lines.push(cur);
  return lines;
}


export function repoView(r: Repo, { S, width, now }: Ctx): string[] {
  const inner = width - 4;
  const badges: string[] = [];
  if (r.private) badges.push(S.warn("private"));
  if (r.archived) badges.push(S.warn("archived"));
  if (r.fork) badges.push(S.muted(`fork of ${r.forkOf ?? "?"}`));
  const L: string[] = [];
  if (r.description) L.push(...wrap(r.description, inner).map((x) => x));
  else L.push(S.muted("(no description)"));
  if (badges.length) L.push(badges.join(" "));
  L.push("");
  L.push(
    statLine(S, [
      ["★", compact(r.stars), "stars"],
      ["⑂", compact(r.forks), "forks"],
      ...(r.watchers != null ? ([["◉", compact(r.watchers), "watching"]] as [string, string, string][]) : []),
    ]),
  );
  const work = [
    r.openIssues != null ? `${S.good("●")} ${S.bold(compact(r.openIssues))} ${S.muted("open issues")}` : "",
    r.openPRs != null ? `${S.accent("⇄")} ${S.bold(compact(r.openPRs))} ${S.muted(r.site === "gitlab" ? "open MRs" : "open PRs")}` : "",
  ].filter(Boolean);
  if (work.length) L.push(work.join("   "));

  if (r.languages.length) {
    L.push("");
    L.push(segBar(S, r.languages.map((l) => ({ color: langColor(l.name), percent: l.percent })), inner));
    L.push(...langLegend(S, r.languages, inner));
  } else if (r.language) {
    L.push("");
    L.push(`${S.fg(langColor(r.language), "●")} ${r.language}`);
  }
  L.push("");
  const rel = r.latestRelease;
  L.push(
    ...kvGrid(
      S,
      [
        ["License", r.license ?? "-"],
        ["Branch", r.defaultBranch ?? "-"],
        ["Created", r.createdAt ? `${day(r.createdAt)} ${S.muted(`(${ago(r.createdAt, now)})`)}` : "-"],
        ["Pushed", r.pushedAt ? ago(r.pushedAt, now) : "-"],
        ["Size", r.sizeKb != null ? bytes(r.sizeKb) : "-"],
        ["Commits", r.commits != null ? compact(r.commits) : "-"],
        ["People", r.contributors != null ? `${compact(r.contributors)} contributor${r.contributors === 1 ? "" : "s"}` : "-"],
        ["Release", rel ? `${S.accent(rel.tag)} ${S.muted(`(${ago(rel.date, now)})`)}` : "-"],
      ],
      inner,
    ),
  );
  if (r.topics.length) {
    L.push("");
    const tags = r.topics.map((t) => S.accent("#" + t));
    let cur = "";
    for (const t of tags) {
      if (cur && vw(cur) + 1 + vw(t) > inner) {
        L.push(cur);
        cur = t;
      } else cur = cur ? cur + " " + t : t;
    }
    if (cur) L.push(cur);
  }
  L.push("");
  if (r.homepage) L.push(S.muted("Home ") + " " + S.ul(r.homepage));
  L.push(S.muted("URL  ") + " " + S.ul(r.url));
  return box(S, r.fullName, L, width, r.host);
}

function contribHeat(S: Style, days: NonNullable<User["contributions"]>, inner: number): string[] {
  // 日曜始まりの週ごとに列を作る
  const weeks: (typeof days)[] = [];
  let cur: typeof days = [];
  for (const d of days) {
    const wd = new Date(d.date + "T00:00:00Z").getUTCDay();
    if (wd === 0 && cur.length) {
      weeks.push(cur);
      cur = [];
    }
    cur[wd] = d;
  }
  if (cur.length) weeks.push(cur);
  const shown = weeks.slice(-Math.max(8, inner));
  const rows: string[] = [];
  const ascii = "·░▒▓█";
  for (let wd = 0; wd < 7; wd++) {
    rows.push(
      shown
        .map((w) => {
          const d = w[wd];
          if (!d) return " ";
          return S.color ? S.fg(GREEN[d.level] ?? GREEN[0]!, "■") : ascii[d.level] ?? " ";
        })
        .join(""),
    );
  }
  return rows;
}

export function userView(u: User, { S, width, now }: Ctx): string[] {
  const inner = width - 4;
  const L: string[] = [];
  L.push(u.name ? `${S.bold(u.name)} ${S.muted("@" + u.login)}` : S.bold("@" + u.login));
  if (u.kind === "org") L.push(S.muted("organization / group"));
  if (u.bio) L.push(...wrap(u.bio, inner));
  L.push("");
  const stats: [string, string, string?][] = [];
  if (u.followers != null) stats.push(["♥", compact(u.followers), "followers"]);
  if (u.following != null) stats.push(["→", compact(u.following), "following"]);
  if (u.publicRepos != null) stats.push(["▣", compact(u.publicRepos), "repos"]);
  if (stats.length) L.push(statLine(S, stats));
  const info = kvGrid(
    S,
    [
      ["Company", u.company ?? "-"],
      ["Location", u.location ?? "-"],
      ["Web", u.blog ?? "-"],
      ["Email", u.email ?? "-"],
      ["Joined", u.createdAt ? `${day(u.createdAt)} ${S.muted(`(${ago(u.createdAt, now)})`)}` : "-"],
    ],
    inner,
  );
  if (info.length) L.push("", ...info);
  if (u.contributions?.length) {
    const total = u.contributions.reduce((a, d) => a + d.count, 0);
    L.push("", `${S.bold(total.toLocaleString("en-US"))} ${S.muted("contributions in the last year")}`, ...contribHeat(S, u.contributions, inner));
  }
  if (u.popular.length) {
    L.push("", rule(S, inner, "Popular repositories"));
    L.push(...repoRows(S, u.popular, inner, now, false));
  }
  L.push("", S.muted("URL  ") + " " + S.ul(u.url));
  return box(S, u.login, L, width, u.host);
}

function repoRows(S: Style, list: RepoBrief[], width: number, now: number, withUpdated: boolean): string[] {
  const rows = list.map((r) => [
    r.fullName + (r.archived ? S.warn(" archived") : "") + (r.fork ? S.muted(" fork") : ""),
    r.language ? `${S.fg(langColor(r.language), "●")} ${r.language}` : "",
    compact(r.stars),
    compact(r.forks),
    ...(withUpdated ? [ago(r.updatedAt, now)] : []),
  ]);
  return table(
    S,
    [
      { title: "REPOSITORY", flex: true },
      { title: "LANG", max: 14 },
      { title: "★", align: "r" as const },
      { title: "⑂", align: "r" as const },
      ...(withUpdated ? [{ title: "UPDATED", align: "r" as const }] : []),
    ],
    rows,
    width,
  );
}

export function reposView(title: string, list: RepoBrief[], { S, width, now }: Ctx): string[] {
  if (!list.length) return [S.muted(`${title}: (none)`)];
  return [rule(S, width, `${title} ${S.muted("(" + list.length + ")")}`), ...repoRows(S, list, width, now, true)];
}

export function starsView(name: string, s: StarSeries, { S, width, now }: Ctx): string[] {
  const out: string[] = [rule(S, width, `Stars of ${name}`), ""];
  out.push(`${S.warn("★")} ${S.bold(compact(s.total))} ${S.muted(`stars (${s.total.toLocaleString("en-US")})`)}`);
  const pts = s.points;
  if (pts.length >= 2) {
    const t0 = Date.parse(pts[0]!.date);
    const t1 = Math.max(Date.parse(pts[pts.length - 1]!.date), now);
    const w = Math.min(width - 4, 60);
    const cum: number[] = [];
    for (let i = 0; i < w; i++) {
      const t = t0 + ((t1 - t0) * i) / (w - 1);
      cum.push(interp(pts, t));
    }
    const rate = cum.map((v, i) => (i ? v - cum[i - 1]! : 0)).slice(1);
    out.push("", S.muted("growth  ") + S.good(sparkline(cum, w)));
    out.push(S.muted("rate    ") + S.accent(sparkline(rate, w)));
    const lw = 8;
    const left = day(pts[0]!.date);
    const right = day(new Date(t1).toISOString());
    out.push(" ".repeat(lw) + S.muted(left + " ".repeat(Math.max(1, w - left.length - right.length)) + right));
    if (s.sampled) out.push(S.muted(`(estimated from ${pts.length} samples)`));
    const last = pts[pts.length - 1]!;
    const span = (Date.parse(last.date) - Date.parse(pts[0]!.date)) / 86400000;
    if (span >= 30) out.push(S.muted(`avg ${(((last.count - pts[0]!.count + 1) / span) * 30.4).toFixed(1)} stars / month`));
  } else if (s.note) {
    out.push("", S.muted(s.note));
  }
  if (s.note && pts.length >= 2) out.push(S.warn(s.note));
  if (s.recent.length) {
    out.push("", rule(S, width, "Recent stargazers"));
    const rows = s.recent.map((r) => [S.accent(r.login), r.at ? ago(r.at, now) : ""]);
    out.push(...table(S, [{ title: "USER", flex: true }, { title: "WHEN", align: "r" }], rows, width));
  }
  return out;
}

function interp(pts: { date: string; count: number }[], t: number): number {
  const first = pts[0]!;
  if (t <= Date.parse(first.date)) return first.count;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    const ta = Date.parse(a.date), tb = Date.parse(b.date);
    if (t <= tb) return tb === ta ? b.count : a.count + ((b.count - a.count) * (t - ta)) / (tb - ta);
  }
  return pts[pts.length - 1]!.count;
}

function stateCol(S: Style, it: Item): string {
  if (it.merged) return S.fg("#a371f7", "merged");
  if (it.state === "open" || it.state === "opened") return S.good(it.draft ? "draft" : "open");
  return S.bad(it.state);
}

export function itemsView(kind: "Issues" | "Pull requests" | "Merge requests", list: Item[], { S, width, now }: Ctx): string[] {
  if (!list.length) return [S.muted(`${kind}: (none)`)];
  const rows = list.map((i) => [
    S.muted("#" + i.number),
    stateCol(S, i),
    i.title + (i.labels.length ? " " + S.accent(i.labels.slice(0, 3).map((l) => `[${l}]`).join("")) : ""),
    i.author ?? "",
    i.comments ? "✎" + i.comments : "",
    ago(i.updatedAt, now),
  ]);
  return [
    rule(S, width, `${kind} ${S.muted("(" + list.length + ")")}`),
    ...table(
      S,
      [{ title: "#", align: "r" }, { title: "STATE" }, { title: "TITLE", flex: true }, { title: "AUTHOR", max: 16 }, { title: "CMT", align: "r" }, { title: "UPDATED", align: "r" }],
      rows,
      width,
    ),
  ];
}

export function commitsView(list: Commit[], { S, width, now }: Ctx): string[] {
  if (!list.length) return [S.muted("Commits: (none)")];
  const rows = list.map((c) => [S.warn(c.sha.slice(0, 7)), c.message, c.author, ago(c.date, now)]);
  return [
    rule(S, width, `Commits ${S.muted("(" + list.length + ")")}`),
    ...table(S, [{ title: "SHA" }, { title: "MESSAGE", flex: true }, { title: "AUTHOR", max: 18 }, { title: "WHEN", align: "r" }], rows, width),
  ];
}

export function releasesView(list: Release[], { S, width, now }: Ctx): string[] {
  if (!list.length) return [S.muted("Releases: (none)")];
  const rows = list.map((r) => [
    S.accent(r.tag) + (r.prerelease ? S.warn(" pre") : ""),
    r.name && r.name !== r.tag ? r.name : "",
    day(r.date),
    ago(r.date, now),
  ]);
  return [
    rule(S, width, `Releases ${S.muted("(" + list.length + ")")}`),
    ...table(S, [{ title: "TAG" }, { title: "NAME", flex: true }, { title: "DATE" }, { title: "AGE", align: "r" }], rows, width),
  ];
}

export function languagesView(list: LangShare[], { S, width }: Ctx): string[] {
  if (!list.length) return [S.muted("Languages: (none)")];
  const inner = width;
  const out = [rule(S, width, "Languages"), "", segBar(S, list.map((l) => ({ color: langColor(l.name), percent: l.percent })), inner), ""];
  const nw = Math.max(...list.map((l) => vw(l.name)));
  const bw = Math.max(10, Math.min(30, inner - nw - 20));
  for (const l of list) {
    out.push(
      `${S.fg(langColor(l.name), "●")} ${pad(l.name, nw)}  ${hbar(S, l.percent / 100, bw, langColor(l.name))}  ${pad(l.percent.toFixed(1) + "%", 6, "r")}` +
        (l.bytes != null ? S.muted("  " + bytes(Math.round(l.bytes / 1024))) : ""),
    );
  }
  return out;
}

export function contributorsView(list: Contributor[], { S, width }: Ctx): string[] {
  if (!list.length) return [S.muted("Contributors: (none)")];
  const max = Math.max(...list.map((c) => c.contributions));
  const nw = Math.min(24, Math.max(...list.map((c) => vw(c.login))));
  const bw = Math.max(8, Math.min(30, width - nw - 14));
  return [
    rule(S, width, `Contributors ${S.muted("(" + list.length + ")")}`),
    ...list.map((c) => `${pad(truncate(c.login, nw), nw)}  ${hbar(S, c.contributions / max, bw, "#3fb950")}  ${pad(compact(c.contributions), 6, "r")}`),
  ];
}

export function branchesView(list: Branch[], { S, width }: Ctx): string[] {
  if (!list.length) return [S.muted("Branches: (none)")];
  const rows = list.map((b) => [
    (b.isDefault ? S.good("● ") : "  ") + b.name,
    b.protected ? S.warn("protected") : "",
    S.muted((b.sha ?? "").slice(0, 7)),
  ]);
  return [rule(S, width, `Branches ${S.muted("(" + list.length + ")")}`), ...table(S, [{ title: "  NAME", flex: true }, { title: "" }, { title: "SHA" }], rows, width)];
}

export function tagsView(list: Tag[], { S, width, now }: Ctx): string[] {
  if (!list.length) return [S.muted("Tags: (none)")];
  const rows = list.map((t) => [S.accent(t.name), S.muted((t.sha ?? "").slice(0, 7)), t.date ? ago(t.date, now) : ""]);
  return [rule(S, width, `Tags ${S.muted("(" + list.length + ")")}`), ...table(S, [{ title: "TAG", flex: true }, { title: "SHA" }, { title: "AGE", align: "r" }], rows, width)];
}

export function peopleView(title: string, list: string[], { S, width }: Ctx): string[] {
  if (!list.length) return [S.muted(`${title}: (none)`)];
  const cw = Math.max(...list.map(vw)) + 2;
  const cols = Math.max(1, Math.floor(width / cw));
  const out = [rule(S, width, `${title} ${S.muted("(" + list.length + ")")}`)];
  for (let i = 0; i < list.length; i += cols) out.push(list.slice(i, i + cols).map((x) => S.accent(pad(x, cw))).join("").replace(/\s+$/, ""));
  return out;
}

/** ディレクトリ構造のツリー */
export function treeView(entries: TreeEntry[], opts: { path?: string; depth: number }, { S, width }: Ctx): string[] {
  const prefix = opts.path ? opts.path.replace(/^\/|\/$/g, "") + "/" : "";
  type Node = { name: string; dir: boolean; size: number | null; kids: Map<string, Node> };
  const root: Node = { name: "", dir: true, size: null, kids: new Map() };
  for (const e of entries) {
    if (prefix && !e.path.startsWith(prefix)) continue;
    const parts = e.path.slice(prefix.length).split("/");
    if (!parts[0]) continue;
    let n = root;
    parts.forEach((p, i) => {
      const last = i === parts.length - 1;
      let k = n.kids.get(p);
      if (!k) {
        k = { name: p, dir: !last || e.type !== "blob", size: last ? e.size : null, kids: new Map() };
        n.kids.set(p, k);
      }
      n = k;
    });
  }
  const count = (n: Node): number => [...n.kids.values()].reduce((a, k) => a + (k.dir ? count(k) : 1), 0);
  const out: string[] = [S.bold(prefix || "/")];
  const walk = (n: Node, indent: string, depth: number) => {
    const kids = [...n.kids.values()].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
    kids.forEach((k, i) => {
      const last = i === kids.length - 1;
      const branch = S.muted(indent + (last ? "└─ " : "├─ "));
      if (k.dir) {
        const hidden = depth >= opts.depth && k.kids.size;
        out.push(branch + S.accent(k.name + "/") + (hidden ? S.muted(` (${count(k)} file${count(k) === 1 ? "" : "s"})`) : ""));
        if (!hidden) walk(k, indent + (last ? "   " : "│  "), depth + 1);
      } else out.push(branch + k.name + (k.size != null ? S.muted("  " + bytes(Math.max(1, Math.round(k.size / 1024)))) : ""));
    });
  };
  walk(root, "", 1);
  if (out.length === 1) out.push(S.muted("(empty)"));
  return out.map((l) => truncate(l, width));
}

/** README(Markdown)をざっくり端末向けに整形 */
export function markdownView(md: string, { S, width }: Ctx): string[] {
  const out: string[] = [];
  let fence = false;
  const inline = (t: string) =>
    t
      .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/<img[^>]*>/gi, "")
      .replace(/<\/?[a-zA-Z][^>]*>/g, "")
      .replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_, a, b) => (a ? `${a}` : b));
  const style = (l: string) =>
    l.replace(/\*\*([^*]+)\*\*/g, (_, a) => S.bold(a)).replace(/`([^`]+)`/g, (_, a) => S.accent(a));
  const lines = md.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  let blank = true;
  for (const raw of lines) {
    if (/^\s*```/.test(raw)) {
      fence = !fence;
      continue;
    }
    if (fence) {
      out.push(S.muted("  " + truncate(raw, width - 2)));
      blank = false;
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(raw);
    if (h) {
      if (!blank) out.push("");
      const t = inline(h[2]!).replace(/[*`]/g, "").trim();
      out.push(h[1]!.length <= 2 ? S.bold(S.accent(t)) : S.bold(t));
      if (h[1]!.length === 1) out.push(S.muted("─".repeat(Math.min(width, Math.max(4, vw(t))))));
      blank = false;
      continue;
    }
    const text = inline(raw);
    if (!text.trim()) {
      if (!blank) out.push("");
      blank = true;
      continue;
    }
    blank = false;
    const b = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(text);
    if (b) {
      const ind = " ".repeat(Math.min(6, b[1]!.length));
      const mark = /\d/.test(b[2]!) ? b[2]! : "•";
      const w = wrap(b[3]!, width - ind.length - 2);
      w.forEach((l, i) => out.push(`${ind}${i ? " ".repeat(vw(mark) + 1) : S.accent(mark) + " "}${style(l)}`));
    } else if (/^\s*>/.test(text)) {
      for (const l of wrap(text.replace(/^\s*>\s?/, ""), width - 2)) out.push(S.muted("▎ ") + style(l));
    } else if (/^\s*\|/.test(text)) {
      out.push(truncate(text, width));
    } else out.push(...wrap(text, width).map(style));
  }
  while (out.length && !out[out.length - 1]!.trim()) out.pop();
  return out;
}
