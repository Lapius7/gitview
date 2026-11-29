import { describe, expect, test } from "bun:test";
import { Gitea } from "../src/providers/gitea.ts";
import { GitHub, parseContributions } from "../src/providers/github.ts";
import { GitLab } from "../src/providers/gitlab.ts";
import { sampleStars } from "../src/providers/common.ts";
import { contribHtml, ghLangs, ghRepo, ghUser, ghUserRepos, giteaRepo, glLangs, glProject, mockFetch } from "./fixtures.ts";

describe("GitHub", () => {
  const f = mockFetch(
    {
      "/repos/acme/widget": ghRepo,
      "/repos/acme/widget/languages": ghLangs,
      "/repos/acme/widget/pulls": [{}],
      "/repos/acme/widget/commits": [{}],
      "/repos/acme/widget/contributors": [{}],
      "/repos/acme/widget/releases/latest": { tag_name: "v1.0.0", name: "One", published_at: "2026-11-01T00:00:00Z", prerelease: false, assets: [] },
      "/users/acme-dev": ghUser,
      "/users/acme-dev/repos": ghUserRepos,
      "/users/acme-dev/contributions": contribHtml,
    },
    {
      "/repos/acme/widget/pulls": { link: '<https://api.github.com/x?per_page=1&page=7>; rel="last"' },
      "/repos/acme/widget/commits": { link: '<https://api.github.com/x?per_page=1&page=321>; rel="last"' },
    },
  );
  const gh = new GitHub({ fetch: f as any });

  test("repo を共通モデルへ正規化し、件数を補う", async () => {
    const r = await gh.repo("acme", "widget");
    expect(r).toMatchObject({
      site: "github", fullName: "acme/widget", stars: 1234, forks: 56, watchers: 12, license: "MIT",
      openPRs: 7, openIssues: 8, commits: 321, defaultBranch: "main", topics: ["cli", "terminal", "dashboard"],
    });
    expect(r.languages.map((l) => l.name)).toEqual(["TypeScript", "CSS", "Shell"]);
    expect(r.languages[0]!.percent).toBeCloseTo(80);
    expect(r.latestRelease?.tag).toBe("v1.0.0");
  });

  test("user は fork を除いた人気順", async () => {
    const u = await gh.user("acme-dev");
    expect(u.popular.map((p) => p.fullName)).toEqual(["acme-dev/alpha", "acme-dev/beta"]);
    expect(u).toMatchObject({ kind: "user", followers: 2500, publicRepos: 42 });
  });

  test("レート制限は分かりやすいエラー", async () => {
    const limited = new GitHub({
      fetch: (async () =>
        new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600) } })) as any,
    });
    await expect(limited.repo("a", "b")).rejects.toThrow(/レート制限/);
    const e = await limited.repo("a", "b").catch((x) => x);
    expect(e.hint).toContain("GITHUB_TOKEN");
  });

  test("404 は見つからないエラー", async () => {
    await expect(gh.repo("no", "such")).rejects.toThrow(/見つかりません/);
  });
});

describe("contributions", () => {
  test("HTML から日別の件数を取り出す", () => {
    const d = parseContributions(contribHtml)!;
    expect(d.map((x) => x.count)).toEqual([0, 3, 1200]);
    expect(d.map((x) => x.level)).toEqual([0, 2, 4]);
  });
  test("解析できなければ null", () => {
    expect(parseContributions("<html></html>")).toBeNull();
  });
});

describe("GitLab", () => {
  const f = mockFetch(
    {
      "/api/v4/projects/group%2Fsub%2Fproj": glProject,
      "/api/v4/projects/group%2Fsub%2Fproj/languages": glLangs,
      "/api/v4/projects/group%2Fsub%2Fproj/merge_requests": [],
      "/api/v4/projects/group%2Fsub%2Fproj/repository/contributors": [],
      "/api/v4/projects/group%2Fsub%2Fproj/releases": [{ tag_name: "v2", released_at: "2026-11-10T00:00:00Z" }],
      "/api/v4/users": [],
      "/api/v4/groups/group": { full_path: "group", name: "Group", description: "g", web_url: "https://gitlab.com/groups/group", created_at: "2020-01-01T00:00:00Z" },
      "/api/v4/groups/group/projects": [{ path_with_namespace: "group/p", star_count: 5, forks_count: 1 }],
    },
    {
      "/api/v4/projects/group%2Fsub%2Fproj/merge_requests": { "x-total": "9" },
      "/api/v4/projects/group%2Fsub%2Fproj/repository/contributors": { "x-total": "14" },
      "/api/v4/groups/group/projects": { "x-total": "33" },
    },
  );
  const gl = new GitLab({ fetch: f as any });

  test("repo の正規化(グループ入れ子・統計)", async () => {
    const r = await gl.repo("group/sub", "proj");
    expect(r).toMatchObject({
      site: "gitlab", fullName: "group/sub/proj", owner: "group/sub", name: "proj", stars: 321, openPRs: 9, contributors: 14,
      commits: 999, sizeKb: 3072, license: "MIT License", language: "Ruby",
    });
    expect(r.latestRelease?.tag).toBe("v2");
  });

  test("ユーザーが無ければグループとして扱う", async () => {
    const u = await gl.user("group");
    expect(u).toMatchObject({ kind: "org", login: "group", publicRepos: 33 });
  });
});

describe("Gitea", () => {
  test("repo の正規化", async () => {
    const f = mockFetch({
      "/api/v1/repos/org/repo": giteaRepo,
      "/api/v1/repos/org/repo/languages": { Go: 900, Shell: 100 },
      "/api/v1/repos/org/repo/commits": [],
      "/api/v1/repos/org/repo/releases/latest": { tag_name: "v0.1", published_at: "2026-10-01T00:00:00Z" },
    }, { "/api/v1/repos/org/repo/commits": { "x-total": "42" } });
    const r = await new Gitea({ host: "codeberg.org", fetch: f as any }).repo("org", "repo");
    expect(r).toMatchObject({ site: "gitea", stars: 77, openPRs: 1, commits: 42, license: "MIT" });
    expect(r.languages[0]!.percent).toBeCloseTo(90);
  });
});

describe("sampleStars", () => {
  test("標本ページから累積点を作る", async () => {
    const page = (n: number) =>
      Array.from({ length: 100 }, (_, i) => ({ at: new Date(Date.UTC(2024, 0, 1) + ((n - 1) * 100 + i) * 86400000).toISOString(), login: `u${(n - 1) * 100 + i}` }));
    const s = await sampleStars(async (n) => page(n), 1000, 100, 4, 5);
    expect(s.sampled).toBe(true);
    expect(s.points[0]!.count).toBe(1);
    expect(s.points.at(-1)!.count).toBe(1000);
    expect(s.recent[0]!.login).toBe("u999");
    expect(s.recent).toHaveLength(5);
  });
  test("全ページ失敗なら例外", async () => {
    await expect(sampleStars(async () => { throw new Error("x"); }, 500, 100, 3, 5)).rejects.toThrow("x");
  });
});
