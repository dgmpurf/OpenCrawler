# Release tagging

Use local tags to mark stable crawler milestones or public adapter checkpoints after validation passes.

Recommended tag shapes:

- `crawler-phase-XX-short-name-v1`
- `public-adapter-<adapter_id>-v1`
- `crawler-public-adapters-audit-v1`

Example:

```bash
git tag -a crawler-phase-27-public-adapter-workflow-v1 -m "Crawler Phase 27 public adapter maintenance workflow"
git push origin crawler-phase-27-public-adapter-workflow-v1
```

Avoid pushing every local tag unless that is intentional:

```bash
# Avoid this for routine adapter work unless you mean to publish every local tag.
git push --tags
```

Recommended sequence:

1. Run local validation.
2. Confirm GitHub Actions workflow files were not restored.
3. Commit the intended changes.
4. Create one annotated tag.
5. Push that single tag.

Tagging does not enable real platform crawling. High-risk platform real modes remain blocked unless a separate readiness review explicitly changes them.
