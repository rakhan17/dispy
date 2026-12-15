# Dispy

Dispy is a Chrome Manifest V3 side-panel dashboard for inspecting Discord profile information and media that Discord has rendered in the active web tab.

## Version 2.2.0

- Overview of discovered accounts, excluding the signed-in account when its ID is available.
- Search within discovered display names and usernames.
- Shared profile layout for discovered users and My Profile.
- Profile presentation for visible avatar, banner, banner/background colors, bio, custom status, badges, avatar decorations, profile effects, avatar frames, nameplates, wishlist items, activity, and visible friendship state.
- Friend view based on entries currently rendered in Discord's Friends page.
- Server view based on server entries currently rendered in the Discord sidebar.
- Find view for already-discovered accounts and direct navigation by Discord User ID.
- Elements view for visible Discord CDN images, GIFs, videos, SVGs, and linked attachments such as PDFs or office documents.
- Download controls preserve common media file extensions.
- Color chips copy their displayed hex value to the clipboard.
- Local discovery snapshots are stored in `chrome.storage.local`.

## Install

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Enable Developer mode.
4. Click **Load unpacked** and select the Dispy folder.
5. Open Discord Web at `https://discord.com/app`.
6. Click the Dispy extension icon to open the side panel.
7. After updating an existing installation, click **Reload** on the Dispy card in `chrome://extensions`, then refresh the Discord tab.

## Important limitations

- Discovery is limited to users and media Discord has already rendered in the active page. Dispy does not crawl every member of every server in the background.
- Find by username searches the local discovered list. A global username-to-account lookup is not provided; direct navigation is available when a Discord User ID is known.
- Friend and server lists are limited to entries currently rendered by Discord. This version does not provide bulk leave-server automation, full server member enumeration, or complete role/member analytics.
- Add Friend is only attempted when Discord exposes its native Add Friend control on the open profile. Discord may hide or disable that control depending on account relationship and privacy settings.
- Profile fields, Nitro indicators, decorations, effects, frames, nameplates, badges, wishlist entries, activities, and banner metadata depend on what Discord exposes in the active DOM. Missing fields are not proof that the account does not have the feature.
- Shop destinations, badge tenure/statistics, mutual friends/servers, full game collection boards, and full profile style catalog detection are not guaranteed in this version.
- The Elements view only offers media that is currently loaded and visible through supported Discord CDN hosts. It cannot retrieve hidden/private files or content that has not been loaded.
- Dispy does not read, export, or store Discord authentication cookies or session tokens, and does not use private Discord APIs.

## Project

- Name: **Dispy**
- Version: **2.2.0**
- Platform: Chrome / Chromium-based browsers
