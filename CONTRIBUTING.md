# Contributing

Bug reports and pull requests are welcome.

## Issues

Use the issue templates. For a bug, include the `gv --version` output, your OS, the exact command, and the target (repository or user) you ran it against. Remove tokens from any output you paste.

## Pull requests

1. Fork the repository and create a branch.
2. Keep each pull request focused on one change.
3. Run the checks below before you open it.

## Build and test

Requires [Bun](https://bun.sh) and [pnpm](https://pnpm.io).

```sh
pnpm install
bun test
pnpm typecheck
pnpm build   # writes dist/gv
```

Tests use mocked network responses and snapshots (`test/__snapshots__`). If you change the output on purpose, update the snapshots with `bun test -u` and review the diff.
