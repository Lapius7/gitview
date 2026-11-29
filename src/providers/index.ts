import type { FetchFn } from "../http.ts";
import type { Provider, Site } from "../model.ts";
import { Gitea } from "./gitea.ts";
import { GitHub, resolveGithubToken } from "./github.ts";
import { GitLab } from "./gitlab.ts";

export function createProvider(
  site: Site,
  host: string,
  env: Record<string, string | undefined>,
  o: { token?: string; fetch?: FetchFn } = {},
): Provider {
  switch (site) {
    case "github":
      return new GitHub({ host, fetch: o.fetch, token: o.token ?? resolveGithubToken(env) });
    case "gitlab":
      return new GitLab({ host, fetch: o.fetch, token: o.token ?? env.GITLAB_TOKEN });
    case "gitea":
      return new Gitea({ host, fetch: o.fetch, token: o.token ?? env.GITEA_TOKEN ?? env.CODEBERG_TOKEN });
  }
}
