# Contributing to Meridian

Set up a development database using the [README](README.md). Create a branch from `main` and keep changes focused on one workflow.

1. Run `pnpm check`, `pnpm test`, `pnpm db:check` and `pnpm build` before submitting changes.
2. For UI changes, exercise keyboard navigation, reduced motion and a narrow screen. Check loading, empty, partial data and retry behavior. Use the browser suite only with disposable data.
3. For data changes, check role and workspace boundaries and include regression coverage. Review generated migrations before applying them.
4. In the pull request, describe the behavior, checks run and any limitations. Use fictional data for screenshots and examples.

Keep all secrets, database exports and personal details out of commits. Report security issues through the [private channel](SECURITY.md).
