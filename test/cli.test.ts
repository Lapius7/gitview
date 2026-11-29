import { describe, expect, test } from "bun:test";
import { main, type Io } from "../src/cli.ts";
import { ghLangs, ghRepo, ghUser, ghUserRepos, glLangs, glProject, mockFetch, NOW } from "./fixtures.ts";

function run(argv: string[], fetchFn: any, over: Partial<Io> = {}) {
  let out = "";
  let err = "";
  const io: Io = {
    out: (s) => (out += s + "\n"),
    err: (s) => (err += s + "\n"),
    env: { GITHUB_TOKEN: "t", GITLAB_TOKEN: "t" },
    isTTY: false,
    columns: 80,
    fetch: fetchFn,
    now: NOW,
    ...over,
  };
  return main(argv, io).then((code) => ({ code, out, err }));
}

const ghRoutes = {
  "/repos/acme/widget": ghRepo,
  "/repos/acme/widget/languages": ghLangs,
  "/repos/acme/widget/pulls": [],
  "/repos/acme/widget/commits": [],
  "/repos/acme/widget/contributors": [],
  "/users/acme-dev": ghUser,
  "/users/acme-dev/repos": ghUserRepos,
  "/repos/acme/widget/issues": [
    { number: 1, title: "Real issue", state: "open", user: { login: "a" }, comments: 0, labels: [], created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-02T00:00:00Z" },
    { number: 2, title: "A PR", pull_request: {}, state: "open", user: { login: "a" }, labels: [] },
  ],
};

describe("gv CLI", () => {
  test("パイプ時は色コードを出さない", async () => {
    const r = await run(["acme/widget"], mockFetch(ghRoutes));
    expect(r.code).toBe(0);
    expect(r.out).not.toContain("\x1b[");
    expect(r.out).toContain("acme/widget");
    expect(r.out).toContain("1.2k");
  });
  test("TTY では色を付け、--no-color で外す", async () => {
    expect((await run(["acme/widget"], mockFetch(ghRoutes), { isTTY: true })).out).toContain("\x1b[");
    expect((await run(["acme/widget", "--no-color"], mockFetch(ghRoutes), { isTTY: true })).out).not.toContain("\x1b[");
    expect((await run(["acme/widget"], mockFetch(ghRoutes), { isTTY: true, env: { GITHUB_TOKEN: "t", NO_COLOR: "1" } })).out).not.toContain("\x1b[");
  });
  test("--json は正規化したモデルを出す", async () => {
    const r = await run(["acme/widget", "--json"], mockFetch(ghRoutes), { isTTY: true });
    const j = JSON.parse(r.out);
    expect(j).toMatchObject({ fullName: "acme/widget", stars: 1234, site: "github" });
  });
  test("ユーザー表示と repos", async () => {
    const r = await run(["acme-dev", "--no-color"], mockFetch(ghRoutes));
    expect(r.out).toContain("Acme Dev");
    expect(r.out).toContain("acme-dev/alpha");
  });
  test("issues は PR を除く", async () => {
    const r = await run(["acme/widget", "issues"], mockFetch(ghRoutes));
    expect(r.out).toContain("Real issue");
    expect(r.out).not.toContain("A PR");
  });
  test("GitLab を URL で指定", async () => {
    const f = mockFetch({
      "/api/v4/projects/group%2Fproj": { ...glProject, path_with_namespace: "group/proj" },
      "/api/v4/projects/group%2Fproj/languages": glLangs,
    });
    const r = await run(["https://gitlab.com/group/proj"], f);
    expect(r.code).toBe(0);
    expect(r.out).toContain("group/proj");
    expect(r.out).toContain("gitlab.com");
    expect(f.calls[0]).toContain("gitlab.com/api/v4");
  });
  test("エラーは終了コード 1 と日本語メッセージ", async () => {
    const r = await run(["no/such"], mockFetch({}));
    expect(r.code).toBe(1);
    expect(r.err).toContain("見つかりません");
  });
  test("ユーザーに repo 用サブコマンドは使えない", async () => {
    const r = await run(["acme-dev", "issues"], mockFetch(ghRoutes));
    expect(r.code).toBe(1);
    expect(r.err).toContain("使えません");
  });
  test("--help と --version", async () => {
    expect((await run(["--help"], mockFetch({}))).out).toContain("使い方");
    expect((await run(["--version"], mockFetch({}))).out).toMatch(/^gv \d/);
    expect((await run([], mockFetch({}))).code).toBe(0);
  });
});
