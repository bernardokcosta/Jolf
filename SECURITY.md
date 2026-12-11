# Security Policy

## Supported Versions

Security fixes are released on the latest `0.x` line of Jolf (current development version).

| Version | Supported |
| ------- | --------- |
| `0.x`   | Yes       |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via GitHub Security Advisories:

- https://github.com/bernardokcosta/Jolf/security/advisories/new

Please include:

- A clear description of the vulnerability and its impact
- Steps to reproduce or a minimal proof of concept
- Affected version(s) and deployment mode (Veyvox plugin vs. GitHub Pages standalone)

We will acknowledge your report as soon as possible and coordinate a fix and disclosure timeline.

## Security Model Notes

- **Veyvox Plugin Mode:** Shot resolution is authoritative: the client sends only
  `{angleRad, power}` and the server simulates the outcome with the shared
  deterministic engine, validating turn, revision, and ranges. The web client runs
  inside an opaque-origin `<iframe sandbox="allow-scripts">` with no access to Veyvox
  cookies, JWT tokens, or host `localStorage`. Release bundles are verified against
  their SHA-256 digest in `manifest.json` before extraction.
- **Standalone (GitHub Pages) Mode:** Solo play against a local bot. The whole match
  runs in your browser tab; nothing is sent to any server. It is a local game, not a
  trust boundary — do not treat the standalone score as authoritative for anything.
