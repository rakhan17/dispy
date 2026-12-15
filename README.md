# Dispy Quest

A Chromium Manifest V3 extension that adds a dedicated Chrome Side Panel for Discord Quest detection, sequential queue processing, and live progress tracking.

## Features
- Quest list and task-type labels
- Push All Quests queue
- Sequential processing with per-quest progress
- Stop control
- Chrome Side Panel interface
- Local browser execution; no Dispy account, bot, or external backend required

## Install
1. Download the latest `dispy-quest.zip` from GitHub Releases.
2. Extract it.
3. Open `chrome://extensions` or `edge://extensions`.
4. Enable Developer mode.
5. Choose **Load unpacked** and select the extracted folder.

## Use
1. Sign in to Discord Web.
2. Open `https://discord.com/quest-home` and enroll in eligible Quests.
3. Open Dispy from the browser toolbar.
4. Refresh the quest list, then select **Push All Quests**.

## Important
Dispy Quest is an independent, unofficial project and is not affiliated with Discord. Quest automation may violate Discord's Terms and may result in Quest restrictions or account action. Compatibility depends on Discord's changing internal web implementation. Use at your own risk.

The extension only needs access to Discord domains to inspect the active Quest state and communicate with Discord's own web client. It does not use a bot token or a remote Dispy server.
