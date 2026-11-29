export type Site = "github" | "gitlab" | "gitea";

export interface Ref {
  site: Site;
  host: string;
  /** user 名 / org 名 / group パス */
  owner: string;
  /** repo 名(ユーザー表示のときは undefined) */
  name?: string;
}

export interface Repo {
  site: Site;
  host: string;
  fullName: string;
  owner: string;
  name: string;
  description: string | null;
  url: string;
  homepage: string | null;
  stars: number;
  forks: number;
  watchers: number | null;
  openIssues: number | null;
  openPRs: number | null;
  commits: number | null;
  contributors: number | null;
  language: string | null;
  license: string | null;
  topics: string[];
  createdAt: string | null;
  updatedAt: string | null;
  pushedAt: string | null;
  sizeKb: number | null;
  defaultBranch: string | null;
  archived: boolean;
  fork: boolean;
  forkOf: string | null;
  private: boolean;
  languages: LangShare[];
  latestRelease: Release | null;
}

export interface LangShare {
  name: string;
  /** 0-100 */
  percent: number;
  bytes?: number;
}

export interface User {
  site: Site;
  host: string;
  login: string;
  kind: "user" | "org";
  name: string | null;
  bio: string | null;
  url: string;
  avatar: string | null;
  company: string | null;
  location: string | null;
  blog: string | null;
  email: string | null;
  followers: number | null;
  following: number | null;
  publicRepos: number | null;
  createdAt: string | null;
  popular: RepoBrief[];
  contributions: ContribDay[] | null;
}

export interface ContribDay {
  date: string;
  count: number;
  level: number;
}

export interface RepoBrief {
  fullName: string;
  description: string | null;
  stars: number;
  forks: number;
  language: string | null;
  updatedAt: string | null;
  fork: boolean;
  archived: boolean;
}

export interface Release {
  tag: string;
  name: string | null;
  date: string | null;
  prerelease: boolean;
  author: string | null;
  body: string | null;
  assets: number | null;
}

export interface Commit {
  sha: string;
  message: string;
  author: string;
  date: string | null;
}

export interface Item {
  number: number;
  title: string;
  state: string;
  author: string | null;
  comments: number | null;
  labels: string[];
  createdAt: string | null;
  updatedAt: string | null;
  draft?: boolean;
  merged?: boolean;
}

export interface Contributor {
  login: string;
  contributions: number;
}

export interface Branch {
  name: string;
  sha: string | null;
  protected: boolean;
  isDefault?: boolean;
}

export interface Tag {
  name: string;
  sha: string | null;
  date?: string | null;
}

export interface TreeEntry {
  path: string;
  type: "blob" | "tree" | "commit";
  size: number | null;
}

export interface Stargazer {
  login: string;
  at: string | null;
}

export interface StarSeries {
  total: number;
  /** 累積 Star の標本点(古い順)。date は ISO */
  points: { date: string; count: number }[];
  /** 新しい順の最近の Star */
  recent: Stargazer[];
  /** 推移が標本(推定)かどうか */
  sampled: boolean;
  note?: string;
}

export interface ListOpts {
  limit: number;
  state?: string;
  ref?: string;
  path?: string;
  sort?: string;
  depth?: number;
}

export class GvError extends Error {
  constructor(message: string, public hint?: string, public code = 1) {
    super(message);
  }
}

/** プロバイダが持たない機能 */
export class Unsupported extends GvError {
  constructor(site: string, what: string) {
    super(`${site} では ${what} を取得できません`);
  }
}

export interface Provider {
  readonly site: Site;
  readonly host: string;
  repo(owner: string, name: string): Promise<Repo>;
  /** user / org / group */
  user(login: string): Promise<User>;
  languages(owner: string, name: string): Promise<LangShare[]>;
  contributors(owner: string, name: string, o: ListOpts): Promise<Contributor[]>;
  commits(owner: string, name: string, o: ListOpts): Promise<Commit[]>;
  releases(owner: string, name: string, o: ListOpts): Promise<Release[]>;
  branches(owner: string, name: string, o: ListOpts): Promise<Branch[]>;
  tags(owner: string, name: string, o: ListOpts): Promise<Tag[]>;
  issues(owner: string, name: string, o: ListOpts): Promise<Item[]>;
  prs(owner: string, name: string, o: ListOpts): Promise<Item[]>;
  forks(owner: string, name: string, o: ListOpts): Promise<RepoBrief[]>;
  stars(owner: string, name: string, o: ListOpts): Promise<StarSeries>;
  tree(owner: string, name: string, o: ListOpts): Promise<TreeEntry[]>;
  readme(owner: string, name: string, o: ListOpts): Promise<string>;
  userRepos(login: string, o: ListOpts): Promise<RepoBrief[]>;
  userStars(login: string, o: ListOpts): Promise<RepoBrief[]>;
  userFollowers(login: string, o: ListOpts): Promise<string[]>;
  userFollowing(login: string, o: ListOpts): Promise<string[]>;
}
