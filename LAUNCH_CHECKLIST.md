# MERIDIAN — Production & Google Play Launch Checklist

Use this checklist before opening production traffic or submitting the Android Trusted Web Activity (TWA) / Capacitor package to Google Play Console.

---

## 1. GitHub Repository Hygiene

- [ ] Verify the public [Meridian repository](https://github.com/ammaarkhosa/Meridian), the intended branch and its checks before promoting a release.
- [ ] Verify `.env.local` is untracked (`git status --ignored`) and never committed in history.
- [ ] Check GitHub secret scanning, push protection, private reporting and Dependabot alerts. Exclude credentials, local backups, account details and production data from examples and screenshots.

---

## 2. Neon PostgreSQL Dashboard

- [ ] Confirm production branch uses **Connection Pooling** (`-pooler` hostname) for `DATABASE_URL` with `sslmode=require`.
- [ ] Confirm **Direct connection** (non-pooler hostname) is stored in `DATABASE_URL_UNPOOLED` for running `pnpm db:migrate`.
- [ ] Enable **Point-in-Time Restore (PITR)** / automated backups on your production Neon branch.
- [ ] Set compute autoscaling min/max CU appropriate for expected concurrency.

---

## 3. Vercel Project Dashboard

- [ ] Keep preview and production credentials separate. Use disposable preview data and a separate authentication secret. Require approval for untrusted contributions before running builds with secrets.

- [ ] Set all required Production & Preview environment variables in **Project → Settings → Environment Variables**:
  - `DATABASE_URL` _(Neon pooled `-pooler` string)_
  - `DATABASE_URL_UNPOOLED` _(Neon direct string)_
  - `BETTER_AUTH_SECRET` _(unique 32+ char production secret — do not reuse local dev secret)_
  - `BETTER_AUTH_URL` _(e.g. `https://app.yourdomain.com`)_
  - `NEXT_PUBLIC_APP_URL` _(must match `BETTER_AUTH_URL` exactly)_
  - `OPENAI_API_KEY` _(optional — omit to use the built-in deterministic analytics engine)_
  - `OPENAI_MODEL` _(optional — defaults to `gpt-4o-mini`)_
- [ ] Attach your custom production domain (`https://app.yourdomain.com`) and verify HTTPS certificate issuance.
- [ ] When launching publicly (and for Google Play TWA verification), ensure **Deployment Protection** does NOT block your custom production domain (keep Vercel Authentication enabled for Preview URLs only).
- [ ] Verify `GET https://<prod-domain>/api/health` returns HTTP `200` with `database.ok: true` and `authSchema.ok: true`.
- [ ] Verify HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`) on production responses.

---

## 4. Google Play Console (TWA / Capacitor / WebView)

- [ ] Replace the placeholder `package_name` and `sha256_cert_fingerprints` in [`public/.well-known/assetlinks.json`](./public/.well-known/assetlinks.json) with your **Play App Signing SHA-256 certificate fingerprint** (found in _Play Console → Release → Setup → App signing_).
- [ ] Deploy and confirm `https://<prod-domain>/.well-known/assetlinks.json` returns HTTP `200` with `Content-Type: application/json` (no redirects, no auth gate).
- [ ] Confirm `https://<prod-domain>/manifest.webmanifest` and all icons under `/icons/icon-192.png`, `/icons/icon-512.png`, and `/icons/icon-maskable-512.png` load cleanly over HTTPS.
- [ ] In **Play Console → App Content → Privacy Policy**, set the Privacy Policy URL to:
      `https://<prod-domain>/privacy-policy`
- [ ] In **Play Console → App Content → Data Safety**:
  - Declare collected data types accurately (Name, Email, User IDs, User-generated project/document/time content; encrypted in transit; not sold; no ads).
  - Under **Account deletion**, provide the web deletion instructions URL:
    `https://<prod-domain>/privacy-policy#account-deletion`
  - Confirm the in-app **Delete account** flow (`/w/<slug>/settings/profile` → `POST /api/account/delete`) works end-to-end with your test reviewer credentials.
- [ ] Test the signed `.aab` via Play Console **Internal Testing** track on a physical Android device (verify full-screen TWA bar hides automatically once `assetlinks.json` is verified, bottom navigation sits cleanly above Android gesture bar, and cookies persist across app restarts).
