# Changelog

All notable changes to this project are documented in this file.
This file is maintained by [release-please](https://github.com/googleapis/release-please)
from [Conventional Commits](https://www.conventionalcommits.org/).

## [0.4.0](https://github.com/ssojet/ssojet-hono/compare/v0.3.1...v0.4.0) (2026-12-17)


### Features

* add logout.trustedOrigins for POST logout from another origin ([69dfe0f](https://github.com/ssojet/ssojet-hono/commit/69dfe0f09c547b88d452ca9868ae8328ab280c8a))
* add same-origin POST /auth/logout and logout.allowGet option ([06badce](https://github.com/ssojet/ssojet-hono/commit/06badce51f8d0a9320b7aaf5b5d496b6f34809d1))
* POST /auth/logout with an origin check; GET unchanged by default ([c5610fb](https://github.com/ssojet/ssojet-hono/commit/c5610fb76e2c5daea31e14f4dfe4b556329e626d))


### Bug Fixes

* keep legacy POST logout while GET is allowed ([9e1b75b](https://github.com/ssojet/ssojet-hono/commit/9e1b75b8af860c22638dd62b1b35b06ae0258f9c))
* make the GET logout deprecation warning opt-in ([4691e98](https://github.com/ssojet/ssojet-hono/commit/4691e98bfa056c116521a2403cb0de41cd06d09b))

## [0.3.1](https://github.com/ssojet/ssojet-hono/compare/v0.3.0...v0.3.1) (2026-12-15)


### Bug Fixes

* **deps:** require @ssojet/server-js 0.3.0 ([8c808cf](https://github.com/ssojet/ssojet-hono/commit/8c808cfda484e206db285188684e636f3210b7c6))
* **deps:** require @ssojet/server-js 0.3.0 ([c418d07](https://github.com/ssojet/ssojet-hono/commit/c418d0756c6d3321def128a5acd0de7dd59f052f))

## [0.3.0](https://github.com/ssojet/ssojet-hono/compare/v0.2.0...v0.3.0) (2026-12-15)


### Features

* add GET /auth/session and forward connection_id on login ([52c4c24](https://github.com/ssojet/ssojet-hono/commit/52c4c2474072e707df9f4b5d760fe89089e438cd))
* add GET /auth/session and forward connection_id on login ([6363f73](https://github.com/ssojet/ssojet-hono/commit/6363f7346f79225681ab19de7fc0547c3e911e25))

## [0.2.0](https://github.com/ssojet/ssojet-hono/compare/v0.1.0...v0.2.0) (2026-12-09)


### Features

* ship a CommonJS build next to ESM ([185a1c1](https://github.com/ssojet/ssojet-hono/commit/185a1c14e7d58cac168a08be124f72e0dab7485a))

## 0.1.0 (2026-07-21)

### Features

* Initial release: add SSOJet authentication to a Hono app in five lines. Edge-native.
