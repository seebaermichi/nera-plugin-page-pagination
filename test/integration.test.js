import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { $, buildSite, makeSite, readPublic } from '@nera-static/test-utils'
import { ROOT, VIEWS } from './helpers.js'

// End to end through core's real pipeline: a throwaway site loads this
// repo's index.js as a local plugin, carries the shipped view under
// views/vendor/plugin-page-pagination/ as `npx nera-page-pagination` puts it
// there, includes it in its layout, and `run()` builds it.

const ENTRY = path.join(ROOT, 'index.js')

const VENDOR = {
    'views/vendor/plugin-page-pagination/page-pagination.pug': fs.readFileSync(path.join(VIEWS, 'page-pagination.pug'), 'utf-8'),
}

const markdown = (frontmatter, layout = true) => (
    ['---', ...(layout ? ['layout: layout.pug'] : []), ...frontmatter, '---', 'Text', ''].join('\n')
)

const APP = [
    'name: Demo',
    'lang: en',
    'origin: https://example.com/',
    'translations:',
    '    de: { Pagination: Seitennavigation }',
].join('\n')

const LAYOUT = [
    'doctype html',
    'html',
    '    body',
    '        main!= content',
    '        footer',
    '            include /vendor/plugin-page-pagination/page-pagination',
].join('\n')

/** The two links of the page at `rel`, as `[modifier class, href, text]`. */
function links(root, rel) {
    const page = $(readPublic(root, rel))
    return page('footer nav.page-pagination a')
        .map((_, el) => [[page(el).attr('class').split('--')[1], page(el).attr('href'), page(el).text()]])
        .get()
}

describe('a site without config/page-pagination.yaml', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSite({
            plugins: { 'page-pagination': ENTRY },
            files: {
                ...VENDOR,
                'config/app.yaml': APP,
                'views/layout.pug': LAYOUT,
                'pages/index.md': markdown(['title: Home']),
                // Ordered pages first, by number; `weight` is not the key here.
                'pages/docs/setup.md': markdown(['title: Setup', 'pagination_order: 2', 'weight: 1']),
                'pages/docs/intro.md': markdown(['title: Intro', 'pagination_order: 1', 'weight: 2']),
                'pages/docs/stack.md': markdown(['title: Stack', 'pagination_order: 3'], false),
                // No order: by date, read as UTC, the unquoted YAML date too.
                'pages/blog/third.md': markdown(['title: Third', 'date: 2024-03-01']),
                'pages/blog/first.md': markdown(['title: First', 'date: "2024-01-01 23:30"']),
                'pages/blog/second.md': markdown(['title: Second', 'published: 2024-01-02T03:00:00Z']),
                'pages/blog/undated.md': markdown(['title: Undated', 'date: 5.1.2024']),
                'pages/de/blog/eins.md': markdown(['title: Eins', 'lang: de', 'date: 2024-01-01']),
                'pages/de/blog/zwei.md': markdown(['title: Zwei', 'lang: de', 'date: 2024-01-02']),
            },
        })
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    it('warns about the one date it cannot read and builds on', () => {
        expect(warnings).toEqual([
            '⚠️ plugin-page-pagination: /blog/undated.html: ignoring date "5.1.2024", ' +
                'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('links the pages of a directory by pagination_order, leaving out the page without a layout', () => {
        expect(links(root, 'docs/intro.html')).toEqual([['next', '/docs/setup.html', 'Setup']])
        expect(links(root, 'docs/setup.html')).toEqual([['previous', '/docs/intro.html', 'Intro']])
        expect(fs.existsSync(path.join(root, 'public/docs/stack.html'))).toBe(false)
    })

    it('links pages without an order by date, the one without a readable date last', () => {
        expect(links(root, 'blog/first.html')).toEqual([['next', '/blog/second.html', 'Second']])
        expect(links(root, 'blog/second.html')).toEqual([
            ['previous', '/blog/first.html', 'First'],
            ['next', '/blog/third.html', 'Third'],
        ])
        expect(links(root, 'blog/third.html')).toEqual([
            ['previous', '/blog/second.html', 'Second'],
            ['next', '/blog/undated.html', 'Undated'],
        ])
        expect(links(root, 'blog/undated.html')).toEqual([['previous', '/blog/third.html', 'Third']])
    })

    it('renders the markup the README documents', () => {
        expect($(readPublic(root, 'blog/second.html')).html('footer nav').replace(/\s*\n\s*/g, '')).toBe(
            '<nav class="page-pagination" aria-label="Pagination">' +
                '<a class="page-pagination__link page-pagination__link--previous" href="/blog/first.html">First</a>' +
                '<a class="page-pagination__link page-pagination__link--next" href="/blog/third.html">Third</a>' +
                '</nav>',
        )
    })

    it('renders an empty <nav> on a page alone in its directory', () => {
        const page = $(readPublic(root, 'index.html'))

        expect(page('footer nav.page-pagination')).toHaveLength(1)
        expect(page('footer nav.page-pagination').children()).toHaveLength(0)
    })

    it('names the <nav> through the page language', () => {
        expect($(readPublic(root, 'blog/first.html'))('footer nav').attr('aria-label')).toBe('Pagination')
        expect($(readPublic(root, 'de/blog/eins.html'))('footer nav').attr('aria-label')).toBe('Seitennavigation')
    })
})

describe('a site with its own order key', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSite({
            plugins: { 'page-pagination': ENTRY },
            files: {
                ...VENDOR,
                'config/app.yaml': APP,
                'config/page-pagination.yaml': 'order_property: weight\n',
                'views/layout.pug': LAYOUT,
                'pages/docs/setup.md': markdown(['title: Setup', 'pagination_order: 2', 'weight: 1']),
                'pages/docs/intro.md': markdown(['title: Intro', 'pagination_order: 1', 'weight: 2']),
            },
        })
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    it('builds without warnings', () => {
        expect(warnings).toEqual([])
    })

    it('orders the pages by that key', () => {
        expect(links(root, 'docs/setup.html')).toEqual([['next', '/docs/intro.html', 'Intro']])
        expect(links(root, 'docs/intro.html')).toEqual([['previous', '/docs/setup.html', 'Setup']])
    })
})
