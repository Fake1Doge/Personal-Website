# Orbital Drift — Fake1Doge

A zero-build personal portfolio built with vanilla ES modules, CSS telemetry glass, and Three.js (`r170` via CDN import map). Scrolling pilots an orbital probe from docking departure through a relay corridor and asteroid belt toward a planetary sunrise.

**Live site:** <https://fake1doge.github.io/Personal-Website/>

## Waypoints

| Code | Label | Scroll | Altitude | Velocity | View |
| :--- | :--- | ---: | ---: | ---: | :--- |
| `00` | Orbit | `0%` | `408.2 km` | `7.66 km/s` | Pure orbital vista at the docking station |
| `01` | Identity | `31%` | `424.8 km` | `7.65 km/s` | Bio, live `UTC+8` clock, GitHub stats, focus areas |
| `02` | Repos | `64%` | `448.6 km` | `7.63 km/s` | Live searchable/filterable GitHub repository feed |
| `03` | Comms | `97%` | `472.0 km` | `7.61 km/s` | Planetary sunrise finale, links, and Return to Dock |

Scroll pauses gently settle to the nearest waypoint within capture radius (immediately canceled on wheel, touch, pointer, or key input). Keyboard shortcuts: `ArrowDown` / `PageDown`, `ArrowUp` / `PageUp`, `Home`, `End`, and `H` to toggle UI visibility.

## Local Preview

ES modules require HTTP rather than `file://`:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Customizing `js/config.js`

All personal copy, links, and repository rules live in `js/config.js`:

- **Profile & clock**: `displayName`, `role`, `timezone`, `timezoneLabel`, `statusText`, `aboutParagraphs`, and `focusItems`.
- **Repositories**:
  - `featuredNames`: pin specific repositories to the top (e.g., `["agy-quota-tray"]`).
  - `hiddenNames`: hide repositories by name (case-insensitive).
  - `excludeForks` / `excludeArchived`: toggle fork and archived filtering.
  - `cacheMinutes`: `localStorage` cache lifetime (default `10`) before re-fetching the live GitHub REST API.
- **Comms & Email**: uncomment the example entry in `comms` to enable Email or add socials:

```js
{ label: "EMAIL", value: "you@example.com", href: "mailto:you@example.com", copyValue: "you@example.com" }
```

Entries with `copyValue` get one-click clipboard copy with confirmation toast feedback (supporting both `mailto:` links and link-less copy rows).

## GitHub Feed & Loop-Free Snapshot Workflow

`js/github.js` loads repositories in three tiers:
1. `localStorage` cache (10 minutes)
2. Live GitHub REST API (`users/<user>/repos` + `users/<user>`)
3. Offline fallback snapshot at `data/repos.json`

`.github/workflows/update-repos.yml` refreshes `data/repos.json` every 12 hours (`0 */12 * * *`), on manual `workflow_dispatch`, and on edits to the workflow file. When comparing the new snapshot against the previous `data/repos.json`, it **strips `pushed_at` and `updated_at` for this repository itself** (and sorts the comparison array by name), preventing bot snapshot commits from triggering an infinite commit loop every 12 hours.

## Deploying to GitHub Pages

1. Push the repository to the `main` branch on GitHub.
2. Open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. Ensure **Settings → Actions → General → Workflow permissions** allows **Read and write permissions** so `update-repos.yml` can push snapshot updates.

Two workflows automate hosting and snapshots:

- `.github/workflows/deploy-pages.yml`: deploys the static site to GitHub Pages on pushes to `main`, manual `workflow_dispatch`, and reusable `workflow_call` triggers.
- `.github/workflows/update-repos.yml`: refreshes `data/repos.json` every 12 hours (skipping self-repo timestamp loops), commits with `[skip ci]` only when real repo data changes, and calls `deploy-pages.yml` conditionally so Pages redeploys only after a real update.
