# Dispy

Dispy is a Chrome Manifest V3 side-panel dashboard for discovering and inspecting Discord profiles rendered in the active Discord web tab.

## Version 2.0
- Overview dashboard with automatically discovered users from the active page.
- Search/filter users already loaded in the current Discord view.
- Open a detected user and inspect visible profile information, avatar, banner, visible badges/assets, and activity text.
- Save profiles persistently with `chrome.storage.local`.
- The saved list survives browser restarts and Discord page refreshes on the same Chrome profile.
- Runs locally in the browser side panel.

## Install
1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Enable Developer mode.
4. Click **Load unpacked** and select the Dispy folder.
5. Open Discord Web at `https://discord.com/app`.
6. Click the Dispy extension icon to open the side panel.

After updating an existing installation, click **Reload** on the Dispy card in `chrome://extensions`, then refresh the Discord tab.

## Important limitations
- Automatic discovery is limited to users Discord has already rendered in the active page. It does not crawl every member of every server in the background.
- Username search filters the users currently detected/rendered in that page. It is not a global Discord username lookup service.
- Detailed profile fields depend on what Discord renders after a profile is opened. Some profile decorations, effects, badges, activities, and assets may not be present in the DOM and therefore may not be detected.
- Saved profile records are local snapshots. They are not a live copy of Discord's private account database.
- Dispy does not read, export, or store Discord authentication cookies or session tokens.

## Project
- Name: **Dispy**
- Version: **2.0.0**
- Platform: Chrome / Chromium-based browsers
