# @nera-static/plugin-page-pagination

[![Test](https://github.com/seebaermichi/nera-plugin-page-pagination/actions/workflows/test.yml/badge.svg)](https://github.com/seebaermichi/nera-plugin-page-pagination/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/@nera-static/plugin-page-pagination)](https://www.npmjs.com/package/@nera-static/plugin-page-pagination)

A plugin for the [Nera](https://github.com/seebaermichi/nera) static site generator that links each page to the previous and the next page of its directory. It ships a Pug template that renders the two links. Made for documentation, tutorials, blog posts and any other content read in sequence.

📖 **Documentation:** [nera.js.org](https://nera.js.org)

## ✨ Features

-   A previous and a next link on every page, between the pages of the same directory
-   The order from an optional `pagination_order` in the frontmatter, else from the pages' dates
-   The frontmatter key for the order can be renamed
-   The same order on every machine: it depends neither on the time zone nor on the language of the machine that builds, nor on the order files are read from disk (as long as a directory does not mix numbers and text as `pagination_order`)
-   Pages without a `layout`, which Nera never writes, are left out
-   The data in every template as `meta.pagePagination`
-   A ready-made Pug template with a named `<nav>`
-   A date that cannot be read prints a warning; the build goes on
-   Static output, no script in the browser

## 🚀 Installation

```bash
nera add page-pagination
```

`nera add` installs the package, copies `config/page-pagination.yaml` into your site when it has none, and publishes the template (see [Template Publishing](#️-template-publishing)). By hand:

```bash
npm install @nera-static/plugin-page-pagination
npx nera-page-pagination
```

Nera detects the plugin and applies it during `nera build`. The config file is optional: without it the default under [Configuration](#️-configuration) applies, and the copied file holds exactly that.

## 🧩 Usage

Include the published template in your layout:

```pug
include /vendor/plugin-page-pagination/page-pagination
```

Every page now links to the page before and the page after it in its directory (see [Generated Output](#-generated-output)). The link text is each page's `title`.

The path with a leading `/` works from every template (Nera v4.3.0 or later). A relative path is relative to the **including file**: from `theme/views/layouts/layout.pug` it is `include ../vendor/plugin-page-pagination/page-pagination`.

To set the order, give the pages a `pagination_order` (see [Order of the pages](#order-of-the-pages)):

```yaml
---
title: Getting Started
pagination_order: 1
---
```

## ⚙️ Configuration

`config/page-pagination.yaml` in your site. The file and its one key are optional.

| Key | Default | Meaning |
|---|---|---|
| `order_property` | `pagination_order` | The frontmatter key that orders the pages of a directory. |

With `order_property: weight` the plugin reads `weight` instead of `pagination_order` from every page.

A key the plugin does not know and an `order_property` that is no text (a number, a list, an empty string) are ignored with a [warning](#️-warnings), and the default applies. To leave the key unset without a warning, remove it or leave its value empty (`order_property:`). The file is looked up in the config folder as Nera passes it to the plugin (`app.folders.config`), `config/` by default, and only there: when a build uses another config folder, a `page-pagination.yaml` in `config/` is not read.

The file the package ships, and `nera add` copies:

```yaml
# Default configuration for @nera-static/plugin-page-pagination.
#
# This file is documentation and a starting point. The plugin reads
# config/page-pagination.yaml from YOUR project root, not from this package:
# copy this file there and edit it. The key is optional; the value below is
# the default.

# Frontmatter key that orders the pages of a directory. Pages that set it
# come first, by its value; the others follow by date.
order_property: pagination_order
```

## Order of the pages

Pages in the same directory are linked in this order:

1.  Pages with a **`pagination_order`** come first, ordered by its value.
2.  Pages without one follow, the **oldest first** (see [Dates](#dates)). Pages with the same `pagination_order` are ordered by date too.
3.  Pages without a date the plugin can read come after the dated ones.
4.  What is still equal is ordered by `href`, so by file name.

The order depends neither on the time zone nor on the language setting of the machine that builds. It is also the same for every order in which the files are read from disk, with one exception: a directory that mixes numbers and text as `pagination_order` (see below).

`pagination_order: 0` is an order and sorts first; only a missing or empty key counts as "none". Mixing is safe: every page with a `pagination_order` comes before every page without one.

`pagination_order` is normally a number. Numbers and numeric text such as `'10'` compare as numbers, so `2` sorts before `10`. When one of two values is no number (`pagination_order: intro`), the two compare as text, which sorts `10` before `2`. **Do not mix the two styles in one directory.** Together they can contradict each other: `9` comes before `10` as numbers, but `10` before `1a` and `1a` before `9` as text. With such values there is no single order, and the links then depend on the order in which the files are read from disk, which can differ between machines. A directory whose values are all numbers, or all text, does not have this problem.

Text values and the `href` compare character by character by their code: digits before capitals, capitals before lowercase letters, `-` before `_`, and letters such as `ü` after `z`. Lowercase letters, digits and hyphens sort as you expect.

Only pages in the same directory are linked:

```
pages/
├── docs/
│   ├── intro.md      ← linked with start.md
│   └── start.md
└── blog/
    └── post.md       ← alone, no links
```

## Dates

The date a page is ordered by is the first of these frontmatter keys that holds a date: `date`, `datePublished`, `published`. A page with none of them is ordered by `createdAt`, which Nera sets itself: from `createdAt` in the frontmatter, else from the time the file was created. That time is the same for every file in a fresh checkout, such as a CI build, so give pages a `date` when their order matters and they have no `pagination_order`.

Write a date as `2026-10-01`, or with a time as `2026-10-01 09:30` or `2026-10-01T09:30:00+02:00`. A time without an offset is read as UTC. Any other form (`1.10.2026`, `October 1, 2026`, `2026/10/01`), a number and a day that does not exist (`2026-02-30` in quotes) are no date: the page is ordered as one without a date, and the build prints a [warning](#️-warnings) when that date would have decided the order. The same goes for an offset without a colon (`+0200`, write `+02:00`), a lowercase `t` or `z`, and a year alone.

`published` is read as a date. If your site uses it as a flag (`published: true`), see [Warnings](#️-warnings).

## Pages without a `layout`

Nera writes a page to `public/` only if its frontmatter has a `layout`. A page without one, and a page without an `href`, is left out of the chain: it is nobody's previous or next page, and its own `meta.pagePagination` holds `false` twice. This matters with [`@nera-static/plugin-stacks`](https://github.com/seebaermichi/nera-plugin-stacks), which recommends stack pages without a `layout`: they do not show up as links that lead nowhere.

## Pages generated by other plugins

Some plugins **create** pages, such as `@nera-static/plugin-tags` with its tag overview pages. Plugins run in the order `start:` → alphabetical → `end:`, so by default this plugin runs before `plugin-tags`, and the pages created later have **no `meta.pagePagination` at all**: not an empty one, no key.

To link those pages too, run this plugin last. In your site's `config/plugin-order.yaml`:

```yaml
plugin-order:
    - end:
          - plugin-page-pagination
```

Each tag overview page then links to the others in `/tags/`. Whether you want that is your call; without the entry those pages render no links.

**Guard your own markup either way.** A missing `meta.pagePagination` is `undefined`, so reading `.previous` off it throws and the whole build fails. The shipped template guards. If you write your own:

```pug
- var pagePagination = (typeof meta !== 'undefined' && meta && meta.pagePagination) || {}

if pagePagination.previous
    a.previous(href=pagePagination.previous.href) #{ pagePagination.previous.name }
```

## 🛠️ Template Publishing

```bash
npx nera-page-pagination
```

copies one file:

```
theme/views/vendor/plugin-page-pagination/page-pagination.pug
```

The destination is **theme-aware**: with a `theme/` folder (what `nera new` scaffolds) it is under `theme/views/`, and on an older site without one it is the root `views/vendor/plugin-page-pagination/`.

Publishing **skips** when `…/vendor/plugin-page-pagination/` already exists, so your edits are never overwritten, and so **upgrading the plugin never updates your published template**. The check is on the folder, not on the file: a template you deleted is not restored, and the command still exits 0. To pull in the current one, discarding your changes to it:

```bash
npx nera-page-pagination --force
```

> **Published before v2.3.1?** That template ends the build on a page without `meta.pagePagination`, and only `--force` replaces it. Published before v2.4.0, your copy has no `aria-label` on its `<nav>`.

## 🎨 Styling

The class names follow BEM:

```css
.page-pagination { }
.page-pagination__link { }
.page-pagination__link--previous { }
.page-pagination__link--next { }
```

These class names are a **public contract**. You style them from your own stylesheet, so renaming one is a breaking change and ships as a major version.

A page without neighbours still gets the `<nav>`, empty. If you give the block a border, padding or margin, hide that case with `.page-pagination:empty`.

## 📊 Generated Output

Every page the plugin sees gets `meta.pagePagination`, always with both keys:

```js
meta.pagePagination = {
    previous: { href: '/docs/intro.html', name: 'Introduction' },
    next: { href: '/docs/advanced.html', name: 'Advanced Topics' },
}
```

`name` is the neighbour's `title`; a page without a title gives a link without text, so give every page one. **A missing neighbour is `false`, not an absent key:** the first page of a directory has `previous: false`, the last one `next: false`. Test for truthiness; `meta.pagePagination.previous !== undefined` is always true.

The shipped template renders (line breaks added for reading):

```html
<!-- a page in the middle -->
<nav class="page-pagination" aria-label="Pagination">
    <a class="page-pagination__link page-pagination__link--previous" href="/docs/page1.html">Page 1</a>
    <a class="page-pagination__link page-pagination__link--next" href="/docs/page3.html">Page 3</a>
</nav>

<!-- the first page: next only; the last page: previous only -->
<nav class="page-pagination" aria-label="Pagination">
    <a class="page-pagination__link page-pagination__link--next" href="/docs/page2.html">Page 2</a>
</nav>

<!-- a page without neighbours, or without meta.pagePagination -->
<nav class="page-pagination" aria-label="Pagination"></nav>
```

The `<nav>` is named with `aria-label`, so it stays distinct from your main menu for screen readers (and `nera check` reports no `a11y-nav-name`). The label is the translation key `Pagination`; translate it under `translations.<lang>` in `config/app.yaml`, for example `Pagination: Seitennavigation`.

## ⚠️ Warnings

Each problem prints one line and the build goes on:

```text
⚠️ plugin-page-pagination: /blog/post.html: ignoring date "1.10.2026", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
⚠️ plugin-page-pagination: /blog/post.html: ignoring createdAt "soon", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
⚠️ plugin-page-pagination: config/page-pagination.yaml: invalid order_property 5, using "pagination_order"
⚠️ plugin-page-pagination: config/page-pagination.yaml: ignoring unknown key "order"
⚠️ plugin-page-pagination: config/page-pagination.yaml: expected a mapping at the top level, using defaults
```

The first two name the page whose frontmatter holds the date. They appear once per page, and only when the plugin needs that page's date to order it: a page alone in its directory, or one whose `pagination_order` no other page of the directory shares, does not warn. The page is then ordered after the dated ones, unless another of its keys holds a date.

**`published` as a flag.** The plugin reads `published` as a date, like the feed, sitemap and structured-data plugins. A page with `published: true` or `published: false` and neither a `date` nor a `datePublished` therefore warns, under the same condition as above, once per page on every build:

```text
⚠️ plugin-page-pagination: /blog/post.html: ignoring published true, expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
```

The order is not affected: the page is ordered by `createdAt`. The plugin has no switch for this warning. It does not appear for a page with a `date`, when every page of the directory has a `pagination_order` of its own, or when the flag has another name, such as `draft`.

A `config/page-pagination.yaml` that is no valid YAML stops the build with the parser's message.

## 🧩 Compatibility

-   **Nera**: v4.1.0 or later (the engine is `@nera-static/core` since 4.9; before that it was the cloned generator). The plugin uses nothing above the 4.x line. `config/plugin-order.yaml`, for [running the plugin last](#pages-generated-by-other-plugins), is read from v4.2.0; the root-absolute `include /vendor/…` needs v4.3.0 or later; the `theme/` folder layout of the examples, what `nera new` scaffolds, needs v4.6.0 or later.
-   **Node.js**: 22.12.0 or later is what the package declares (`engines`) and is tested on, the same floor as `@nera-static/core` since 4.17.0. The code still runs on Node 20 (20.19 and 20.20 were run; the publish command needs 20.11 or later), so a site on an older core and Node 20 keeps building; `npm install` prints an `EBADENGINE` warning there. Node 20 is past its end of life and not tested any more, so do not count on it for later releases.
-   **`@nera-static/plugin-utils`**: `^1.10.0`, which brings the shared config reader, logger, dates and sort order.
-   **Plugin API**: `getMetaData()` writes `meta.pagePagination` to every page.

## 🧪 Development

```bash
npm install
npm test
npm run lint
```

`npm test` runs the suite once, `npm run test:watch` in watch mode. `npm run lint` runs [`nera-stan`](https://www.npmjs.com/package/@nera-static/stan), the Nera style check. The tests cover the config, the order of the pages for every order of the input and in several time zones, the dates, the hook, the template (rendered with Pug), the publish command and a throwaway site built with the real `@nera-static/core` in a temp directory.

## 🤝 Contributing

See the [Nera contributing guide](https://github.com/seebaermichi/nera/blob/main/CONTRIBUTING.md) and the [style guide](https://nera.js.org/docs/style-guide/). For this repo: bump the version and update `CHANGELOG.md` in the same commit as the change, and treat the config key, `meta.pagePagination`, the template markup and its BEM class names as public contract, so changing any of them is a major release. Releases publish from CI on a pushed `v*` tag.

## 📦 License

MIT, see [LICENSE](LICENSE).
