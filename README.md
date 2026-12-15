# Dispy

Dispy is a focused workspace for exploring Discord profiles, friends, servers and visible media.

## Repository structure

- `apps/web` — React + Vite website deployed to Vercel.
- Root extension files — Chrome Manifest V3 browser extension.
- `.github/workflows/package-extension.yml` — builds an extension-only ZIP for tagged releases.

## Website development

```bash
npm install
npm run dev
```

Build the website:

```bash
npm run build
```

Vercel publishes `apps/web/dist` using the root `vercel.json` configuration.

## Browser extension

[![Download Dispy Extension](https://img.shields.io/badge/Download-Dispy%20Extension-c8ff4d?style=for-the-badge&logo=googlechrome&logoColor=10120c)](https://github.com/rakhan17/dispy/releases/download/nightly/dispy-extension.zip)

The extension lives in the repository root. The website build does not bundle extension source files.

### Install from a release

1. Download `dispy-extension.zip` from the [latest GitHub release](https://github.com/rakhan17/dispy/releases/tag/nightly).
2. Extract the ZIP archive.
3. Open `chrome://extensions` or `edge://extensions`.
4. Enable Developer mode.
5. Select **Load unpacked** and choose the extracted folder containing `manifest.json`.

The release ZIP is assembled from an explicit allowlist of extension files. It excludes the website, Vercel configuration, and development workspace files.

### Create a release package

Push a version tag beginning with `v` (for example, `v2.2.1`). GitHub Actions creates `dispy-extension.zip` and attaches it to that GitHub Release. You can also run the workflow manually to create a downloadable Actions artifact.

## Website routes

- `/` — Product landing page
- `/connect` — Discord connection introduction
- `/docs` — Getting started and feature documentation
- `/download` — Extension download and installation
- `/support` — Support and issue reporting
- `/terms-of-service` — Terms of Service
- `/privacy-policy` — Privacy Policy

## Authentication status

Discord OAuth callback, secure server-side sessions, and server-side consent recording are not implemented yet. The Connect with Discord action remains disabled until the secure server-side OAuth callback and session handling are implemented. No Discord Client Secret or other secret is needed to build the website or package the extension.

## Project status

Dispy is an independent project and is not affiliated with Discord. Features depend on information Discord exposes in supported views; the extension does not promise access to hidden or private data.
