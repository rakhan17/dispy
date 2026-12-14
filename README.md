# Dispy

**Dispy** is a lightweight Chrome Manifest V3 side-panel extension for inspecting profile information that Discord has already rendered in the active tab.

## Features
- Opens as a real Chrome side panel, not an overlay inside Discord.
- Reads the currently visible account panel and a profile currently open in Discord.
- Shows visible avatar/banner assets and downloads them directly from Discord's CDN.
- Searches user-name elements already rendered in the current Discord page.
- Keeps search input inside the side panel, so typing does not go into Discord chat.

## Install (Chrome)
1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the Dispy folder.
5. Open `https://discord.com/app` and refresh the page once.
6. Click the Dispy extension icon. It opens in Chrome's side panel.

## Notes and limitations
- Search is limited to user elements already loaded in the active Discord page. It is not a global Discord user directory.
- Dispy does not use Discord private APIs, session tokens, or hidden endpoints.
- Private activity, hidden wishlist data, and profile inventory that Discord has not exposed to the current page cannot be retrieved.
- Discord changes its DOM frequently. If account/profile detection stops working after a Discord update, selectors in `content.js` may need adjustment.

## Project
- Extension name: **Dispy**
- Version: 1.0.0
- Platform: Chrome / Chromium-based browsers
