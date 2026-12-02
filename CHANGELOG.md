# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.5.0] - 2026-12-02

For a site whose pages are ordered by `pagination_order` with numbers, or by dates written as `2026-10-01` or as a full timestamp, whose file names are lowercase letters, digits and hyphens, and which is built on a machine set to a language that orders such names like English does (English, German, Spanish and Swedish were checked), no action is needed on upgrade: the links are the same as in 2.4.0. On every site the markup the template renders is the same, and a template published before keeps working unchanged. The plugin still runs on Node.js 20 (see Changed). These cases need a look, each described below:

-   pages ordered by a date in another form (`1.10.2026`, `October 1, 2026`, `2026/10/01`, a number), or by a time without an offset on a build machine that does not run in UTC (under Changed),
-   pages that carry `createdAt` next to `date`, or a `datePublished` or `published` (under Changed),
-   pages that tie on order and date, or use text as `pagination_order`, with capitals, underscores or non-ASCII letters in the text or the file names, or built on a machine set to a language with alphabet rules of its own, such as Danish, Norwegian, Czech, Slovak, Lithuanian, Estonian or Hungarian (under Changed),
-   a directory that mixes numbers and text as `pagination_order` (under Changed and Fixed),
-   pages with a `published` that is neither a date nor `true` / `false` (under Changed),
-   a build whose config folder is not `config/` (under Added),
-   an `order_property` that is no text, or has spaces around it (under Added and Changed).

### Added

-   `config/page-pagination.yaml` is read from the config folder as Nera passes it to the plugin (`app.folders.config`), `config/` by default. The plugin used to read `config/` only. In a build whose config folder is another one, a `page-pagination.yaml` left in `config/` is no longer found: the default `pagination_order` applies, without a warning, as for a site that has no such file. Move the file into the config folder the build uses.
-   Config checks: an unknown key (`order:`, also a name every JavaScript object inherits such as `constructor:`), an `order_property` that is no text (`5`, `true`, a list, a mapping) or an empty or blank string, and a file whose top level is no mapping each print a warning naming `config/page-pagination.yaml`, and the default `pagination_order` applies. Before, all of this was silent, and a number or a list was used as the frontmatter key as it stood (`order_property: 5` read the key `5`, `order_property: [weight]` read `weight`); such a site is now ordered by `pagination_order` until the value is written as text. To leave the key unset without a warning, remove it or leave its value empty (`order_property:`).
-   Pages are ordered by `date`, `datePublished` or `published` from the frontmatter, the first of them that holds a date, before `createdAt`. These are the keys the feed, sitemap and structured-data plugins read. See Changed for what that moves.
-   A date the plugin cannot read prints a warning that names the page, the key and the value, once per page and only when the date is needed to order that page:

    ```text
    ⚠️ plugin-page-pagination: /blog/post.html: ignoring date "1.10.2026", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
    ```

### Changed

-   **Dates are read the same way on every machine.** A date is `YYYY-MM-DD`, optionally with a time (`2026-10-01 09:30`, `2026-10-01T09:30:00+02:00`), or a date Nera has already parsed from unquoted YAML. A time without an offset is UTC; it used to be the local time of the build machine, so two machines could order the same pages differently. On a machine that runs in UTC nothing moves; elsewhere a page with an offset-less time can change places with a page whose date names an offset or comes from the file's creation time.
-   **Other date forms are no date any more.** 2.4.0 read dates with JavaScript's `Date`, which also takes `October 1, 2026`, `2026/10/01`, `2026-1-5`, a number of milliseconds, reads `1.10.2026` as January 10, and rolls a day that does not exist over (`"2026-02-30"` became March 2). It also took an offset without a colon (`2026-10-01T09:30:00+0200`), a lowercase `t` or `z` (`2026-10-01t09:30:00z`) and a bare year or year and month (`"2026"`, `"2026-10"`); write these as `2026-10-01T09:30:00+02:00`, `2026-10-01T09:30:00Z` and `2026-01-01`. Such a value is now skipped with the warning above. When no other key of the page holds a date, the page is ordered after all dated pages of its directory, by file name; before, it stood at the place its date gave it. Write the date as `2026-10-01` to get the old place back.
-   **`date`, `datePublished` and `published` come before `createdAt`.** 2.4.0 ordered by `createdAt` alone, which Nera fills from `createdAt` in the frontmatter, else from `date`, else from the file's creation time. For a page with only `date`, or with neither, nothing changes. A page with both `createdAt` and `date` in its frontmatter was ordered by `createdAt` and is now ordered by `date`. A page with `datePublished` or `published` and no `date` was ordered by `createdAt` (the file's creation time unless the frontmatter sets it) and is now ordered by that key.
-   **`published` as a flag is fine; any other `published` that is no date warns.** `published` is one of the keys read as a date. `published: true` and `published: false` are skipped without a warning, like an empty key, and the page is ordered by `createdAt`, as in 2.4.0. The same holds for `datePublished: true` or `false` and for `date: false`. `date: true` is different: Nera copies it into `createdAt`, so it reaches the plugin as `createdAt: true`, prints the warning above under that name (`ignoring createdAt true`), and the page has no date and is ordered after the dated pages of its directory; 2.4.0 read it as 1970 and put the page first. A `published` with another value that is no date (`published: soon`) prints the warning above when that page's date is needed to order it, and the page is ordered by `createdAt` too.
-   **Numbers come before text in `pagination_order`.** In a directory whose values are all numbers or numeric text (`'10'`), or all text, with or without pages that have none, nothing changes. In a directory that mixes the two, every number, and whatever JavaScript's `Number()` reads as one, now comes first, by size, and the text follows by character code; 2.4.0 compared a number and a text as text. A number next to text that starts with a letter keeps its place (`1` before `intro`, as before). These pairs change places: text that starts with anything but a letter next to a number, so with a punctuation mark, a symbol or a space (`#one`, `9` is now `9`, `#one`; `_draft`, `2` is now `2`, `_draft`; likewise `-x`, `@x`, `~x`) or with a digit (`1a`, `9` is now `9`, `1a`); and a boolean, a date Nera has already parsed or `.inf` next to text (`apple`, `go`, `true` is now `true`, `apple`, `go`: `true` counts as 1, `false` as 0, where they sorted as the words before). Where pages change places, other pages can reach the comparison by date, so a date warning can appear or go with it. If the new order is not the one you want, give every page of the directory a number.
-   A `createdAt: null` that another plugin writes (Nera never does) is no date: the page is ordered after the dated ones, without a warning. 2.4.0 read it as 1970 and put the page first among those without a `pagination_order`.
-   **Text is compared by character code**, the same on every machine. 2.4.0 compared by the rules of the language the build machine was set to (its locale), so the order could differ between two machines; it no longer depends on that. This is the order of pages that tie on `pagination_order` and date (by `href`) and of text values of `pagination_order`. For lowercase ASCII letters, digits, hyphens and dots the order is the same as before on a machine set to English, German, Spanish or Swedish (checked against 2.4.0), and on any other whose language has no rules of its own for these letters. It differs where the language has such rules: on a Danish or Norwegian machine 2.4.0 put `aa.html` after `b.html` (`aa` counts as `å`), on a Czech or Slovak one `ch.html` after `d.html`, on a Lithuanian one `y.html` before `j.html`, on an Estonian one `z.html` before `t.html`, on a Hungarian one `cs.html` after `cz.html`; all of them now sort like everywhere else, letter by letter. On every machine it differs for capitals (`Zebra.html` now sorts before `apple.html`, `pagination_order: Zed` before `alpha`), underscores (`a-b.html` now before `a_b.html`) and non-ASCII letters (`ärger` now after `zebra`). If the new order is not the one you want, give the pages a numeric `pagination_order`.
-   The `order_property` is trimmed: `order_property: " weight "` reads the key `weight` (it read a key with the spaces, which no page has).
-   Warnings are new in this release (2.4.0 printed none); they go through the shared Nera logger and start with `⚠️ plugin-page-pagination:`.
-   `engines` declares Node.js 22.12.0 or later (was `>=20.0.0`), like every Nera package: `@nera-static/core`, which the plugin runs in, requires it since 4.17.0, and it is what the plugin is tested on (Node 22 and 24). The code itself still runs on Node 20 (run on 20.19.6 and 20.20.0; the publish command needs 20.11). So a site on Node 20 with a core before 4.17.0 that receives this version through `^2.4.0` builds as before; `npm install` prints an `EBADENGINE` warning for it, and refuses only with `engine-strict` set. Node 20 is past its end of life and no longer tested here, so a later release may stop running on it. `@nera-static/plugin-utils` is `^1.11.0` (was `^1.2.0`).
-   The shipped `config/page-pagination.yaml` lists `order_property: pagination_order`, the default, with comments, like every Nera plugin's config file. Since 2.3.1 the key stood commented out. `nera add` copies the file into a site that has none; the value is the default, so nothing changes for that site.
-   The view is indented with 4 spaces like every other Nera template (was 2). What it renders is byte for byte the same, so a site that published the template before has nothing to pick up.
-   The rule the pages are ordered by (order value, then date, then `href`) is the one `@nera-static/plugin-utils` 1.11.0 exports (`byValue`, `byOrderDate`), shared with the other Nera plugins that order pages; the plugin keeps no copy of it.
-   The package entry exports only the hook `getMetaData`; the logic lives in `src/`. The hook takes its argument as `{ app, pagesData }` like every Nera plugin: called with `pagesData` that is no list it still returns an empty list, called with `null` it now throws a `TypeError` (it returned an empty list). Nera always passes the object.
-   `npx nera-page-pagination` publishes every file under `views/`: the same one file as before, with the same messages.
-   README follows the outline every Nera plugin README uses: installation with `nera add page-pagination`, a key table under Configuration, sections on the order and on dates, a Warnings section, no Author and Links sections.
-   `package.json`: the generic keywords `plugin` and `static-site` are gone; the description is reworded.
-   This file: the entries of 2.0.0 to 2.3.1 use the Keep a Changelog groups only (their wording is kept), and 2.0.0 carries the date npm published it on.
-   Internal: the tests use `@nera-static/test-utils` and build a site through `@nera-static/core`, the publish command is tested in a temporary Nera project with `--force` instead of a folder inside the repo, and `npm run lint` runs `nera-stan`. `npm test` now runs the suite once; `npm run test:watch` watches.

### Fixed

-   The order of the previous and next links no longer depends on the time zone or on the language setting (locale) of the machine that builds (see Changed).
-   A directory that mixes numbers and text as `pagination_order` has one order, whatever order the files are read in from disk. In 2.4.0 three values such as `9`, `10` and `1a` contradicted each other (`9` before `10` as numbers, `10` before `1a` and `1a` before `9` as text), so the links depended on the file system and could differ between machines. They are now `9`, `10`, `1a` everywhere (see Changed).
-   Two page objects with the same `href` in one directory (which only another plugin can produce) each get their own neighbours by their place in the order. In 2.4.0 the second got the neighbours of the first.
-   A page without an `href`, and a page whose `layout` is no text, is left out of the chain like a page without a `layout`: Nera does not render it. It was linked, with an empty `href` in the first case.
-   A key another plugin put next to `content` and `meta` on a page object is kept. The hook returned `content` and `meta` only.
-   A page object without `meta` gets a `meta` with an empty `pagePagination` instead of ending the build with a `TypeError`. Nera gives every page it reads a `meta`; a page object built by another plugin may lack one.

## [2.4.0] - 2026-10-13

### Added

-   **The pagination `<nav>` is named.** The template now renders
    `<nav class="page-pagination" aria-label="Pagination">`, so a page that
    also has a main menu no longer shows two unnamed navigation landmarks
    (`a11y-nav-name` in `nera check`). The label goes through `t()`: translate
    it with the key `Pagination` under `translations.<lang>` in
    `config/app.yaml`. Classes and structure are unchanged. A site that
    published the template before picks this up with
    `npx nera-page-pagination --force`, or by adding the attribute to its copy.

## [2.3.2] - 2026-10-08

### Fixed

-   README: template paths now describe the `theme/` site layout that
    `nera new` scaffolds — templates publish to
    `theme/views/vendor/plugin-page-pagination/`, and the include examples are explained
    from `theme/views/layouts/layout.pug` and `theme/views/pages/`. A short note
    covers older sites that render from root `views/`, and Compatibility notes
    the `theme/` layout's Nera v4.6.0+ floor.

## [2.3.1] - 2026-07-22

### Fixed

-   **the shipped template no longer crashes the build on pages created by
    another plugin.** `views/page-pagination.pug` dereferenced
    `meta.pagePagination.previous` with no guard, and that key is *absent* — not
    empty — on pages a later-running plugin generates. Plugins are applied in
    the order `start:` → alphabetical → `end:`, so `plugin-tags`, which builds
    its tag overview pages inside its own hook, sorts after this one: any site
    running both plugins with this template in a shared layout died with
    `TypeError: Cannot read properties of undefined (reading 'previous')` at the
    first tag page, taking the whole render down. Such pages now render an empty
    `<nav class="page-pagination">`
-   **ordering is deterministic for non-numeric `pagination_order` values.** The
    comparator returned `aOrder - bOrder`, which is `NaN` for a non-numeric
    string, and a comparator returning `NaN` makes `Array.prototype.sort`
    undefined behaviour: three pages ordered `intro` / `setup` / `zed` came back
    in a *different* order for each of the six input permutations. Numeric
    values, including numeric strings, still compare as numbers (`2` before
    `10`); non-numeric values now compare as text. This is the same class of
    defect 2.2.0 fixed for the mixed ordered/unordered case
-   **pages without a `layout` are no longer linked to.** Nera writes a page to
    `public/` only if its frontmatter has a `layout`, so such a page is never
    rendered — but it was still included in the sibling chain, producing a
    previous/next link to a URL that does not exist. Easy to hit by following
    the docs, since `@nera-static/plugin-stacks` recommends omitting `layout` on
    stack pages. Layout-less pages are now excluded from the chain in both
    directions

### Changed

-   **fixed a broken include.** The absolute form was documented as
    `include /views/vendor/…`; root-absolute includes are resolved relative to
    `views/`, so that path looked for `views/views/vendor/…` and failed with
    `ENOENT`. The correct form is `include /vendor/plugin-page-pagination/page-pagination`
-   documented that `meta.pagePagination` is **absent** on plugin-generated
    pages, that running this plugin last via `config/plugin-order.yaml`
    paginates them, and that custom markup must guard the key
-   corrected the template-publishing description: the skip is checked on the
    **destination directory**, not per file, so a deleted template is not
    restored by a plain re-publish and the command still exits `0`
-   framed `--force` as what **delivers** a template change to a site that has
    already published — see the migration note below
-   documented that a missing neighbour is `false` rather than an absent key,
    that `name` comes from the sibling's `title`, and that a page with no
    siblings still emits an empty `<nav>`
-   documented how numeric and non-numeric `pagination_order` values compare
-   Compatibility: Node.js corrected from `>= 18` to `>= 20.0.0` (the floor
    2.3.0 actually raised), added the `plugin-utils` range, and split the Nera
    line — v4.1.0+ is the baseline for the plugin itself, the optional plugin
    ordering entry needs v4.2.0+, and the optional root-absolute include needs
    v4.3.0+
-   `📊 Generated Output` now shows real rendered markup for all four states
-   Development section uses `npx vitest run`; `npm test` is watch mode
-   stated that BEM class names are a public contract, and added a
    `🤝 Contributing` section linking to the Nera contributing guide
-   the packaged `config/page-pagination.yaml` ships its one key **commented
    out**. It only restated the built-in default, so nothing changes; commenting
    it out means a copied config cannot silently pin the value

### Migration from v2.3.0

No action is required for the ordering and layout fixes — they are behavioural
bugfixes with no API change.

**The template fix is not delivered by upgrading.** `publishTemplates` skips
when `views/vendor/plugin-page-pagination/` already exists, so a site that has
published once keeps its old, unguarded copy and stays exposed to the crash. To
pick it up:

```bash
npx nera-page-pagination --force
```

This overwrites the published template and discards any local edits to it, so
diff first if you have customised it.

## [2.3.0] - 2026-07-21

### Changed

-   raised minimum Node from 18 to 20; Node 18 reached end-of-life on
    2025-04-30 and the dev toolchain requires Node 20+

## [2.2.0] - 2026-07-20

### Added

-   **the `publish-template` command is now actually shipped.** `bin/` was
    missing from both the `bin` field and the `files` list, so the script was
    never included in the published tarball — `npx nera-page-pagination` and
    `npm run publish-template` both failed for every consumer. The command is
    exposed as `nera-page-pagination`
-   `--force` flag on that command, to re-publish over an existing template
    and overwrite local edits. Without it, publishing skips as before

### Fixed

-   **pagination order is now deterministic when only some pages define
    `pagination_order`.** The comparator fell back to creation date whenever
    *either* page lacked an order, which is not a transitive relation: with
    pages ordered 1 (March), 2 (January) and unordered (February) it produced
    a cycle, and the same three pages sorted three different ways depending
    only on the order the filesystem returned them in. Adding an unrelated
    file to a directory could silently reshuffle a site's prev/next links.

    Ordering is now a total order: pages with an explicit `pagination_order`
    come first and sort by it, then pages without one sort by creation date,
    and `href` breaks any remaining tie
-   **`pagination_order: 0` is no longer treated as absent.** The guard tested
    truthiness, so a page numbered from zero fell through to date sorting
-   sorting no longer misbehaves when `createdAt` is missing or unparseable;
    such pages sort last rather than producing `NaN` comparisons

### Changed

-   configuration is read inside `getMetaData` rather than at module load, so
    edits to `config/page-pagination.yaml` take effect without a restart
-   `@nera-static/plugin-utils` range raised to `^1.2.0`, where `force` lands
-   documented the full ordering rules, including that ordered and unordered
    pages can be mixed safely and that `0` is a valid order
-   the include example uses the layout-relative form, which works on every
    Nera version; the previous absolute form requires 4.3.0 or later
-   fixed an invalid `npx` invocation; the command is `npx nera-page-pagination`

## [2.1.0] - 2025-07-19

### Added

-   Professional CHANGELOG.md for release tracking
-   Enhanced README.md with comprehensive documentation and examples
-   Support for Nera v4.1.0 static site generator
-   BEM (Block Element Modifier) CSS methodology for pagination templates
-   Enhanced template publishing system via `bin/publish-template.js`
-   Comprehensive test suite with 12 tests covering all functionality

### Changed

-   Updated @nera-static/plugin-utils to v1.1.0 for improved compatibility
-   Improved package.json metadata and repository references
-   Enhanced code documentation and examples
-   Modernized CSS classes using BEM methodology:
    -   `.page-pagination` (main pagination container)
    -   `.page-pagination__link` (pagination links)
    -   `.page-pagination__link--previous` (previous page link)
    -   `.page-pagination__link--next` (next page link)
-   Maintains stable API with `getMetaData()` function
-   Full compatibility with Nera v4.1.0 plugin system
-   Zero breaking changes from previous version
-   All tests passing (12/12)
-   Template publishing to `views/vendor/plugin-page-pagination/`
-   Sequential navigation within directory structures
-   Configurable ordering via `pagination_order` property

## [2.0.0] - 2025-07-19

### Added

-   Initial stable release for Nera static site generator
-   Previous/next page pagination within directories
-   Support for custom ordering via `pagination_order` frontmatter
-   Automatic fallback to creation date sorting
-   Built-in Pug template with clean markup
-   Template publishing system
-   Comprehensive test coverage
-   Sequential navigation between sibling pages
-   Directory-based page grouping
-   Configurable ordering system
-   Simple previous/next link generation
-   Integration with @nera-static/plugin-utils
-   Node.js >=18 support
-   ES modules architecture
-   Modern development tooling (Vitest, ESLint, Husky)
