import { GvError, type Site } from "./model.ts";
import type { FetchFn } from "./http.ts";

export const REPO_SUBS = ["stars", "forks", "issues", "prs", "commits", "releases", "languages", "contributors", "readme", "tree", "branches", "tags"] as const;
export const USER_SUBS = ["repos", "stars", "followers", "following"] as const;
export type RepoSub = (typeof REPO_SUBS)[number];
export type UserSub = (typeof USER_SUBS)[number];

const ALIAS: Record<string, string> = {
  star: "stars", stargazers: "stars", fork: "forks", issue: "issues", pr: "prs", pulls: "prs", pull: "prs", mr: "prs", mrs: "prs",
  merge_requests: "prs", commit: "commits", release: "releases", lang: "languages", langs: "languages", language: "languages",
  contrib: "contributors", contributor: "contributors", contribs: "contributors", branch: "branches", tag: "tags", repo: "repos",
  repositories: "repos", follower: "followers", files: "tree", ls: "tree",
};
const ALL_SUBS = new Set<string>([...REPO_SUBS, ...USER_SUBS, ...Object.keys(ALIAS)]);

export interface Flags {
  json: boolean;
  noColor: boolean;
  color: boolean;
  site?: string;
  limit?: number;
  state?: string;
  ref?: string;
  path?: string;
  sort?: string;
  width?: number;
  depth?: number;
  token?: string;
  help: boolean;
  version: boolean;
}

export interface Parsed {
  flags: Flags;
  target?: string;
  sub?: string;
  rest: string[];
}

export function parseArgv(argv: string[]): Parsed {
  const flags: Flags = { json: false, noColor: false, color: false, help: false, version: false };
  const pos: string[] = [];
  const needVal = new Set(["--site", "-s", "--limit", "-n", "--state", "--ref", "-r", "--path", "-p", "--sort", "--width", "--depth", "-d", "--token"]);
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i]!;
    let val: string | undefined;
    if (a.startsWith("--") && a.includes("=")) {
      val = a.slice(a.indexOf("=") + 1);
      a = a.slice(0, a.indexOf("="));
    }
    if (needVal.has(a)) {
      val ??= argv[++i];
      if (val == null) throw new GvError(`${a} には値が必要です`);
    }
    switch (a) {
      case "--json": case "-j": flags.json = true; break;
      case "--no-color": flags.noColor = true; break;
      case "--color": flags.color = true; break;
      case "--site": case "-s": flags.site = val; break;
      case "--limit": case "-n": {
        const n = Number(val);
        if (!Number.isInteger(n) || n < 1) throw new GvError(`--limit は 1 以上の整数で指定してください: ${val}`);
        flags.limit = n;
        break;
      }
      case "--state": flags.state = val; break;
      case "--ref": case "-r": flags.ref = val; break;
      case "--path": case "-p": flags.path = val; break;
      case "--sort": flags.sort = val; break;
      case "--width": {
        const n = Number(val);
        if (!Number.isInteger(n) || n < 20) throw new GvError(`--width が不正です: ${val}`);
        flags.width = n;
        break;
      }
      case "--depth": case "-d": {
        const n = Number(val);
        if (!Number.isInteger(n) || n < 1) throw new GvError(`--depth が不正です: ${val}`);
        flags.depth = n;
        break;
      }
      case "--token": flags.token = val; break;
      case "--help": case "-h": flags.help = true; break;
      case "--version": case "-v": case "-V": flags.version = true; break;
      default:
        if (a.startsWith("-") && a.length > 1) throw new GvError(`不明なオプション: ${a}`, "gv --help で一覧を表示します");
        pos.push(argv[i]!);
    }
  }
  const [target, second, ...rest] = pos;
  let sub: string | undefined;
  let extra = rest;
  if (second != null) {
    const key = second.toLowerCase();
    if (ALL_SUBS.has(key)) sub = ALIAS[key] ?? key;
    else throw new GvError(`不明なサブコマンド: ${second}`, `repo: ${REPO_SUBS.join(" ")}\nuser: ${USER_SUBS.join(" ")}`);
  }
  return { flags, target, sub, rest: extra };
}

export interface Target {
  site: Site;
  host: string;
  owner: string;
  name?: string;
  /** URL の末尾から推測したサブコマンド */
  hint?: string;
}

const DEFAULT_HOST: Record<string, { site: Site; host: string }> = {
  github: { site: "github", host: "github.com" },
  gitlab: { site: "gitlab", host: "gitlab.com" },
  gitea: { site: "gitea", host: "codeberg.org" },
  forgejo: { site: "gitea", host: "codeberg.org" },
  codeberg: { site: "gitea", host: "codeberg.org" },
};

const KNOWN_HOSTS: Record<string, Site> = {
  "github.com": "github", "www.github.com": "github", "gitlab.com": "gitlab", "www.gitlab.com": "gitlab",
  "codeberg.org": "gitea", "gitea.com": "gitea", "git.sr.ht": "gitea",
};

const URL_HINTS: Record<string, string> = { issues: "issues", pulls: "prs", pull: "prs", merge_requests: "prs", releases: "releases", tags: "tags", branches: "branches", commits: "commits", stargazers: "stars", forks: "forks", contributors: "contributors", tree: "tree" };

/** ホスト名から種類を推定。決められなければ null(その場合は API を試して判定する) */
export function guessSite(host: string): Site | null {
  if (KNOWN_HOSTS[host]) return KNOWN_HOSTS[host]!;
  if (/^bitbucket\./.test(host)) throw new GvError("Bitbucket にはまだ対応していません", "対応サイト: GitHub / GitLab / Gitea・Forgejo(Codeberg)");
  if (/gitlab/i.test(host)) return "gitlab";
  if (/gitea|forgejo|codeberg/i.test(host)) return "gitea";
  if (/github/i.test(host)) return "github";
  return null;
}

/** 未知のホストは API の応答で判定する */
export async function probeSite(host: string, f: FetchFn): Promise<Site> {
  const tries: [string, Site][] = [
    [`https://${host}/api/v4/version`, "gitlab"],
    [`https://${host}/api/v1/version`, "gitea"],
    [`https://${host}/api/v3/meta`, "github"],
  ];
  for (const [url, site] of tries) {
    try {
      const r = await f(url, { signal: AbortSignal.timeout(6000), headers: { "user-agent": "gitview-cli" } });
      if (site === "gitlab" && (r.status === 200 || r.status === 401)) return site;
      if (site !== "gitlab" && r.ok) return site;
    } catch {}
  }
  throw new GvError(`${host} の種類(GitHub / GitLab / Gitea)を判定できません`, "--site github|gitlab|gitea で指定してください");
}

export function parseTarget(raw: string, siteFlag?: string): Omit<Target, "site"> & { site: Site | null } {
  let s = raw.trim();
  let host: string | null = null;
  const urlm = /^[a-z][a-z0-9+.-]*:\/\/([^/]+)\/?(.*)$/i.exec(s);
  if (urlm) {
    host = urlm[1]!.toLowerCase();
    s = urlm[2]!;
  } else if (s.includes("/")) {
    const first = s.split("/")[0]!;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(first)) {
      host = first.toLowerCase();
      s = s.slice(first.length + 1);
    }
  }
  s = s.replace(/[?#].*$/, "");
  let segs = s.split("/").filter(Boolean);
  if (!segs.length) throw new GvError(`ユーザー名またはリポジトリが読み取れません: ${raw}`);
  let forced: { site: Site; host: string } | undefined;
  let flagHost: string | undefined;
  if (siteFlag) {
    const k = siteFlag.toLowerCase();
    if (DEFAULT_HOST[k]) forced = DEFAULT_HOST[k];
    else if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(k)) flagHost = k;
    else throw new GvError(`--site が不正です: ${siteFlag}`, "github | gitlab | gitea | codeberg | ホスト名");
  }
  const finalHost = host ?? flagHost ?? forced?.host ?? "github.com";
  const site: Site | null = forced?.site ?? guessSite(finalHost);
  let hint: string | undefined;
  const dash = segs.indexOf("-");
  if (dash >= 0) {
    hint = URL_HINTS[segs[dash + 1] ?? ""];
    segs = segs.slice(0, dash);
  }
  let owner: string;
  let name: string | undefined;
  if (site === "gitlab") {
    // グループが入れ子になるので、末尾の語を repo、残りを owner とする
    const cut = segs.findIndex((x, i) => i > 0 && URL_HINTS[x] && !hint && ["issues", "pulls", "releases", "tags", "branches", "commits"].includes(x));
    if (cut > 0) {
      hint = URL_HINTS[segs[cut]!];
      segs = segs.slice(0, cut);
    }
    if (segs.length === 1) owner = segs[0]!;
    else {
      name = segs[segs.length - 1]!;
      owner = segs.slice(0, -1).join("/");
    }
  } else {
    owner = segs[0]!;
    name = segs[1];
    if (segs[2] && !hint) hint = URL_HINTS[segs[2]];
  }
  if (name) name = name.replace(/\.git$/, "");
  return { site, host: finalHost, owner, name, hint };
}

export async function resolveTarget(raw: string, siteFlag: string | undefined, f: FetchFn): Promise<Target> {
  const p = parseTarget(raw, siteFlag);
  const site = p.site ?? (await probeSite(p.host, f));
  // 入れ子グループ判定のため、未知ホストが GitLab と判明したときは再解析
  if (!p.site && site === "gitlab") {
    const again = parseTarget(raw, "gitlab");
    return { ...again, site: "gitlab", host: p.host };
  }
  return { site, host: p.host, owner: p.owner, name: p.name, hint: p.hint };
}
