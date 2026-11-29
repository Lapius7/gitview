#!/usr/bin/env bun
import { parseArgv, resolveTarget, REPO_SUBS, USER_SUBS, type Target } from "./args.ts";
import { helpText } from "./help.ts";
import { GvError, type ListOpts, type Provider } from "./model.ts";
import { createProvider } from "./providers/index.ts";
import type { FetchFn } from "./http.ts";
import { detectColor, makeStyle, type Style } from "./render/ui.ts";
import * as V from "./render/views.ts";

export const VERSION = "0.1.0";

export interface Io {
  out(s: string): void;
  err(s: string): void;
  env: Record<string, string | undefined>;
  isTTY: boolean;
  columns?: number;
  fetch?: FetchFn;
  now?: number;
  /** テスト用: プロバイダを差し替える */
  provider?: (t: Target) => Provider;
}

function truecolorOk(env: Record<string, string | undefined>): boolean {
  if (env.FORCE_COLOR) return true;
  if (/truecolor|24bit/i.test(env.COLORTERM ?? "")) return true;
  if (env.TERM_PROGRAM || env.WT_SESSION || env.KITTY_WINDOW_ID) return true;
  return !/256color/.test(env.TERM ?? "") && !env.TERM;
}

export async function main(argv: string[], io: Io): Promise<number> {
  let S: Style = makeStyle(false);
  try {
    const { flags, target, sub, rest } = parseArgv(argv);
    const color = flags.color || detectColor({ noColor: flags.noColor, isTTY: io.isTTY, env: io.env });
    S = makeStyle(color, truecolorOk(io.env));
    if (flags.version) {
      io.out(`gv ${VERSION}`);
      return 0;
    }
    if (flags.help || !target) {
      io.out(helpText(S));
      return flags.help || !argv.length ? 0 : 1;
    }
    if (rest.length) throw new GvError(`余計な引数: ${rest.join(" ")}`);

    const width = Math.max(40, Math.min(flags.width ?? io.columns ?? 80, 110));
    const ctx: V.Ctx = { S, width, now: io.now ?? Date.now() };
    const f: FetchFn = io.fetch ?? ((u, i) => fetch(u, i));
    const t = await resolveTarget(target, flags.site, f);
    const p = io.provider ? io.provider(t) : createProvider(t.site, t.host, io.env, { token: flags.token, fetch: io.fetch });
    const subcmd = sub ?? t.hint;
    const opts: ListOpts = { limit: flags.limit ?? 15, state: flags.state, ref: flags.ref, path: flags.path, sort: flags.sort, depth: flags.depth ?? 2 };
    const emit = (data: unknown, lines: () => string[]) => io.out(flags.json ? JSON.stringify(data, null, 2) : lines().join("\n"));

    if (!t.name) {
      // ---- ユーザー ----
      if (subcmd && !(USER_SUBS as readonly string[]).includes(subcmd))
        throw new GvError(`ユーザーには「${subcmd}」を使えません`, `使えるもの: ${USER_SUBS.join(" ")}\nリポジトリは owner/repo の形で指定します`);
      switch (subcmd) {
        case undefined: { const u = await p.user(t.owner); emit(u, () => V.userView(u, ctx)); break; }
        case "repos": { const l = await p.userRepos(t.owner, opts); emit(l, () => V.reposView(`Repositories of ${t.owner}`, l, ctx)); break; }
        case "stars": { const l = await p.userStars(t.owner, opts); emit(l, () => V.reposView(`Starred by ${t.owner}`, l, ctx)); break; }
        case "followers": { const l = await p.userFollowers(t.owner, opts); emit(l, () => V.peopleView(`Followers of ${t.owner}`, l, ctx)); break; }
        case "following": { const l = await p.userFollowing(t.owner, opts); emit(l, () => V.peopleView(`${t.owner} follows`, l, ctx)); break; }
      }
      return 0;
    }

    // ---- リポジトリ ----
    const { owner, name } = t;
    if (subcmd && !(REPO_SUBS as readonly string[]).includes(subcmd))
      throw new GvError(`リポジトリには「${subcmd}」を使えません`, `使えるもの: ${REPO_SUBS.join(" ")}`);
    const full = `${owner}/${name}`;
    switch (subcmd) {
      case undefined: { const r = await p.repo(owner, name); emit(r, () => V.repoView(r, ctx)); break; }
      case "stars": { const s = await p.stars(owner, name, { ...opts, limit: flags.limit ?? 10 }); emit(s, () => V.starsView(full, s, ctx)); break; }
      case "forks": { const l = await p.forks(owner, name, opts); emit(l, () => V.reposView(`Forks of ${full}`, l, ctx)); break; }
      case "issues": { const l = await p.issues(owner, name, opts); emit(l, () => V.itemsView("Issues", l, ctx)); break; }
      case "prs": { const l = await p.prs(owner, name, opts); emit(l, () => V.itemsView(t.site === "gitlab" ? "Merge requests" : "Pull requests", l, ctx)); break; }
      case "commits": { const l = await p.commits(owner, name, opts); emit(l, () => V.commitsView(l, ctx)); break; }
      case "releases": { const l = await p.releases(owner, name, opts); emit(l, () => V.releasesView(l, ctx)); break; }
      case "languages": { const l = await p.languages(owner, name); emit(l, () => V.languagesView(l, ctx)); break; }
      case "contributors": { const l = await p.contributors(owner, name, opts); emit(l, () => V.contributorsView(l, ctx)); break; }
      case "branches": { const l = await p.branches(owner, name, opts); emit(l, () => V.branchesView(l, ctx)); break; }
      case "tags": { const l = await p.tags(owner, name, opts); emit(l, () => V.tagsView(l, ctx)); break; }
      case "tree": {
        const l = await p.tree(owner, name, opts);
        emit(l, () => V.treeView(l, { path: flags.path, depth: flags.depth ?? 2 }, ctx));
        break;
      }
      case "readme": {
        const md = await p.readme(owner, name, opts);
        if (flags.json) io.out(JSON.stringify({ readme: md }, null, 2));
        else io.out(V.markdownView(md, ctx).join("\n"));
        break;
      }
    }
    return 0;
  } catch (e) {
    if (e instanceof GvError) {
      io.err(`${S.bad("error")} ${e.message}` + (e.hint ? `\n${S.muted(e.hint)}` : ""));
      return e.code;
    }
    io.err(`${S.bad("error")} 予期しないエラー: ${(e as Error)?.stack ?? e}`);
    return 2;
  }
}

if (import.meta.main) {
  const code = await main(process.argv.slice(2), {
    out: (s) => process.stdout.write(s + "\n"),
    err: (s) => process.stderr.write(s + "\n"),
    env: process.env,
    isTTY: !!process.stdout.isTTY,
    columns: process.stdout.columns,
  });
  process.exitCode = code;
}
