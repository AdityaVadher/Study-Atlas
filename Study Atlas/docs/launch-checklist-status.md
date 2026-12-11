# Study Atlas Launch Checklist Status

Updated: 2026-05-11

## Done In Code

- Security headers are configured through the app response layer.
- Session cookies use secure server-side handling.
- Supabase authentication is connected.
- Sentry error capture is wired into app error boundaries.
- Sentry source maps upload during production builds.
- Privacy Policy, Terms, cookie consent, and Accessibility pages exist.
- Optional analytics are blocked until cookie consent is accepted.
- `robots.txt`, `sitemap.xml`, Open Graph image, app icons, and web manifest exist.
- Web Vitals warning capture is wired to Sentry after optional consent.
- Vercel Analytics page views and product events are wired after optional consent.
- A first-version account deletion request flow is available from the Account page and logs requests in Supabase.

## Product Events Currently Tracked

- `navigation_click`
- `global_search`
- `theme_changed`
- `auth_action_completed`
- `auth_action_failed`
- `profile_updated`
- `profile_update_failed`

## Still Needs External Setup

- Turn on Vercel Analytics for the production project if it is not already enabled in Vercel.
- Add UptimeRobot or Better Uptime monitor for `https://studyatlas.online`.
- Run a Supabase backup restore drill and document the restore result.
- Submit `https://studyatlas.online/sitemap.xml` to Google Search Console.
- Submit `https://studyatlas.online/sitemap.xml` to Bing Webmaster Tools.
- Test sign-up, login, password reset, and email delivery on real mobile devices and multiple browsers.

## Suggested Next Bundle

1. Add uptime monitoring.
2. Add Google Search Console and Bing Webmaster Tools verification.
3. Run and document the Supabase restore drill.
4. Replace the first-version deletion request log with an admin review and fulfillment workflow.
