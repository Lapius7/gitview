import { Http, type FetchFn } from "../http.ts";
import {
  Unsupported,
  type Branch, type Commit, type Contributor, type Item, type LangShare, type ListOpts, type Provider,
  type Release, type Repo, type RepoBrief, type StarSeries, type Tag, type TreeEntry, type User,
} from "../model.ts";
import { normLanguages } from "./github.ts";

export function normRepo(r: any, host: string): Repo {
  return {
    site: "gitea",
    host,
    fullName: r.full_name,
    owner: r.owner?.login ?? r.full_name.split("/")[0],
    name: r.name,
    description: r.description || null,
    url: r.html_url,
    homepage: r.website || null,
    stars: r.stars_count ?? 0,
    forks: r.forks_count ?? 0,
    watchers: r.watchers_count ?? null,
    openIssues: r.open_issues_count ?? null,
    openPRs: r.open_pr_counter ?? null,
    commits: null,
    contributors: null,
    language: r.language || null,
    license: Array.isArray(r.licenses) && r.licenses.length ? r.licenses[0] : null,
    topics: r.topics ?? [],
    createdAt: r.created_at ?? null,
    updatedAt: r.updated_at ?? null,
    pushedAt: r.updated_at ?? null,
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
    description: r.description || null,
    stars: r.stars_count ?? 0,
    forks: r.forks_count ?? 0,
    language: r.language || null,
    updatedAt: r.updated_at ?? null,
    fork: !!r.fork,
    archived: !!r.archived,
  };
}

const normRelease = (r: any): Release => ({
  tag: r.tag_name,
  name: r.name || null,
  date: r.published_at ?? r.created_at ?? null,
  prerelease: !!r.prerelease,
  author: r.author?.login ?? null,
  body: r.body ?? null,
  assets: Array.isArray(r.assets) ? r.assets.length : null,
});

const normItem = (i: any): Item => ({
  number: i.number,
  title: i.title,
  state: i.merged ? "merged" : i.state,
  author: i.user?.login ?? null,
  comments: i.comments ?? null,
  labels: (i.labels ?? []).map((l: any) => l.name),
  createdAt: i.created_at ?? null,
  updatedAt: i.updated_at ?? null,
  draft: false,
  merged: !!i.merged,
});

/** Gitea / Forgejo / Codeberg */
export class Gitea implements Provider {
  readonly site = "gitea" as const;
  readonly host: string;
  private http: Http;
  private base: string;

  constructor(o: { host: string; token?: string; fetch?: FetchFn }) {
    this.host = o.host;
    this.base = `https://${o.host}/api/v1`;
    this.http = new Http({
      fetch: o.fetch,
      label: o.host,
      tokenEnv: "GITEA_TOKEN",
      hasToken: !!o.token,
      headers: o.token ? { authorization: `token ${o.token}` } : {},
    });
  }

  private get<T>(path: string, raw = false) {
    return this.http.get<T>(this.base + path, {}, raw);
  }
  private enc(o: string, n: string) {
    return `/repos/${encodeURIComponent(o)}/${encodeURIComponent(n)}`;
  }

  async repo(owner: string, name: string): Promise<Repo> {
    const e = this.enc(owner, name);
    const { data } = await this.get<any>(e);
    const repo = normRepo(data, this.host);
    const [langs, commits, rel] = await Promise.all([
      this.languages(owner, name).catch(() => []),
      this.get<any[]>(`${e}/commits?limit=1&stat=false&verification=false&files=false`).then((r) => Number(r.headers.get("x-total")) || null, () => null),
      this.get<any>(`${e}/releases/latest`).then((r) => normRelease(r.data), () => null),
    ]);
    repo.languages = langs;
    repo.commits = commits;
    repo.latestRelease = rel;
    return repo;
  }

  async user(login: string): Promise<User> {
    const l = encodeURIComponent(login);
    let u: any;
    let kind: "user" | "org" = "user";
    try {
      u = (await this.get<any>(`/users/${l}`)).data;
      if (u.type === "Organization" || u.type === "organization") kind = "org";
    } catch (e) {
      u = (await this.get<any>(`/orgs/${l}`)).data;
      kind = "org";
    }
    const repos = await this.get<any[]>(`/${kind === "org" ? "orgs" : "users"}/${l}/repos?limit=50`).catch(() => null);
    const popular = (repos?.data ?? [])
      .filter((r) => !r.fork)
      .sort((a, b) => (b.stars_count ?? 0) - (a.stars_count ?? 0))
      .slice(0, 6)
      .map(normBrief);
    return {
      site: "gitea",
      host: this.host,
      login: u.login ?? u.username,
      kind,
      name: u.full_name || null,
      bio: u.description || null,
      url: `https://${this.host}/${u.login ?? u.username}`,
      avatar: u.avatar_url ?? null,
      company: null,
      location: u.location || null,
      blog: u.website || null,
      email: u.email || null,
      followers: u.followers_count ?? null,
      following: u.following_count ?? null,
      publicRepos: repos ? Number(repos.headers.get("x-total-count")) || repos.data.length : null,
      createdAt: u.created ?? null,
      popular,
      contributions: null,
    };
  }

  async languages(o: string, n: string): Promise<LangShare[]> {
    const { data } = await this.get<Record<string, number>>(`${this.enc(o, n)}/languages`);
    return normLanguages(data);
  }

  async contributors(): Promise<Contributor[]> {
    throw new Unsupported(this.host, "contributors");
  }

  async commits(o: string, n: string, opt: ListOpts): Promise<Commit[]> {
    const ref = opt.ref ? `&sha=${encodeURIComponent(opt.ref)}` : "";
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/commits?limit=${opt.limit}&stat=false&verification=false&files=false${ref}`);
    return data.map((c) => ({
      sha: c.sha,
      message: String(c.commit.message).split("\n")[0]!,
      author: c.author?.login ?? c.commit.author?.name ?? "?",
      date: c.commit.author?.date ?? null,
    }));
  }

  async releases(o: string, n: string, opt: ListOpts): Promise<Release[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/releases?limit=${opt.limit}`);
    return data.map(normRelease);
  }

  async branches(o: string, n: string, opt: ListOpts): Promise<Branch[]> {
    const [{ data }, def] = await Promise.all([
      this.get<any[]>(`${this.enc(o, n)}/branches?limit=${opt.limit}`),
      this.get<any>(this.enc(o, n)).then((r) => r.data.default_branch as string, () => null),
    ]);
    return data.map((b) => ({ name: b.name, sha: b.commit?.id ?? null, protected: !!b.protected, isDefault: b.name === def }));
  }

  async tags(o: string, n: string, opt: ListOpts): Promise<Tag[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/tags?limit=${opt.limit}`);
    return data.map((t) => ({ name: t.name, sha: t.commit?.sha ?? t.id ?? null }));
  }

  async issues(o: string, n: string, opt: ListOpts): Promise<Item[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/issues?type=issues&state=${opt.state ?? "open"}&limit=${opt.limit}`);
    return data.map(normItem);
  }

  async prs(o: string, n: string, opt: ListOpts): Promise<Item[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/pulls?state=${opt.state ?? "open"}&limit=${opt.limit}`);
    return data.map(normItem);
  }

  async forks(o: string, n: string, opt: ListOpts): Promise<RepoBrief[]> {
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/forks?limit=${opt.limit}`);
    return data.map(normBrief);
  }

  async stars(o: string, n: string, opt: ListOpts): Promise<StarSeries> {
    const { data: r } = await this.get<any>(this.enc(o, n));
    const total: number = r.stars_count ?? 0;
    const per = 50;
    const last = Math.max(1, Math.ceil(total / per));
    const { data } = await this.get<any[]>(`${this.enc(o, n)}/stargazers?limit=${per}&page=${last}`);
    const recent = data.slice().reverse().slice(0, opt.limit).map((u) => ({ login: u.login, at: null }));
    return { total, points: [], recent, sampled: false, note: `${this.host} は Star の日時を返さないため推移は表示できません` };
  }

  async tree(o: string, n: string, opt: ListOpts): Promise<TreeEntry[]> {
    const ref = opt.ref ?? (await this.get<any>(this.enc(o, n))).data.default_branch;
    const out: TreeEntry[] = [];
    for (let page = 1; page <= 10; page++) {
      const { data } = await this.get<any>(`${this.enc(o, n)}/git/trees/${encodeURIComponent(ref)}?recursive=true&per_page=1000&page=${page}`);
      out.push(...(data.tree as any[]).map((t) => ({ path: t.path, type: t.type, size: t.size ?? null })));
      if (!data.truncated) break;
    }
    return out;
  }

  async readme(o: string, n: string, opt: ListOpts): Promise<string> {
    const ref = opt.ref ? `?ref=${encodeURIComponent(opt.ref)}` : "";
    let last: unknown;
    for (const f of ["README.md", "readme.md", "README", "README.rst", "README.txt"]) {
      try {
        return (await this.get<string>(`${this.enc(o, n)}/raw/${f}${ref}`, true)).data;
      } catch (e) {
        last = e;
      }
    }
    throw last;
  }

  async userRepos(login: string, opt: ListOpts): Promise<RepoBrief[]> {
    const { data } = await this.get<any[]>(`/users/${encodeURIComponent(login)}/repos?limit=${Math.min(opt.limit, 50)}`);
    const list = data.map(normBrief);
    if (opt.sort === "stars") list.sort((a, b) => b.stars - a.stars);
    return list.slice(0, opt.limit);
  }

  async userStars(login: string, opt: ListOpts): Promise<RepoBrief[]> {
    const { data } = await this.get<any[]>(`/users/${encodeURIComponent(login)}/starred?limit=${Math.min(opt.limit, 50)}`);
    return data.map(normBrief);
  }

  async userFollowers(login: string, opt: ListOpts): Promise<string[]> {
    const { data } = await this.get<any[]>(`/users/${encodeURIComponent(login)}/followers?limit=${opt.limit}`);
    return data.map((u) => u.login);
  }

  async userFollowing(login: string, opt: ListOpts): Promise<string[]> {
    const { data } = await this.get<any[]>(`/users/${encodeURIComponent(login)}/following?limit=${opt.limit}`);
    return data.map((u) => u.login);
  }
}
