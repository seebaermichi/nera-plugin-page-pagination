import { beforeEach, describe, expect, it } from 'vitest'
import { captureConsole, useSiteCwd } from '@nera-static/test-utils'
import * as plugin from '../index.js'
import { chain, doc, renderTemplate } from './helpers.js'

const docs = (title, meta) => doc(title, { href: `/docs/${title}.html`, dirname: '/docs', ...meta })

const PAGES = [
    docs('introduction', { title: 'Introduction', pagination_order: 1, createdAt: '2023-01-01' }),
    docs('getting-started', { title: 'Getting Started', pagination_order: 2, createdAt: '2023-01-02' }),
    docs('advanced', { title: 'Advanced Topics', pagination_order: 3, createdAt: '2023-01-03' }),
    doc('standalone', { title: 'Standalone Page', createdAt: '2023-01-04' }),
]

/** The hook's result for a site whose config/page-pagination.yaml is `yaml` (`null`: no such file). */
function build(yaml, pagesData = PAGES, app = {}) {
    useSiteCwd(yaml === null ? {} : { 'config/page-pagination.yaml': yaml })
    return plugin.getMetaData({ app, pagesData })
}

const paginationOf = (result, href) => result.find((page) => page.meta.href === href).meta.pagePagination

let warnings

beforeEach(() => {
    warnings = captureConsole('warn')
})

describe('plugin hooks', () => {
    it('exports the hook and nothing else', () => {
        expect(Object.keys(plugin)).toEqual(['getMetaData'])
    })

    it('exports a synchronous hook, as core expects', () => {
        expect(plugin.getMetaData.constructor.name).toBe('Function')
    })

    it('returns an empty list when called without pages', () => {
        useSiteCwd()

        expect(plugin.getMetaData()).toEqual([])
        expect(plugin.getMetaData({})).toEqual([])
        expect(plugin.getMetaData({ pagesData: null })).toEqual([])
        expect(plugin.getMetaData({ pagesData: 'pages' })).toEqual([])
    })

    // The fleet's hook signature destructures its argument; core always
    // passes the object.
    it('throws a TypeError when called with null', () => {
        expect(() => plugin.getMetaData(null)).toThrow(TypeError)
    })
})

describe('getMetaData', () => {
    it('links a page in the middle to both neighbours', () => {
        expect(paginationOf(build(null), '/docs/getting-started.html')).toEqual({
            previous: { href: '/docs/introduction.html', name: 'Introduction' },
            next: { href: '/docs/advanced.html', name: 'Advanced Topics' },
        })
        expect(warnings()).toEqual([])
    })

    it('gives the first page no previous one', () => {
        expect(paginationOf(build(null), '/docs/introduction.html')).toEqual({
            previous: false,
            next: { href: '/docs/getting-started.html', name: 'Getting Started' },
        })
    })

    it('gives the last page no next one', () => {
        expect(paginationOf(build(null), '/docs/advanced.html')).toEqual({
            previous: { href: '/docs/getting-started.html', name: 'Getting Started' },
            next: false,
        })
    })

    it('gives a page alone in its directory neither', () => {
        expect(paginationOf(build(null), '/blog/standalone.html')).toEqual({ previous: false, next: false })
    })

    it('falls back to createdAt when pagination_order is missing', () => {
        const pagesData = [
            doc('page1', { createdAt: '2023-01-03' }),
            doc('page2', { createdAt: '2023-01-01' }),
            doc('page3', { createdAt: '2023-01-02' }),
        ]

        expect(paginationOf(build(null, pagesData), '/blog/page3.html')).toEqual({
            previous: { href: '/blog/page2.html', name: 'page2' },
            next: { href: '/blog/page1.html', name: 'page1' },
        })
    })

    it('takes the frontmatter key for the order from config/page-pagination.yaml', () => {
        const pagesData = [
            doc('second', { weight: 2, createdAt: '2024-01-01' }),
            doc('first', { weight: 1, createdAt: '2024-12-01' }),
        ]

        expect(chain(build('order_property: weight\n', pagesData))).toEqual(['first', 'second'])
        expect(chain(build(null, pagesData))).toEqual(['second', 'first'])
        expect(warnings()).toEqual([])
    })

    it('reads the config on every call, not once per process', () => {
        const pagesData = [doc('a', { one: 1, two: 2 }), doc('b', { one: 2, two: 1 })]

        expect(chain(build('order_property: one\n', pagesData))).toEqual(['a', 'b'])
        expect(chain(build('order_property: two\n', pagesData))).toEqual(['b', 'a'])
    })

    it('reads the file from app.folders.config', () => {
        const pagesData = [doc('a', { moved: 2, wrong: 1 }), doc('b', { moved: 1, wrong: 2 })]
        useSiteCwd({
            'settings/page-pagination.yaml': 'order_property: moved\n',
            'config/page-pagination.yaml': 'order_property: wrong\n',
        })

        expect(chain(plugin.getMetaData({ app: { folders: { config: 'settings' } }, pagesData }))).toEqual(['b', 'a'])
    })

    // 2.4.0 read config/ whatever the config folder was. A file left behind
    // there is not found, and a site without the file is no warning.
    it('does not read config/page-pagination.yaml when app.folders.config names another folder', () => {
        const pagesData = [doc('a', { weight: 2, pagination_order: 1 }), doc('b', { weight: 1, pagination_order: 2 })]
        useSiteCwd({ 'config/page-pagination.yaml': 'order_property: weight\n' })

        expect(chain(plugin.getMetaData({ app: { folders: { config: 'settings' } }, pagesData }))).toEqual(['a', 'b'])
        expect(warnings()).toEqual([])
    })

    it('keeps the content and every other meta key, and does not change the pages it was given', () => {
        const pagesData = [doc('a', { lang: 'de', tags: ['x'] }), doc('b')]
        const before = structuredClone(pagesData)
        const [first] = build(null, pagesData)

        expect(first.content).toBe('<h1>a</h1>')
        expect(first.meta).toMatchObject({ title: 'a', href: '/blog/a.html', dirname: '/blog', lang: 'de', tags: ['x'] })
        expect(pagesData).toEqual(before)
    })

    it('warns through the plugin logger about the config and about a date it cannot read', () => {
        const pagesData = [doc('a', { date: '5.1.2024', createdAt: '5.1.2024' }), doc('b', { createdAt: 'soon' })]

        expect(chain(build('order: x\norder_property: 5\n', pagesData))).toEqual(['a', 'b'])
        // The config first; the dates in the order the sort reads them.
        expect(warnings().slice(0, 2)).toEqual([
            '⚠️ plugin-page-pagination: config/page-pagination.yaml: ignoring unknown key "order"',
            '⚠️ plugin-page-pagination: config/page-pagination.yaml: invalid order_property 5, using "pagination_order"',
        ])
        expect(warnings().slice(2).toSorted()).toEqual([
            '⚠️ plugin-page-pagination: /blog/a.html: ignoring date "5.1.2024", ' +
                'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
            '⚠️ plugin-page-pagination: /blog/b.html: ignoring createdAt "soon", ' +
                'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('warns once per build, not once per page', () => {
        const pagesData = ['a', 'b', 'c', 'd', 'e'].map((title) => doc(title, { createdAt: 'soon' }))

        build('order: x\n', pagesData)

        expect(warnings()).toHaveLength(1 + pagesData.length)
    })

    // The chain a build runs: frontmatter → getMetaData → template.
    it('gives the template what it renders', () => {
        const [, middle] = build(null)

        expect(renderTemplate({ meta: middle.meta })).toBe(
            '<nav class="page-pagination" aria-label="Pagination">' +
                '<a class="page-pagination__link page-pagination__link--previous" href="/docs/introduction.html">Introduction</a>' +
                '<a class="page-pagination__link page-pagination__link--next" href="/docs/advanced.html">Advanced Topics</a>' +
                '</nav>',
        )
    })
})
