import { Http, type FetchFn } from "../http.ts";
import {
  GvError,
  type Branch, type Commit, type Contributor, type Item, type LangShare, type ListOpts, type Provider,
  type Release, type Repo, type RepoBrief, type StarSeries, type Tag, type TreeEntry, type User,
} from "../model.ts";
import { sampleStars } from "./common.ts";

export function normRepo(p: any, host = "gitlab.com"): Repo {
  const path: string = p.path_with_namespace;
  return {
    site: "gitlab",
    host,
    fullName: path,
    owner: path.slice(0, path.lastIndexOf("/")),
    name: p.path,
    description: p.description || null,
    url: p.web_url,
    homepage: null,
    stars: p.star_count ?? 0,
    forks: p.forks_count ?? 0,
    watchers: null,
    openIssues: p.open_issues_count ?? null,
    openPRs: null,
    commits: p.statistics?.commit_count ?? null,
    contributors: null,
    language: null,
    license: p.license?.nickname ?? p.license?.name ?? null,
    topics: p.topics ?? p.tag_list ?? [],
    createdAt: p.created_at ?? null,
    updatedAt: p.last_activity_at ?? null,
    pushedAt: p.last_activity_at ?? null,
    sizeKb: p.statistics?.repository_size != null ? Math.round(p.statistics.repository_size / 1024) : null,
    defaultBranch: p.default_branch ?? null,
    archived: !!p.archived,
    fork: !!p.forked_from_project,
    forkOf: p.forked_from_project?.path_with_namespace ?? null,
    private: p.visibility != null && p.visibility !== "public",
    languages: [],
    latestRelease: null,
  };
}

export function normBrief(p: any): RepoBrief {
  return {
    fullName: p.path_with_namespace,
    description: p.description || null,
    stars: p.star_count ?? 0,
    forks: p.forks_count ?? 0,
    language: null,
    updatedAt: p.last_activity_at ?? null,
    fork: !!p.forked_from_project,
    archived: !!p.archived,
  };
}

export function normRelease(r: any): Release {
  return {
    tag: r.tag_name,
    name: r.name || null,
    date: r.released_at ?? r.created_at ?? null,
    prerelease: !!r.upcoming_release,
    author: r.author?.username ?? null,
    body: r.description ?? null,
    assets: r.assets?.count ?? null,
  };
}

export function normLanguages(map: Record<string, number>): LangShare[] {
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .map(([name, percent]) => ({ name, percent }));
}

function normItem(i: any): Item {
  return {
    number: i.iid,
    title: i.title,
    state: i.state === "opened" ? "open" : i.state,
    author: i.author?.username ?? null,
    comments: i.user_notes_count ?? null,
    labels: (i.labels ?? []).map((l: any) => (typeof l === "string" ? l : l.name)),
    createdAt: i.created_at ?? null,
    updatedAt: i.updated_at ?? null,
    draft: !!(i.draft ?? i.work_in_progress),
    merged: i.state === "merged",
  };
}

const stateMap = (s?: string, mr = false) => (!s || s === "open" ? "opened" : s === "merged" && !mr ? "closed" : s);

export class GitLab implements Provider {
  readonly site = "gitlab" as const;
  readonly host: string;
  private http: Http;
  private base: string;
  private token?: string;

  constructor(o: { host?: string; token?: string; fetch?: FetchFn } = {}) {
    this.host = o.host ?? "gitlab.com";
    this.token = o.token;
    this.base = `https://${this.host}/api/v4`;
    this.http = new Http({
      fetch: o.fetch,
      label: this.host === "gitlab.com" ? "GitLab" : this.host,
      tokenEnv: "GITLAB_TOKEN",
      hasToken: !!o.token,
      headers: o.token ? { "private-token": o.token } : {},
    });
  }

  private get<T>(path: string, raw = false) {
    return this.http.get<T>(this.base + path, {}, raw);
  }
  private pid(o: string, n: string) {
    return `/projects/${encodeURIComponent(`${o}/${n}`)}`;
  }
  private total(h: Headers): number | null {
    const t = h.get("x-total");
    return t ? Number(t) : null;
  }
  private count(path: string): Promise<number | null> {
    return this.get<any[]>(`${path}${path.includes("?") ? "&" : "?"}per_page=1`).then((r) => this.total(r.headers), () => null);
  }

  async repo(owner: string, name: string): Promise<Repo> {
    const e = this.pid(owner, name);
    const { data } = await this.get<any>(`${e}?statistics=true&license=true`);
    const repo = normRepo(data, this.host);
    const [langs, mrs, contribs, rel] = await Promise.all([
      this.languages(owner, name).catch(() => []),
      this.count(`${e}/merge_requests?state=opened`),
      this.count(`${e}/repository/contributors`),
      this.get<any[]>(`${e}/releases?per_page=1`).then((r) => (r.data[0] ? normRelease(r.data[0]) : null), () => null),
    ]);
    repo.languages = langs;
    repo.language = langs[0]?.name ?? null;
    repo.openPRs = mrs;
    repo.contributors = contribs;
    repo.latestRelease = rel;
    return repo;
  }

  async user(login: string): Promise<User> {
    if (!login.includes("/")) {
      const { data } = await this.get<any[]>(`/users?username=${encodeURIComponent(login)}`);
      const id = data[0]?.id;
      if (id != null) return this.userById(id);
    }
    try {
      return await this.group(login);
    } catch (e) {
      if (e instanceof GvError && /見つかりません/.test(e.message)) throw new GvError(`ユーザー・グループ「${login}」が ${this.host} に見つかりません`);
      throw e;
    }
  }

  private async userById(id: number): Promise<User> {
    const [{ data: u }, projects] = await Promise.all([
      this.get<any>(`/users/${id}`),
      this.get<any[]>(`/users/${id}/projects?order_by=star_count&sort=desc&per_page=6`).catch(() => null),
    ]);
    return {
      site: "gitlab",
      host: this.host,
      login: u.username,
      kind: "user",
      name: u.name ?? null,
      bio: u.bio || u.bio_html || null,
      url: u.web_url,
      avatar: u.avatar_url ?? null,
      company: u.organization || u.work_information || null,
      location: u.location || null,
      blog: u.website_url || null,
      email: u.public_email || null,
      followers: u.followers ?? null,
      following: u.following ?? null,
      publicRepos: projects ? this.total(projects.headers) ?? projects.data.length : null,
      createdAt: u.created_at ?? null,
      popular: (projects?.data ?? []).map(normBrief),
      contributions: null,
    };
  }

  private async group(path: string): Promise<User> {
    const e = encodeURIComponent(path);
    const { data: g } = await this.get<any>(`/groups/${e}`);
    const projects = await this.get<any[]>(`/groups/${e}/projects?order_by=star_count&sort=desc&per_page=6&include_subgroups=true`).catch(() => null);
    return {
      site: "gitlab",
      host: this.host,
      login: g.full_path ?? g.path,
      kind: "org",
      name: g.name ?? null,
      bio: g.description || null,
      url: g.web_url,
      avatar: g.avatar_url ?? null,
      company: null,
      location: null,
      blog: null,
      email: null,
      followers: null,
      following: null,
      publicRepos: projects ? this.total(projects.headers) ?? projects.data.length : null,
      createdAt: g.created_at ?? null,
      popular: (projects?.data ?? []).map(normBrief),
      contributions: null,
    };
  }

  async languages(o: string, n: string): Promise<LangShare[]> {
    const { data } = await this.get<Record<string, number>>(`${this.pid(o, n)}/languages`);
    return normLanguages(data);
  }

  async contributors(o: string, n: string, opt: ListOpts): Promise<Contributor[]> {
    const { data } = await this.get<any[]>(`${this.pid(o, n)}/repository/contributors?order_by=commits&sort=desc&per_page=${Math.min(opt.limit, 100)}`);
    return data.map((c) => ({ login: c.name, contributions: c.commits }));
  }

  async commits(o: string, n: string, opt: ListOpts): Promise<Commit[]> {
    const ref = opt.ref ? `&ref_name=${encodeURIComponent(opt.ref)}` : "";
    const { data } = await this.get<any[]>(`${this.pid(o, n)}/repository/commits?per_page=${Math.min(opt.limit, 100)}${ref}`);
    return data.map((c) => ({ sha: c.id, message: c.title, author: c.author_name, date: c.committed_date ?? c.created_at ?? null }));
  }

  async releases(o: string, n: string, opt: ListOpts): Promise<Release[]> {
    const { data } = await this.get<any[]>(`${this.pid(o, n)}/releases?per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normRelease);
  }

  async branches(o: string, n: string, opt: ListOpts): Promise<Branch[]> {
    const { data } = await this.get<any[]>(`${this.pid(o, n)}/repository/branches?per_page=${Math.min(opt.limit, 100)}`);
    return data.map((b) => ({ name: b.name, sha: b.commit?.id ?? null, protected: !!b.protected, isDefault: !!b.default }));
  }

  async tags(o: string, n: string, opt: ListOpts): Promise<Tag[]> {
    const { data } = await this.get<any[]>(`${this.pid(o, n)}/repository/tags?per_page=${Math.min(opt.limit, 100)}`);
    return data.map((t) => ({ name: t.name, sha: t.commit?.id ?? null, date: t.commit?.created_at ?? null }));
  }

  async issues(o: string, n: string, opt: ListOpts): Promise<Item[]> {
    const { data } = await this.get<any[]>(`${this.pid(o, n)}/issues?state=${stateMap(opt.state)}&per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normItem);
  }

  async prs(o: string, n: string, opt: ListOpts): Promise<Item[]> {
    const { data } = await this.get<any[]>(`${this.pid(o, n)}/merge_requests?state=${stateMap(opt.state, true)}&per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normItem);
  }

  async forks(o: string, n: string, opt: ListOpts): Promise<RepoBrief[]> {
    const { data } = await this.get<any[]>(`${this.pid(o, n)}/forks?order_by=star_count&sort=desc&per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normBrief);
  }

  async stars(o: string, n: string, opt: ListOpts): Promise<StarSeries> {
    const e = this.pid(o, n);
    const { data } = await this.get<any>(e);
    const total: number = data.star_count ?? 0;
    if (!total) return { total: 0, points: [], recent: [], sampled: false };
    return sampleStars(
      async (p) => {
        const r = await this.get<any[]>(`${e}/starrers?per_page=100&page=${p}`);
        return r.data.map((s) => ({ at: s.starred_since ?? null, login: s.user?.username ?? "?" }));
      },
      total,
      100,
      this.token ? 12 : 5,
      Math.max(opt.limit, 10),
    );
  }

  async tree(o: string, n: string, opt: ListOpts): Promise<TreeEntry[]> {
    const ref = opt.ref ? `&ref=${encodeURIComponent(opt.ref)}` : "";
    const base = `${this.pid(o, n)}/repository/tree?per_page=100${ref}`;
    const root = (opt.path ?? "").replace(/^\/|\/$/g, "");
    const out: TreeEntry[] = [];
    let budget = 40; // 展開するディレクトリ数の上限(API 呼び出し数を抑える)
    const list = async (dir: string) => {
      const res: any[] = [];
      for (let page = 1; page <= 3; page++) {
        const { data } = await this.get<any[]>(`${base}&page=${page}${dir ? `&path=${encodeURIComponent(dir)}` : ""}`);
        res.push(...data);
        if (data.length < 100) break;
      }
      return res;
    };
    const walk = async (dir: string, depth: number): Promise<void> => {
      const items = await list(dir);
      const subs: string[] = [];
      for (const t of items) {
        const type = (t.type === "tree" ? "tree" : t.type === "commit" ? "commit" : "blob") as TreeEntry["type"];
        out.push({ path: t.path, type, size: null });
        if (type === "tree" && depth < (opt.depth ?? 2) && budget-- > 0) subs.push(t.path);
      }
      await Promise.all(subs.map((d) => walk(d, depth + 1)));
    };
    await walk(root, 1);
    return out;
  }

  async readme(o: string, n: string, opt: ListOpts): Promise<string> {
    const e = this.pid(o, n);
    const { data: p } = await this.get<any>(e);
    const ref = opt.ref ?? p.default_branch;
    let file = "README.md";
    const m = typeof p.readme_url === "string" ? p.readme_url.split("/-/blob/")[1] : undefined;
    if (m && p.default_branch && m.startsWith(p.default_branch + "/")) file = m.slice(p.default_branch.length + 1);
    const r = await this.get<string>(`${e}/repository/files/${encodeURIComponent(file)}/raw?ref=${encodeURIComponent(ref)}`, true);
    return r.data;
  }

  private async uid(login: string): Promise<number> {
    const { data } = await this.get<any[]>(`/users?username=${encodeURIComponent(login)}`);
    if (!data[0]) throw new GvError(`ユーザーが見つかりません: ${login}`);
    return data[0].id;
  }

  async userRepos(login: string, opt: ListOpts): Promise<RepoBrief[]> {
    const order = opt.sort === "stars" ? "star_count" : "last_activity_at";
    if (login.includes("/")) {
      const { data } = await this.get<any[]>(`/groups/${encodeURIComponent(login)}/projects?order_by=${order}&sort=desc&include_subgroups=true&per_page=${Math.min(opt.limit, 100)}`);
      return data.map(normBrief);
    }
    const id = await this.uid(login).catch(() => null);
    const path = id != null ? `/users/${id}/projects` : `/groups/${encodeURIComponent(login)}/projects`;
    const { data } = await this.get<any[]>(`${path}?order_by=${order}&sort=desc&per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normBrief);
  }

  async userStars(login: string, opt: ListOpts): Promise<RepoBrief[]> {
    const id = await this.uid(login);
    const { data } = await this.get<any[]>(`/users/${id}/starred_projects?per_page=${Math.min(opt.limit, 100)}`);
    return data.map(normBrief);
  }

  async userFollowers(login: string, opt: ListOpts): Promise<string[]> {
    const id = await this.uid(login);
    const { data } = await this.get<any[]>(`/users/${id}/followers?per_page=${Math.min(opt.limit, 100)}`);
    return data.map((u) => u.username);
  }

  async userFollowing(login: string, opt: ListOpts): Promise<string[]> {
    const id = await this.uid(login);
    const { data } = await this.get<any[]>(`/users/${id}/following?per_page=${Math.min(opt.limit, 100)}`);
    return data.map((u) => u.username);
  }
}
