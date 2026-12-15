# Dispy

Dispy is a focused workspace for exploring Discord profiles, friends, servers and visible media.

## Repository structure

- `apps/web` — React + Vite website deployed to Vercel.
- Root extension files — Chrome Manifest V3 browser extension. Keep these files separate from the website build.

## Website development

```bash
npm install
npm run dev
```

Build the website:

```bash
npm run build
```

Vercel uses the root `vercel.json` configuration and publishes `apps/web/dist`.

## Website routes

- `/` — Product landing page
- `/login` — Discord connection introduction
- `/docs` — Getting started and feature documentation
- `/download` — Extension download and installation
- `/support` — Support and issue reporting
- `/terms` — Terms of Service
- `/privacy` — Privacy Policy

## Extension

The Chrome extension remains in the repository root. The website build does not bundle extension source files into its output.

## Important

The website UI and routes are the first foundation phase. Discord OAuth callback, secure server-side sessions, consent recording and production authentication require a separate backend phase. No Discord Client Secret or other secret is required to build the website.
