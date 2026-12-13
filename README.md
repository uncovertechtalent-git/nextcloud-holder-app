# Holder for Nextcloud

A Nextcloud app that keeps every Nextcloud app open in one browser tab. Each app runs in its own panel
(an iframe of the same server), created on first use and kept alive. Switch from Deck to Mail and back,
and the open board, the selected card and the half-written draft are where you left them.

The browser sibling of [Nextcloud Holder for macOS](https://github.com/uncovertechtalent-git/nextcloud-holder),
which does the same in a native window.

**Status: prototype.** It runs on one Nextcloud 35 server. Some apps may not behave inside a panel.

## How it works

| Piece | Behaviour |
|---|---|
| Panels | One iframe per app in the Nextcloud app menu (read from `/ocs/v2.php/core/navigation/apps`). Panels in the back stay laid out (`visibility: hidden`), so scroll positions, uploads and calls keep going. |
| Routing | A click on a link to another app, in the outer page's menus or inside a panel, brings that app's panel to the front. A link to the app's root only shows the panel; a deep link loads in that panel. If page script moves a panel to another app, the page is handed to the right panel and the first one steps back. |
| Chrome | Inside a panel, the Nextcloud header and the [Custom menu](https://apps.nextcloud.com/apps/side_menu) side bar are hidden; the outer page shows them once. Pin the Custom menu open with `occ config:app:set side_menu always-displayed --value=1` to use it as the rail. |
| Outside links | Links to other sites inside a panel open in a new browser tab. |
| Session | The panels use the normal Nextcloud session. If it ends, the holder sends the whole tab to the login page and returns to the same app afterwards. |
| Address | The address bar shows `#<app id>`; a reload reopens that app. |
| Calls | Each panel's iframe allows camera, microphone, screen sharing and fullscreen, for Talk. |

It needs no build step: plain PHP and JavaScript.

## Install (manual, until an App Store release)

```bash
cd /path/to/nextcloud/custom_apps
git clone https://github.com/uncovertechtalent-git/nextcloud-holder-app holder
occ app:enable holder                    # or: occ app:enable holder --groups=admin
```

Open **Holder** from the app menu.

## Requires

Nextcloud 30 to 35. The server must allow same-origin framing (`X-Frame-Options: SAMEORIGIN` and
`frame-ancestors 'self'`, the Nextcloud defaults).

## Repository rules

The ruleset for `main` is kept as code in [`.github/rulesets/main.json`](.github/rulesets/main.json):
pull requests only, one approval after the last push, squash merges, and the CI job `lint and package`
green on the current head.

## License

MIT
