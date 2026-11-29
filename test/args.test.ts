import { describe, expect, test } from "bun:test";
import { parseArgv, parseTarget } from "../src/args.ts";

describe("parseTarget", () => {
  test("owner/repo は GitHub", () => {
    expect(parseTarget("Lapius7/testrepo")).toMatchObject({ site: "github", host: "github.com", owner: "Lapius7", name: "testrepo" });
  });
  test("ユーザー名のみ", () => {
    expect(parseTarget("Lapius7")).toMatchObject({ site: "github", owner: "Lapius7", name: undefined });
  });
  test("ホスト付きの GitLab とグループの入れ子", () => {
    expect(parseTarget("gitlab.com/gitlab-org/gitlab")).toMatchObject({ site: "gitlab", host: "gitlab.com", owner: "gitlab-org", name: "gitlab" });
    expect(parseTarget("gitlab.com/a/b/c/d")).toMatchObject({ owner: "a/b/c", name: "d" });
    expect(parseTarget("gitlab.com/gitlab-org")).toMatchObject({ owner: "gitlab-org", name: undefined });
  });
  test("URL と .git・サブパス", () => {
    expect(parseTarget("https://github.com/o/r.git")).toMatchObject({ owner: "o", name: "r" });
    expect(parseTarget("https://github.com/o/r/issues")).toMatchObject({ owner: "o", name: "r", hint: "issues" });
    expect(parseTarget("https://gitlab.com/g/p/-/merge_requests")).toMatchObject({ site: "gitlab", owner: "g", name: "p", hint: "prs" });
  });
  test("Codeberg は Gitea 系", () => {
    expect(parseTarget("codeberg.org/forgejo/forgejo")).toMatchObject({ site: "gitea", host: "codeberg.org" });
  });
  test("--site", () => {
    expect(parseTarget("g/p", "gitlab")).toMatchObject({ site: "gitlab", host: "gitlab.com", owner: "g", name: "p" });
    expect(parseTarget("git.example.com/team/app", "gitlab")).toMatchObject({ site: "gitlab", host: "git.example.com" });
    expect(parseTarget("team/app", "git.example.org")).toMatchObject({ host: "git.example.org", site: null });
  });
  test("Bitbucket は未対応と分かるエラー", () => {
    expect(() => parseTarget("bitbucket.org/a/b")).toThrow(/Bitbucket/);
  });
});

describe("parseArgv", () => {
  test("サブコマンドとエイリアス", () => {
    expect(parseArgv(["a/b", "pulls"]).sub).toBe("prs");
    expect(parseArgv(["a/b", "langs", "--json"]).flags.json).toBe(true);
  });
  test("値付きオプション", () => {
    const p = parseArgv(["a/b", "issues", "-n", "3", "--state=closed", "--site", "gitlab"]);
    expect(p.flags).toMatchObject({ limit: 3, state: "closed", site: "gitlab" });
  });
  test("不正な入力", () => {
    expect(() => parseArgv(["a/b", "nope"])).toThrow(/サブコマンド/);
    expect(() => parseArgv(["a/b", "--bogus"])).toThrow(/不明なオプション/);
    expect(() => parseArgv(["a/b", "-n", "x"])).toThrow();
  });
});
