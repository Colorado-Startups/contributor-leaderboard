# Contributing

Thank you for helping keep the Colorado Contributor Leaderboard accurate and transparent.

## Contribution rules

| Rule | Detail |
| --- | --- |
| Region opt-in | Add your GitHub handle and one of the seven official region slugs in `data/regions.yaml` to credit public activity in Region Games. |
| No private data | Never commit email addresses, private repository data, or key values. |
| Equal deletion weight | Deletions count equally with additions (`abs(additions) + abs(deletions)`). |
| Commit sign-off | Sign off every commit with `git commit -s` for the DCO check. |
| Agent disclosure | Disclose AI agent assistance in the pull request description. |

## Local checks

```sh
npx tsc --noEmit
node tools/checks.ts --self-test
node tools/checks.ts
node scripts/validate_and_build.ts --self-test
node scripts/validate_and_build.ts --check
node --test scripts/test_contributors.ts mcp/test-stdio.ts worker/test/worker.test.ts
```

Run `node scripts/validate_and_build.ts` to regenerate `dist/` after updating `data/contributors.json`, `data/regions.yaml`, or `rubric/tracks.json`.
