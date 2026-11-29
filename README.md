# gv (gitview)

GitHub や GitLab のリポジトリとユーザーの情報を、ターミナルで見やすく表示する CLI です。色付きの罫線ボックス、言語の色バー、スパークライン、短縮した数値で、一画面にまとまります。

## インストール

```sh
pnpm install
bun run src/cli.ts --help        # そのまま実行
pnpm build                       # 単体バイナリ dist/gv を作る
```

Bun が必要です。バイナリは `dist/gv` を PATH の通った場所へ置いてください。

## 使い方

```sh
gv Lapius7/fixit-editor          # リポジトリの概要
gv github.com/Lapius7/fixit-editor
gv https://gitlab.com/gitlab-org/cli
gv Lapius7                       # ユーザー(貢献ヒートマップ付き)

gv owner/repo stars              # star 数と推移、最近の star
gv owner/repo issues --state closed -n 20
gv owner/repo tree --depth 2
gv Lapius7 repos --sort stars
```

ホストを省略した場合は GitHub として扱います。未知のホストは API で種類を判定し、`--site gitlab` のように指定もできます。

### リポジトリ向けサブコマンド

`stars` `forks` `issues` `prs` `commits` `releases` `languages` `contributors` `readme` `tree` `branches` `tags`

### ユーザー向けサブコマンド

`repos` `stars`(star したリポジトリ) `followers` `following` など。詳しくは `gv --help` を見てください。

### 共通オプション

| オプション | 内容 |
| --- | --- |
| `--json`, `-j` | 正規化したデータを JSON で出力 |
| `--no-color` | 色を付けない(パイプ時や `NO_COLOR` でも自動で無効) |
| `--site`, `-s` | `github` / `gitlab` / `gitea` を指定 |
| `--limit`, `-n` | 表示件数 |
| `--width` | 表示幅(既定は端末幅、最大 110) |
| `--token` | トークンを直接指定 |

## 対応サイト

| サイト | 状況 |
| --- | --- |
| GitHub | 対応 |
| GitLab(gitlab.com と任意のホスト、入れ子グループ) | 対応 |
| Codeberg / Gitea / Forgejo | 対応(contributors は非対応、star 履歴は日時なし) |
| Bitbucket | 未対応 |

## トークンとレート制限

トークンが無くても動きますが、未認証は API の回数制限が厳しくなります。次の順で探します。

- GitHub: `GITHUB_TOKEN` → `GH_TOKEN` → `gh auth token`
- GitLab: `GITLAB_TOKEN`
- Gitea 系: `GITEA_TOKEN` / `CODEBERG_TOKEN`

制限に達したときは、使うべき環境変数名つきのエラーを表示します。

## 開発

```sh
bun test            # プロバイダの正規化とレンダリングのスナップショット(ネットワークはモック)
pnpm typecheck
```
