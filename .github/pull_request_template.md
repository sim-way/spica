## Related Issue

Every PR must be linked to a tracked issue before merging. Use an auto-closing
keyword, or select the autonomous-maintenance exception:

- `Closes #<ID>` or `Fixes #<ID>`
- `None (autonomous maintenance)`

## Description

Summarize the changes, motivation, and relevant context.

## Type of Change

- [ ] Bug fix
- [ ] New feature or projection lens
- [ ] Breaking change
- [ ] Documentation update
- [ ] Chore / maintenance

## Pre-flight Verification

- [ ] Related issue is linked above, or this is autonomous maintenance
- [ ] I have reviewed my changes
- [ ] `pnpm test` passes across the workspace
- [ ] `pnpm typecheck` passes with zero errors
- [ ] Documentation / README is updated if a public API changed
