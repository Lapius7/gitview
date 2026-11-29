<div align="center">

<p align="center"><a href="README.md">English</a> | <b>日本語</b></p>

<h1 align="center">gitview (gv)</h1>

<h3 align="center">GitHub / GitLab のリポジトリとユーザーを、ターミナルで見る。</h3>

<p align="center">gv は、リポジトリやユーザーの情報を、罫線のボックス・言語の色バー・スパークライン・短縮した数値で一画面にまとめて表示します。Gitea・Forgejo・Codeberg にも対応します。</p>

<p align="center">
  <a href="https://bun.sh"><img alt="Bun" src="https://img.shields.io/badge/Bun-runtime-fbf0df?style=flat-square&logo=bun&logoColor=000000"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white"></a>
  <a href="https://github.com/Lapius7/gitview/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/Lapius7/gitview?style=flat-square&color=e3b341&logo=github"></a>
  <a href="https://github.com/Lapius7/gitview/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/Lapius7/gitview?style=flat-square&color=1f6feb"></a>
</p>

<p align="center"><a href="#クイックスタート">クイックスタート</a> · <a href="#使い方">使い方</a> · <a href="#対応サイト">対応サイト</a> · <a href="#トークンとレート制限">トークン</a></p>

</div>

## 概要

`gv owner/repo` でリポジトリの概要、`gv owner` で貢献ヒートマップ付きのユーザー情報を表示します。サブコマンドで、star・Issue・PR・コミット・リリース・言語の内訳などを一覧できます。どの表示も `--json` に対応します。

## 特長

- GitHub、GitLab（入れ子グループと任意のホストを含む）、Gitea 系を同じコマンドで扱う
- `owner/repo`、`host/owner/repo`、URL のどれでも指定できる
- 色付きのボックス・言語バー・スパークライン。パイプ時や `NO_COLOR` では色なしで出力する
- 正規化した `--json` 出力
- トークンを自動で探し、回数制限に達したときは設定すべき環境変数名を表示する

## クイックスタート

[Bun](https://bun.sh) と [pnpm](https://pnpm.io) が必要です。

```sh
git clone https://github.com/Lapius7/gitview
cd gitview
pnpm install
pnpm build            # 単体バイナリ dist/gv を作る
```

`dist/gv` を PATH の通ったディレクトリへ置きます。たとえば次のようにします。

```sh
install -m 755 dist/gv ~/.local/bin/gv
gv --version
```

ビルドせずに試すには `bun run src/cli.ts --help` を実行します。

## 使い方

```sh
gv Lapius7/gitview               # リポジトリの概要
gv github.com/Lapius7/gitview
gv https://gitlab.com/gitlab-org/cli
gv Lapius7                       # ユーザー（貢献ヒートマップ付き）

gv owner/repo stars              # star 数と推移、最近の star
gv owner/repo issues --state closed -n 20
gv owner/repo tree --depth 2
gv Lapius7 repos --sort stars
```

ホストを省略すると GitHub として扱います。未知のホストは API で種類を判定します。`--site gitlab` のように、種類を指定することもできます。

<details>
<summary>サブコマンドとオプション</summary>

リポジトリ向け: `stars` `forks` `issues` `prs` `commits` `releases` `languages` `contributors` `readme` `tree` `branches` `tags`

ユーザー向け: `repos` `stars`（star したリポジトリ） `followers` `following` など。一覧は `gv --help` で確認できます。

| オプション | 内容 |
|---|---|
| `--json`, `-j` | 正規化したデータを JSON で出力 |
| `--no-color` | 色を付けない（パイプ時や `NO_COLOR` でも自動で無効） |
| `--site`, `-s` | `github` / `gitlab` / `gitea` を指定 |
| `--limit`, `-n` | 表示件数 |
| `--width` | 表示幅（既定は端末幅、最大 110） |
| `--token` | トークンを直接指定 |

</details>

## 対応サイト

| サイト | 状況 |
|---|---|
| GitHub | 対応 |
| GitLab（gitlab.com と任意のホスト、入れ子グループ） | 対応 |
| Codeberg / Gitea / Forgejo | 対応（contributors は非対応。star の履歴に日時は付きません） |
| Bitbucket | 未対応 |

## トークンとレート制限

トークンが無くても動きますが、未認証では API のレート制限が厳しくなります。gv は次の順でトークンを探します。

- GitHub: `GITHUB_TOKEN` → `GH_TOKEN` → `gh auth token`
- GitLab: `GITLAB_TOKEN`
- Gitea 系: `GITEA_TOKEN` / `CODEBERG_TOKEN`

> [!TIP]
> 制限に達したときは、設定すべき環境変数名つきのエラーを表示します。

> [!WARNING]
> `--token` で渡すと、トークンがシェルの履歴とプロセス一覧に残ります。環境変数を使ってください。

## 今後の予定

- Bitbucket への対応

## ライセンス

ライセンスファイルはまだありません。追加されるまで、著作権は作者に帰属します。
