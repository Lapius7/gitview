<div align="center">

<p align="center"><b>English</b> | <a href="README.ja.md">日本語</a></p>

<h1 align="center">gitview (gv)</h1>

<h3 align="center">See any GitHub or GitLab repository or user in your terminal.</h3>

<p align="center">gv prints a repository or user overview as one colored screen: boxes, language bars, sparklines, and short numbers. It also works with Gitea, Forgejo, and Codeberg.</p>

<p align="center">
  <a href="https://bun.sh"><img alt="Bun" src="https://img.shields.io/badge/Bun-runtime-fbf0df?style=flat-square&logo=bun&logoColor=000000"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white"></a>
  <a href="https://github.com/Lapius7/gitview/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/Lapius7/gitview?style=flat-square&color=e3b341&logo=github"></a>
  <a href="https://github.com/Lapius7/gitview/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/Lapius7/gitview?style=flat-square&color=1f6feb"></a>
</p>

<p align="center"><a href="#quick-start">Quick start</a> · <a href="#usage">Usage</a> · <a href="#supported-sites">Supported sites</a> · <a href="#tokens-and-rate-limits">Tokens</a></p>

</div>

## Overview

`gv owner/repo` shows a repository summary. `gv owner` shows a user profile with a contribution heatmap. Subcommands list stars, issues, pull requests, commits, releases, languages, and more. Every view also supports `--json`.

## Features

- One command for GitHub, GitLab (including nested groups and self-hosted hosts), and Gitea-compatible hosts
- Accepts `owner/repo`, `host/owner/repo`, or a full URL
- Colored boxes, language bars, and sparklines; plain output when piped or when `NO_COLOR` is set
- Normalized `--json` output
- Finds a token automatically and names the environment variable to set when you hit a rate limit

## Quick start

Requires [Bun](https://bun.sh) and [pnpm](https://pnpm.io).

```sh
git clone https://github.com/Lapius7/gitview
cd gitview
pnpm install
pnpm build            # writes the single binary dist/gv
```

Copy `dist/gv` to a directory on your `PATH`, for example:

```sh
install -m 755 dist/gv ~/.local/bin/gv
gv --version
```

To run without building: `bun run src/cli.ts --help`.

## Usage

```sh
gv Lapius7/gitview               # repository overview
gv github.com/Lapius7/gitview
gv https://gitlab.com/gitlab-org/cli
gv Lapius7                       # user profile with contribution heatmap

gv owner/repo stars              # star count, trend, recent stars
gv owner/repo issues --state closed -n 20
gv owner/repo tree --depth 2
gv Lapius7 repos --sort stars
```

Without a host, gv assumes GitHub. For an unknown host it detects the type through the API; you can also force it with `--site gitlab`.

<details>
<summary>Subcommands and options</summary>

Repository subcommands: `stars` `forks` `issues` `prs` `commits` `releases` `languages` `contributors` `readme` `tree` `branches` `tags`

User subcommands: `repos` `stars` (starred repositories) `followers` `following` and more. Run `gv --help` for the full list.

| Option | Meaning |
|---|---|
| `--json`, `-j` | Print normalized data as JSON |
| `--no-color` | Disable color (also automatic when piped or when `NO_COLOR` is set) |
| `--site`, `-s` | Force `github`, `gitlab`, or `gitea` |
| `--limit`, `-n` | Number of items |
| `--width` | Output width (default: terminal width, max 110) |
| `--token` | Pass a token directly |

</details>

## Supported sites

| Site | Status |
|---|---|
| GitHub | Supported |
| GitLab (gitlab.com and any host, nested groups) | Supported |
| Codeberg / Gitea / Forgejo | Supported (no contributors; star history has no timestamps) |
| Bitbucket | Not supported |

## Tokens and rate limits

gv works without a token, but unauthenticated API limits are strict. It looks for a token in this order:

- GitHub: `GITHUB_TOKEN` → `GH_TOKEN` → `gh auth token`
- GitLab: `GITLAB_TOKEN`
- Gitea family: `GITEA_TOKEN` / `CODEBERG_TOKEN`

> [!TIP]
> When a limit is reached, gv prints an error that names the variable to set.

> [!WARNING]
> `--token` puts the token in your shell history and process list. Prefer the environment variables.

## Roadmap

- Bitbucket support

## License

No license file is included yet. All rights are reserved by the author until one is added.
