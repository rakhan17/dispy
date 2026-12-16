# Dispy Element

A Chromium Manifest V3 side-panel extension for discovering and downloading media and file assets exposed to the current page.

## Features
- Detects image, SVG, audio, video, PDF, font, archive and other common file resources.
- Scans DOM media elements, links, srcset, inline styles, accessible CSS rules, SVG image references and dynamically inserted elements.
- Observes resource timing and network response headers to find assets that are not directly visible in the DOM.
- Live side-panel results, search, type filters, and per-item or bulk downloads.
- Uses the browser's download manager; authenticated resources work only when the browser is authorized to retrieve them.

## Install locally
1. Open `chrome://extensions` or `edge://extensions`.
2. Enable Developer mode.
3. Choose **Load unpacked** and select this repository folder.

## Scope and limitations
Dispy Element discovers resources the browser exposes to the extension. It does not bypass DRM, encryption, paywalls, access controls, signed-URL expiry, or server-side restrictions. Cross-origin stylesheets may hide their CSS rules; browser network observation can still reveal many loaded resources, but not every server response exposes a useful filename or MIME type. DRM-protected media, encrypted segments, canvas-only renderings, and content never delivered to the browser cannot be reconstructed by a normal extension.

## Permissions
- `downloads`: save selected assets.
- `webRequest` + `<all_urls>`: observe response metadata for assets.
- `tabs`: associate discoveries with the active tab.
- `storage`: reserved for future scan preferences.
