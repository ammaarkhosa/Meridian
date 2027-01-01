# Reporting a security issue

Use [GitHub private vulnerability reporting](https://github.com/ammaarkhosa/Meridian/security/advisories/new) for a security issue on the current `main` branch. Include the commit, affected workflow, roles involved, observed behavior and expected behavior. Reproduce with synthetic records in a local test workspace.

Keep credentials, cookies, session URLs, database exports, personal details and customer records out of reports, issues and screenshots. If you exposed a secret, revoke it at the provider and review its use before trying to remove the published copy.

## Running Meridian safely

- Use separate credentials and databases for development, previews and production. Set a unique Better Auth secret for each environment.
- Keep database URLs, service keys and signing material outside Git. Only the public application origin belongs in a client-visible variable.
- Review access by workspace role and project assignment. Treat role checks in the domain services as authoritative.
- Leave the optional OpenAI key unset for local summaries. Review data sharing and retention before enabling any external provider.
- When running multiple instances, use shared enforcement for traffic limits and operations that must be idempotent. The included in-memory guards act per process.

See the [architecture map](docs/route-map.md) and [deployment checklist](LAUNCH_CHECKLIST.md) for permissions, operational limits and release checks.
