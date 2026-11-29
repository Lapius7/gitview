// テスト用の API 応答(実際の応答を縮めたもの)

export const NOW = Date.parse("2026-11-29T12:00:00Z");

export const ghRepo = {
  full_name: "acme/widget",
  name: "widget",
  owner: { login: "acme" },
  description: "A small widget toolkit for building terminal dashboards quickly.",
  html_url: "https://github.com/acme/widget",
  homepage: "https://widget.example.com",
  stargazers_count: 1234,
  forks_count: 56,
  subscribers_count: 12,
  open_issues_count: 15,
  language: "TypeScript",
  license: { spdx_id: "MIT", name: "MIT License" },
  topics: ["cli", "terminal", "dashboard"],
  created_at: "2024-03-01T00:00:00Z",
  updated_at: "2026-11-28T00:00:00Z",
  pushed_at: "2026-11-27T10:00:00Z",
  size: 2048,
  default_branch: "main",
  archived: false,
  fork: false,
  private: false,
};

export const ghLangs = { TypeScript: 80000, CSS: 15000, Shell: 5000 };

export const ghUser = {
  login: "acme-dev",
  type: "User",
  name: "Acme Dev",
  bio: "日本語のプロフィール文もここに入ります。Building tools.",
  html_url: "https://github.com/acme-dev",
  avatar_url: "https://example.com/a.png",
  company: "Acme",
  location: "Tokyo",
  blog: "https://acme.example.com",
  email: null,
  followers: 2500,
  following: 7,
  public_repos: 42,
  created_at: "2020-05-01T00:00:00Z",
};

export const ghUserRepos = [
  { full_name: "acme-dev/alpha", description: "alpha", stargazers_count: 900, forks_count: 30, language: "Go", pushed_at: "2026-11-20T00:00:00Z", fork: false, archived: false },
  { full_name: "acme-dev/beta", description: null, stargazers_count: 12, forks_count: 1, language: "Rust", pushed_at: "2026-10-01T00:00:00Z", fork: false, archived: true },
  { full_name: "acme-dev/forked", description: "x", stargazers_count: 5000, forks_count: 1, language: "C", pushed_at: "2026-10-01T00:00:00Z", fork: true, archived: false },
];

export const glProject = {
  path_with_namespace: "group/sub/proj",
  path: "proj",
  description: "GitLab hosted project",
  web_url: "https://gitlab.com/group/sub/proj",
  star_count: 321,
  forks_count: 12,
  open_issues_count: 4,
  topics: ["ci"],
  license: { nickname: "MIT License" },
  created_at: "2023-01-01T00:00:00Z",
  last_activity_at: "2026-11-28T00:00:00Z",
  default_branch: "main",
  archived: false,
  visibility: "public",
  statistics: { repository_size: 3 * 1024 * 1024, commit_count: 999 },
};

export const glLangs = { Ruby: 70.5, JavaScript: 29.5 };

export const giteaRepo = {
  full_name: "org/repo",
  name: "repo",
  owner: { login: "org" },
  description: "Gitea repo",
  html_url: "https://codeberg.org/org/repo",
  website: "",
  stars_count: 77,
  forks_count: 3,
  watchers_count: 5,
  open_issues_count: 2,
  open_pr_counter: 1,
  language: "Go",
  licenses: ["MIT"],
  topics: [],
  created_at: "2022-01-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
  size: 100,
  default_branch: "main",
  archived: false,
  fork: false,
  private: false,
};

export const contribHtml = `
<table><tbody><tr>
<td tabindex="0" data-ix="0" data-date="2026-11-22" id="contribution-day-component-0-0" data-level="0" class="ContributionCalendar-day"></td>
<td tabindex="0" data-ix="1" data-date="2026-11-23" id="contribution-day-component-1-0" data-level="2" class="ContributionCalendar-day"></td>
<td tabindex="0" data-ix="2" data-date="2026-11-24" id="contribution-day-component-2-0" data-level="4" class="ContributionCalendar-day"></td>
</tr></tbody></table>
<tool-tip for="contribution-day-component-0-0" class="sr-only">No contributions on November 22nd.</tool-tip>
<tool-tip for="contribution-day-component-1-0" class="sr-only">3 contributions on November 23rd.</tool-tip>
<tool-tip for="contribution-day-component-2-0" class="sr-only">1,200 contributions on November 24th.</tool-tip>`;

export type Route = (url: URL) => unknown | Response | undefined;

/** URL パスごとに JSON を返すモック fetch */
export function mockFetch(routes: Record<string, unknown | ((u: URL) => unknown)>, headers: Record<string, Record<string, string>> = {}) {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    const u = new URL(url);
    const key = Object.keys(routes).find((k) => u.pathname + u.search === k) ?? Object.keys(routes).find((k) => u.pathname === k);
    if (!key) return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    const v = routes[key];
    const body = typeof v === "function" ? (v as (u: URL) => unknown)(u) : v;
    if (body instanceof Response) return body;
    const h = new Headers(headers[key] ?? {});
    if (typeof body === "string") return new Response(body, { headers: h });
    h.set("content-type", "application/json");
    return new Response(JSON.stringify(body), { headers: h });
  };
  return Object.assign(fn, { calls });
}
