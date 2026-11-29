import { describe, expect, test } from "bun:test";
import { ago, compact, hbar, makeStyle, segBar, sparkline, stripAnsi, table, truncate, vw, wrap, detectColor, bytes } from "../src/render/ui.ts";
import * as V from "../src/render/views.ts";
import type { Repo, User } from "../src/model.ts";
import { NOW } from "./fixtures.ts";

const plain = { S: makeStyle(false), width: 80, now: NOW };

const repo: Repo = {
  site: "github", host: "github.com", fullName: "acme/widget", owner: "acme", name: "widget",
  description: "A small widget toolkit for building terminal dashboards quickly.", url: "https://github.com/acme/widget",
  homepage: "https://widget.example.com", stars: 1234, forks: 56, watchers: 12, openIssues: 8, openPRs: 7, commits: 321,
  contributors: 5, language: "TypeScript", license: "MIT", topics: ["cli", "terminal"], createdAt: "2024-03-01T00:00:00Z",
  updatedAt: "2026-11-28T00:00:00Z", pushedAt: "2026-11-27T10:00:00Z", sizeKb: 2048, defaultBranch: "main", archived: false,
  fork: false, forkOf: null, private: false,
  languages: [{ name: "TypeScript", percent: 80 }, { name: "CSS", percent: 15 }, { name: "Shell", percent: 5 }],
  latestRelease: { tag: "v1.0.0", name: null, date: "2026-11-01T00:00:00Z", prerelease: false, author: null, body: null, assets: 0 },
};

const user: User = {
  site: "github", host: "github.com", login: "acme-dev", kind: "user", name: "Acme Dev", bio: "日本語のプロフィール文もここに入ります。Building tools.",
  url: "https://github.com/acme-dev", avatar: null, company: "Acme", location: "Tokyo", blog: "https://acme.example.com", email: null,
  followers: 2500, following: 7, publicRepos: 42, createdAt: "2020-05-01T00:00:00Z",
  popular: [
    { fullName: "acme-dev/alpha", description: "alpha", stars: 900, forks: 30, language: "Go", updatedAt: "2026-11-20T00:00:00Z", fork: false, archived: false },
    { fullName: "acme-dev/beta", description: null, stars: 12, forks: 1, language: "Rust", updatedAt: "2026-10-01T00:00:00Z", fork: false, archived: true },
  ],
  contributions: Array.from({ length: 28 }, (_, i) => ({ date: new Date(Date.UTC(2026, 10, 1) + i * 86400000).toISOString().slice(0, 10), count: i % 5, level: i % 5 })),
};

describe("ui 部品", () => {
  test("compact", () => {
    expect([0, 999, 1000, 1234, 15600, 999999, 1500000, 2e9].map(compact)).toEqual(["0", "999", "1k", "1.2k", "15.6k", "1M", "1.5M", "2B"]);
    expect(compact(null)).toBe("-");
  });
  test("ago", () => {
    expect(ago("2026-11-29T11:59:50Z", NOW)).toBe("just now");
    expect(ago("2026-11-29T09:00:00Z", NOW)).toBe("3h ago");
    expect(ago("2026-11-19T12:00:00Z", NOW)).toBe("10d ago");
    expect(ago("2024-11-29T12:00:00Z", NOW)).toBe("2y ago");
  });
  test("全角を 2 幅で数える / ANSI は無視", () => {
    expect(vw("あいう")).toBe(6);
    expect(vw(makeStyle(true).bold("abc"))).toBe(3);
    expect(truncate("あいうえお", 7)).toBe("あいう…");
    expect(vw(truncate(makeStyle(true).accent("hello world"), 6))).toBe(6);
  });
  test("wrap は幅を超えない", () => {
    for (const l of wrap("日本語の長い文章が折り返されることを確かめる。 And English words mixed in together.", 20)) expect(vw(l)).toBeLessThanOrEqual(20);
  });
  test("色の有無", () => {
    expect(detectColor({ isTTY: true, env: {} })).toBe(true);
    expect(detectColor({ isTTY: false, env: {} })).toBe(false);
    expect(detectColor({ isTTY: true, env: { NO_COLOR: "1" } })).toBe(false);
    expect(detectColor({ isTTY: true, noColor: true, env: {} })).toBe(false);
    expect(detectColor({ isTTY: false, env: { FORCE_COLOR: "1" } })).toBe(true);
    expect(makeStyle(false).fg("#ff0000", "x")).toBe("x");
    expect(makeStyle(true).fg("#ff0000", "x")).toContain("\x1b[38;2;255;0;0m");
    expect(makeStyle(true, false).fg("#ff0000", "x")).toContain("\x1b[38;5;196m");
  });
  test("バー・スパークライン", () => {
    expect(sparkline([1, 2, 3, 4, 5, 6, 7, 8], 8)).toBe("▁▂▃▄▅▆▇█");
    expect(vw(segBar(makeStyle(false), [{ color: "#fff", percent: 97 }, { color: "#000", percent: 3 }], 40))).toBe(40);
    expect(hbar(makeStyle(false), 0.5, 10)).toBe("█████░░░░░");
    expect(bytes(2048)).toBe("2.0 MB");
  });
  test("table は幅に収まる", () => {
    const rows = [["a".repeat(100), "1"], ["b", "22"]];
    for (const l of table(makeStyle(false), [{ title: "NAME", flex: true }, { title: "N", align: "r" }], rows, 40)) expect(vw(l)).toBeLessThanOrEqual(40);
  });
});

describe("ビュー(スナップショット)", () => {
  test("repo", () => expect(V.repoView(repo, plain).join("\n")).toMatchSnapshot());
  test("repo 幅 50", () => expect(V.repoView(repo, { ...plain, width: 50 }).join("\n")).toMatchSnapshot());
  test("user", () => expect(V.userView(user, plain).join("\n")).toMatchSnapshot());
  test("user(org・貢献なし)", () => expect(V.userView({ ...user, kind: "org", contributions: null, followers: null }, plain).join("\n")).toMatchSnapshot());
  test("stars", () =>
    expect(
      V.starsView("acme/widget", {
        total: 300, sampled: true,
        points: [1, 100, 200, 300].map((c, i) => ({ date: new Date(Date.UTC(2025, i * 3, 1)).toISOString(), count: c })),
        recent: [{ login: "alice", at: "2026-11-28T00:00:00Z" }, { login: "bob", at: "2026-11-20T00:00:00Z" }],
      }, plain).join("\n"),
    ).toMatchSnapshot());
  test("languages / contributors / releases", () => {
    const out = [
      ...V.languagesView(repo.languages, plain),
      ...V.contributorsView([{ login: "alice", contributions: 120 }, { login: "bob", contributions: 3 }], plain),
      ...V.releasesView([{ tag: "v1.0.0", name: "First", date: "2026-11-01T00:00:00Z", prerelease: false, author: null, body: null, assets: 0 }], plain),
    ];
    expect(out.join("\n")).toMatchSnapshot();
  });
  test("issues / commits / tree", () => {
    const out = [
      ...V.itemsView("Issues", [{ number: 12, title: "Crash on start", state: "open", author: "alice", comments: 3, labels: ["bug"], createdAt: null, updatedAt: "2026-11-28T00:00:00Z" }], plain),
      ...V.commitsView([{ sha: "abcdef1234", message: "Fix thing", author: "bob", date: "2026-11-29T10:00:00Z" }], plain),
      ...V.treeView([
        { path: "src", type: "tree", size: null }, { path: "src/a.ts", type: "blob", size: 2048 }, { path: "src/deep", type: "tree", size: null },
        { path: "src/deep/b.ts", type: "blob", size: 10 }, { path: "README.md", type: "blob", size: 100 },
      ], { depth: 1 }, plain),
    ];
    expect(out.join("\n")).toMatchSnapshot();
  });
  test("色付きでも表示幅は変わらない", () => {
    const c = V.repoView(repo, { ...plain, S: makeStyle(true) });
    const p = V.repoView(repo, plain);
    expect(c.map((l) => stripAnsi(l))).toEqual(p);
    expect(c.join("")).toContain("\x1b[");
  });
  test("全行が幅以内", () => {
    for (const l of [...V.repoView(repo, plain), ...V.userView(user, plain)]) expect(vw(l)).toBeLessThanOrEqual(80);
  });
  test("markdown", () => {
    const out = V.markdownView("# Title\n\n![img](a.png) **bold** and `code`\n\n- item one\n\n```\nraw\n```", plain).join("\n");
    expect(out).toMatchSnapshot();
  });
});
