# Nerdz Metro

A template for [NERDZ](https://github.com/nerdzeu/nerdz.eu) in the flat, square style of the
Windows 8 "Metro" design: a dark navigation bar, tiles, light Segoe UI type and one accent colour.
It is responsive: one column on phones, three on wide screens.

Version 3 brings the 2014 template up to date with the nerdz.eu of today. It keeps every hook
the core and the shared JavaScript depend on (ids, classes, `data-*` attributes), the same ones
as [nerdz-template-minimal](https://github.com/nerdzeu/nerdz-template-minimal) and
[nerdz-template-black](https://github.com/nerdzeu/nerdz-template-black), so it works with an
unmodified nerdz.eu.

## Install

The template lives in `tpl/<number>/` of nerdz.eu (for example as the `tpl/2` submodule). Once
it is there, users pick it in *Settings → Themes*.

## Appearance

Chosen in *Settings → Themes* or in the menu under the user's name in the navigation bar, and
stored with the user's template variables (`N.tplVars`), so they follow the user from browser to
browser; a copy in `localStorage` applies them before the page is drawn:

| Setting | Values |
| --- | --- |
| theme | `dark` (default), `light`, `black`, `pure` (light, with the bar in the accent colour) |
| accent | `cyan` (default), `cobalt`, `teal`, `emerald`, `lime`, `amber`, `orange`, `red`, `magenta`, `violet`, `steel` |
| fixed navigation bar | the bar stays on top while scrolling (always, on phones) |
| compact mode | about 20% less padding, margin and gap (the `--sp` CSS variable) |
| browser notifications | system notifications, with Web Push when the server has it |

The settings of Metro 2.x saved in a browser (`metro-options`) are taken over once.

Each accent has a vivid colour for fills and borders and two shades for text, one for the dark
themes and one for the light ones, so that every text keeps a contrast of at least 4.5:1.

## Layout

| Path | What |
| --- | --- |
| `base/` | pages named like the PHP script that renders them (`base/faq.html` for `/faq.php`) plus header and footer |
| `home/`, `profile/`, `project/` | layouts, post lists and comments of those pages |
| `pm/`, `preferences/`, `search/` | private messages, settings fragments loaded over AJAX, search |
| `application/`, `oauth2/` | OAuth2 applications and the consent page |
| `common/` | pieces included by other templates (composer, login form, side links) |
| `css/metro.css` | the whole stylesheet: design tokens (themes, accents) at the top, responsive rules at the end |
| `js/metro.js` | appearance, user menu, mobile drawer and toggles, counters, browser notifications |
| `js/*.js` | page scripts shared with Minimal and Black |
| `langs/` | template strings (`json/default.json`) and the long pages (information, formatting guide, reset email) |
| `template.values` | which CSS and JS each page loads (JSON with comments) |

## Checks

The CI runs `ci/check.sh`, and so can you:

```sh
npm ci
ci/check.sh          # everything (Docker and Chrome or Chromium needed)
ci/check.sh lint     # only stylelint, eslint and the template.values check
ci/check.sh site     # only the stack, render, PHP log and HTML checks
```

`ci/check.sh` runs, failing on the first problem:

1. **stylelint** on the CSS and **eslint** on the JavaScript (the vendored jQuery plugins are skipped);
2. a **template.values** check: it parses, every file it names exists, every string the JS
   reads is listed;
3. a throwaway **stack** (`ci/stack.sh`): nerdz.eu cloned from GitHub, dependencies from
   its `composer.lock`, the schema from nerdzeu/docker plus `ci/seed.sql`, PHP in the production
   image behind Caddy for TLS. The template is served as template 1 to the test user and as
   template 0 to guests;
4. **render** (`ci/render.mjs`): every page, as a guest and as the test user, at 1440px and 360px.
   It fails on HTTP errors, JavaScript or console errors, horizontal overflow and broken
   interactions (comments, notifications, mobile drawer, PMs, settings tabs, user menu, theme
   and accent tiles, and that the server stores them);
5. the **PHP error log** must stay empty: no error, warning or deprecation (a missing template,
   variable or language string ends up there);
6. **html-validate** on the HTML the server sent, including the fragments loaded over AJAX;
7. **Lighthouse** (`ci/lighthouserc.cjs`): performance at least 90, accessibility and best
   practices 100, CLS at most 0.1; SEO 100 on guest pages and 90 on logged-in ones.

Screenshots, the validated HTML and the Lighthouse reports end up in `.ci-out/`.

Useful settings: `NERDZ_SRC=/path/to/nerdz.eu` tests against a local checkout instead of a
clone, `NERDZ_REF` picks the branch to clone, `KEEP_STACK=1` leaves the stack running
(then `ci/stack.sh down`). The stack listens on ports 55432, 58080 and 58443; see the top of
`ci/stack.sh` to change them. On Apple Silicon, pull the PHP image for amd64 first:
`docker pull --platform linux/amd64 nerdzeu/docker-php:1.3.0`.

## From 2.x

Version 3 replaces the code that no longer matched the core:

- the template files the core draws today are all there (`base/login`, `base/information`,
  `base/formatting`, `base/verify`, `base/unsubscribe`, `base/reset-token`, `profile/media`,
  `preferences/applications`, `application/create`, `oauth2/authorize`, ...), with the variables
  and the language strings the core gives them; the ones it dropped (`base/bbcode`, `base/splash`,
  `project/list`, BBCode, FAQ and terms pages) are gone;
- the JavaScript is the one shared with Minimal and Black (Markdown editor, uploads, mentions,
  notifications, revisions, ...) plus `js/metro.js`; Metro UI CSS 2.0, its JavaScript and
  jQuery UI 1.9.0 (with known XSS vulnerabilities) are no longer loaded, nor are the web fonts
  from Google;
- the icons are inline SVG instead of an icon font (fonts from the static host were blocked by
  CORS);
- the dark, light, black and pure themes and the accent colours are back, as tokens of
  `css/metro.css`, and are stored on the server.

## License

AGPL-3.0, like NERDZ: see `LICENSE`.
