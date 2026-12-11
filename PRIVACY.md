# Privacy Policy

Jolf is a free, open-source game with no advertising, analytics, telemetry, or third-party trackers.

## 1. Self-Hosted Veyvox Plugin Mode

When played inside a [Veyvox](https://github.com/bernardokcosta/veyvox) instance:

- **No data is sent to the Jolf authors.** All gameplay traffic stays between your browser and the Veyvox server you are connected to.
- **Ephemeral matches:** Active rooms, ball positions, and turn state exist only in the Veyvox server's memory and are discarded when a room ends.
- **Space XP & Ranking:** Completed rounds store non-sensitive placement summaries (`roundId`, `spaceId`, `channelId`, placement, score in strokes, XP, wins, completed rounds, outcome, scoring version, and finish timestamp) in the Veyvox instance's local database. Deleting your Veyvox account erases your personal game statistics and participant rows.
- **No local storage:** The game client does not persist preferences or profiles in your browser.

## 2. Standalone Web Mode (GitHub Pages)

When played standalone at `https://bernardokcosta.github.io/Jolf/`:

- **No accounts, database, or server storage:** Solo matches against a local bot run entirely in your browser tab. No match history, rankings, or personal profiles are collected or stored anywhere.
- **No peer connections:** Unlike P2P games, the standalone mode makes no WebRTC connections; the only network traffic is downloading the static site and its assets.
- **Static hosting:** The standalone site is served via GitHub Pages, which is subject to [GitHub's Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).
