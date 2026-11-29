import { Http, type FetchFn } from "../http.ts";
import {
  GvError,
  type Branch, type Commit, type Contributor, type ContribDay, type Item, type LangShare, type ListOpts,
  type Provider, type Release, type Repo, type RepoBrief, type StarSeries, type Tag, type TreeEntry, type User,
} from "../model.ts";
import { sampleStars } from "./common.ts";

const API = "https://api.github.com";

export function normRepo(r: any, host = "github.com"): Repo {
  return {
    site: "github",
    host,
    fullName: r.full_name,
    owner: r.owner?.login ?? r.full_name.split("/")[0],
    name: r.name,
    description: r.description ?? null,
    url: r.html_url,
    homepage: r.homepage || null,
    stars: r.stargazers_count ?? 0,
    forks: r.forks_count ?? 0,
    watchers: r.subscribers_count ?? r.watchers_count ?? null,
    openIssues: r.open_issues_count ?? null,
    openPRs: null,
    commits: null,
    contributors: null,
    language: r.language ?? null,
    license: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? r.license.spdx_id : r.license?.name ?? null,
    topics: r.topics ?? [],
    createdAt: r.created_at ?? null,
    updatedAt: r.updated_at ?? null,
    pushedAt: r.pushed_at ?? null,
    sizeKb: r.size ?? null,
    defaultBranch: r.default_branch ?? null,
    archived: !!r.archived,
    fork: !!r.fork,
    forkOf: r.parent?.full_name ?? null,
    private: !!r.private,
    languages: [],
    latestRelease: null,
  };
}

export function normBrief(r: any): RepoBrief {
  return {
    fullName: r.full_name,
    description: r.description ?? null,
    stars: r.stargazers_count ?? 0,
    forks: r.forks_count ?? 0,
    language: r.language ?? null,
    updatedAt: r.pushed_at ?? r.updated_at ?? null,
    fork: !!r.fork,
    archived: !!r.archived,
  };
}

export function normRelease(r: any): Release {
  return {
    tag: r.tag_name,
    name: r.name || null,
    date: r.published_at ?? r.created_at ?? null,
    prerelease: !!r.prerelease,
    author: r.author?.login ?? null,
    body: r.body ?? null,
    assets: Array.isArray(r.assets) ? r.assets.length : null,
  };
}

export function normItem(i: any): Item {
  return {
    number: i.number,
    title: i.title,
    state: i.merged_at ? "merged" : i.state,
    author: i.user?.login ?? null,
    comments: i.comments ?? null,
    labels: (i.labels ?? []).map((l: any) => (typeof l === "string" ? l : l.name)),
    createdAt: i.created_at ?? null,
    updatedAt: i.updated_at ?? null,
    draft: !!i.draft,
    merged: !!i.merged_at,
  };
}

export function normLanguages(map: Record<string, number>): LangShare[] {
  const total = Object.values(map).reduce((a, b) => a + b, 0);
  if (!total) return [];
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({ name, bytes, percent: (bytes / total) * 100 }));
}

/** github.com/users/x/contributions の HTML から日別の貢献数を取り出す。失敗したら null */
export function parseContributions(html: string): ContribDay[] | null {
  try {
    const tips = new Map<string, number>();
    for (const m of html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>\s*([^<]*?)\s*</g)) {
      const t = m[2]!;
      const n = /^No contributions/i.test(t) ? 0 : Number(t.match(/^([\d,]+)\s+contribution/i)?.[1]?.replace(/,/g, ""));
      if (Number.isFinite(n)) tips.set(m[1]!, n);
    }
    const days: ContribDay[] = [];
    for (const m of html.matchAll(/<td\b[^>]*>/g)) {
      const tag = m[0];
      const date = tag.match(/data-date="([^"]+)"/)?.[1];
      const level = tag.match(/data-level="(\d)"/)?.[1];
      const id = tag.match(/\bid="([^"]+)"/)?.[1];
      if (!date || level == null) continue;
      days.push({ date, level: Number(level), count: id && tips.has(id) ? tips.get(id)! : Number(level) });
    }
    days.sort((a, b) => a.date.localeCompare(b.date));
    return days.length ? days : null;
  } catch {
    return null;
  }
}

export function resolveGithubToken(env: Record<string, string | undefined>): string | undefined {
  const t = env.GITHUB_TOKEN ?? env.GH_TOKEN;
  if (t) return t;
  try {
    const p = Bun.spawnSync(["gh", "auth", "token"], { stdout: "pipe", stderr: "ignore", timeout: 3000 });
    const out = p.stdout.toString().trim();
    if (p.exitCode === 0 && out) return out;
  } catch {}
  return undefined;
}

export class GitHub implements Provider {
  readonly site = "github" as const;
  readonly host: string;
  private http: Http;
  private base: string;
  private token?: string;

  constructor(o: { host?: string; token?: string; fetch?: FetchFn } = {}) {
    this.host = o.host ?? "github.com";
    this.token = o.token;
    this.base = this.host === "github.com" ? API : `https://${this.host}/api/v3`;
    this.http = new Http({
      fetch: o.fetch,
      label: "GitHub",
      tokenEnv: "GITHUB_TOKEN",
      hasToken: !!o.token,
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(o.token ? { authorization: `Bearer ${o.token}` } : {}),
      },
    });
  }

  private get<T>(path: string, h?: Record<string, string>) {
    return this.http.get<T>(this.base + path, h);
  }
  private enc(o: string, n: string) {
    return `/repos/${encodeURIComponent(o)}/${encodeURIComponent(n)}`;
  }
  private count(path: string): Promise<number | null> {
    const sep = path.includes("?") ? "&" : "?";
    return this.get<any[]>(`${path}${sep}per_page=1`).then(
      (r) => Http.lastPage(r.headers) ?? (Array.isArray(r.data) ? r.data.length : null),
      () => null,
    );
  }

  async repo(owner: string, name: string): Promise<Repo> {
    const e = this.enc(owner, name);
    const { data } = await this.get<any>(e);
    const repo = normRepo(data, this.host);
    const [langs, prs, commits, contribs, rel] = await Promise.all([
      this.languages(owner, name).catch(() => []),
      this.count(`${e}/pulls?state=open`),
      this.count(`${e}/commits`),
      this.count(`${e}/contributors`),
      this.get<any>(`${e}/releases/latest`).then((r) => normRelease(r.data), () => null),
    ]);
    repo.languages = langs;
    repo.openPRs = prs;
    repo.commits = commits;
    repo.contributors = contribs;
    repo.latestRelease = rel;
    if (prs != null && repo.openIssues != null) repo.openIssues = Math.max(0, repo.openIssues - prs);
    return repo;
  }

  async user(login: string): Promise<User> {
    const { data: u } = await this.get<any>(`/users/${encodeURIComponent(login)}`);
    const [repos, contrib] = await Promise.all([
      this.get<any[]>(`/users/${encodeURIComponent(login)}/repos?per_page=100&type=owner&sort=pushed`).then((r) => r.data, () => []),
      u.type === "User" && this.host === "github.com" ? this.contributions(login) : Promise.resolve(null),
    ]);
    const popular = repos
      .filter((r) => !r.fork)
      .sort((a, b) => b.stargazers_count - a.stargazers_count || Date.parse(b.pushed_at) - Date.parse(a.pushed_at))
      .slice(0, 6)
      .map(normBrief);
    return {
      site: "github",
      host: this.host,
      login: u.login,
      kind: u.type === "Organization" ? "org" : "user",
      name: u.name ?? null,
      bio: u.bio ?? u.description ?? null,
      url: u.html_url,
      avatar: u.avatar_url ?? null,
      company: u.company ?? null,
      location: u.location ?? null,
      blog: u.blog || null,
      email: u.email ?? null,
      followers: u.followers ?? null,
      following: u.following ?? null,
      publicRepos: u.public_repos ?? null,
      createdAt: u.created_at ?? null,
      popular,
      contributions: contrib,
    };
  }

  private async contributions(login: string): Promise<ContribDay[] | null> {
    try {
      const r = await this.http.get<string>(`https://github.com/users/${encodeURIComponent(login)}/contributions`, { accept: "text/html" }, true);
      return parseContributions(r.data);
    } catch {
      return null;
    }
  }

  async languages(o: string, n: string): Promise<LangShare[]> {
    const { data } = await this.get<Record<string, number>>(`${this.enc(o, n)}/languages`);
    return normLanguages(data);
  }

  async contributors(o: string, n: string, opt: ListOpts): Promise<Contributor[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/contributors?per_page=${Math.min(opt.limit, 100)}`);
    return (data ?? []).map((c) => ({ login: c.login, contributions: c.contributions }));
  }

  async commits(o: string, n: string, opt: ListOpts): Promise<Commit[]> {
    const q = opt.ref ? `&sha=${encodeURIComponent(opt.ref)}` : "";
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/commits?per_page=${Math.min(opt.limit, 100)}${q}`);
    return data.map((c) => ({
      sha: c.sha,
      message: String(c.commit.message).split("\n")[0]!,
      author: c.author?.login ?? c.commit.author?.name ?? "?",
      date: c.commit.author?.date ?? null,
    }));
  }

  async releases(o: string, n: string, opt: ListOpts): Promise<Release[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/releases?per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normRelease);
  }

  async branches(o: string, n: string, opt: ListOpts): Promise<Branch[]> {
    const [{ data }, repo] = await Promise.all([
      this.get<any[]>(`${this.enc(o, n)}/branches?per_page=${Math.min(opt.limit, 100)}`),
      this.get<any>(this.enc(o, n)).then((r) => r.data.default_branch as string, () => null),
    ]);
    return data.map((b) => ({ name: b.name, sha: b.commit?.sha ?? null, protected: !!b.protected, isDefault: b.name === repo }));
  }

  async tags(o: string, n: string, opt: ListOpts): Promise<Tag[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/tags?per_page=${Math.min(opt.limit, 100)}`);
    return data.map((t) => ({ name: t.name, sha: t.commit?.sha ?? null }));
  }

  async issues(o: string, n: string, opt: ListOpts): Promise<Item[]> {
    const out: Item[] = [];
    for (let page = 1; out.length < opt.limit && page <= 5; page++) {
      const { data } = await this.get<any[]>(`${this.enc(o, n)}/issues?state=${opt.state ?? "open"}&per_page=100&page=${page}`);
      out.push(...data.filter((i) => !i.pull_request).map(normItem));
      if (data.length < 100) break;
    }
    return out.slice(0, opt.limit);
  }

  async prs(o: string, n: string, opt: ListOpts): Promise<Item[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/pulls?state=${opt.state ?? "open"}&per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normItem);
  }

  async forks(o: string, n: string, opt: ListOpts): Promise<RepoBrief[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/forks?sort=stargazers&per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normBrief);
  }

  async stars(o: string, n: string, opt: ListOpts): Promise<StarSeries> {
    const e = this.enc(o, n);
    const { data } = await this.get<any>(e);
    const total: number = data.stargazers_count ?? 0;
    if (!total) return { total: 0, points: [], recent: [], sampled: false };
    const per = 100;
    return sampleStars(
      async (p) => {
        const r = await this.get<any[]>(`${e}/stargazers?per_page=${per}&page=${p}`, { accept: "application/vnd.github.star+json" });
        return r.data.map((s) => ({ at: s.starred_at ?? null, login: s.user?.login ?? "?" }));
      },
      total,
      per,
      this.token ? 12 : 5,
      Math.max(opt.limit, 10),
    );
  }

  async tree(o: string, n: string, opt: ListOpts): Promise<TreeEntry[]> {
    let ref = opt.ref;
    if (!ref) ref = (await this.get<any>(this.enc(o, n))).data.default_branch;
    const { data } = await this.get<any>(`${this.enc(o, n)}/git/trees/${encodeURIComponent(ref!)}?recursive=1`);
    return (data.tree as any[]).map((t) => ({ path: t.path, type: t.type, size: t.size ?? null }));
  }

  async readme(o: string, n: string, opt: ListOpts): Promise<string> {
    const q = opt.ref ? `?ref=${encodeURIComponent(opt.ref)}` : "";
    const r = await this.http.get<string>(`${this.base}${this.enc(o, n)}/readme${q}`, { accept: "application/vnd.github.raw+json" }, true);
    return r.data;
  }

  async userRepos(login: string, opt: ListOpts): Promise<RepoBrief[]> {
    const sort = opt.sort === "stars" ? "" : "&sort=pushed";
    const isOrg = await this.get<any>(`/users/${encodeURIComponent(login)}`).then((r) => r.data.type === "Organization", () => false);
    const base = isOrg ? `/orgs/${encodeURIComponent(login)}/repos?type=public` : `/users/${encodeURIComponent(login)}/repos?type=owner`;
    const pages = opt.sort === "stars" ? 3 : Math.ceil(opt.limit / 100);
    const out: any[] = [];
    for (let p = 1; p <= pages; p++) {
      const { data } = await this.get<any[]>(`${base}&per_page=100&page=${p}${sort}`);
      out.push(...data);
      if (data.length < 100) break;
    }
    const list = out.map(normBrief);
    if (opt.sort === "stars") list.sort((a, b) => b.stars - a.stars);
    return list.slice(0, opt.limit);
  }

  async userStars(login: string, opt: ListOpts): Promise<RepoBrief[]> {
    const { data } = await this.get<any[]>(`/users/${encodeURIComponent(login)}/starred?per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normBrief);
  }

  async userFollowers(login: string, opt: ListOpts): Promise<string[]> {
    const { data } = await this.get<any[]>(`/users/${encodeURIComponent(login)}/followers?per_page=${Math.min(opt.limit, 100)}`);
    return data.map((u) => u.login);
  }

  async userFollowing(login: string, opt: ListOpts): Promise<string[]> {
    const { data } = await this.get<any[]>(`/users/${encodeURIComponent(login)}/following?per_page=${Math.min(opt.limit, 100)}`);
    return data.map((u) => u.login);
  }
}

export { GvError };
