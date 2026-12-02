import { describe, expect, it, vi } from 'vitest'
import { addPagePagination } from '../src/pagination.js'
import { chain, doc, permutations } from './helpers.js'

const CONFIG = { order_property: 'pagination_order' }

/** A page with an order (`undefined`: none) and a `createdAt`, as core sets it. */
const dated = (title, order, createdAt, meta = {}) => doc(title, { pagination_order: order, createdAt, ...meta })

/** The order of the pages in /blog, and what was warned on the way. */
function order(pagesData, config = CONFIG) {
    const warnings = []
    const titles = chain(addPagePagination(pagesData, config, { warn: (message) => warnings.push(message) }))
    return { titles, warnings }
}

/** The one order every permutation of `pagesData` gives; fails when there are several. */
function stableOrder(pagesData, config = CONFIG) {
    const orders = new Set(permutations(pagesData).map((pages) => order(pages, config).titles.join(',')))

    expect([...orders]).toHaveLength(1)
    return [...orders][0].split(',')
}

describe('addPagePagination', () => {
    it('links each page of a directory to the one before and the one after', () => {
        const [first, middle, last] = addPagePagination(
            [dated('one', 1), dated('two', 2), dated('three', 3)],
            CONFIG,
        ).map(({ meta }) => meta.pagePagination)

        expect(first).toEqual({ previous: false, next: { href: '/blog/two.html', name: 'two' } })
        expect(middle).toEqual({
            previous: { href: '/blog/one.html', name: 'one' },
            next: { href: '/blog/three.html', name: 'three' },
        })
        expect(last).toEqual({ previous: { href: '/blog/two.html', name: 'two' }, next: false })
    })

    // Node 20 has no `Map.groupBy` / `Object.groupBy` (Node 21). A site on
    // Node 20 and an older core receives this version through `^2.4.0`, so
    // the hook must not need them.
    it('runs without Map.groupBy and Object.groupBy, which Node 20 lacks', () => {
        const pages = [
            dated('two', 2),
            dated('one', 1),
            doc('b', { href: '/docs/b.html', dirname: '/docs', date: '2024-02-01' }),
            doc('a', { href: '/docs/a.html', dirname: '/docs', date: '2024-03-01' }),
        ]
        const expected = addPagePagination(pages, CONFIG)

        vi.spyOn(Map, 'groupBy').mockImplementation(() => {
            throw new TypeError('Map.groupBy is not a function')
        })
        vi.spyOn(Object, 'groupBy').mockImplementation(() => {
            throw new TypeError('Object.groupBy is not a function')
        })
        try {
            const result = addPagePagination(pages, CONFIG)

            expect(result).toEqual(expected)
            expect(chain(result)).toEqual(['one', 'two'])
            expect(chain(result, '/docs')).toEqual(['b', 'a'])
        } finally {
            vi.restoreAllMocks()
        }
    })

    it('gives two page objects with the same href their own neighbours', () => {
        const [first, twin, last] = addPagePagination(
            [dated('one', 1), dated('one', 2), dated('three', 3)],
            CONFIG,
        ).map(({ meta }) => meta.pagePagination)

        expect(first).toEqual({ previous: false, next: { href: '/blog/one.html', name: 'one' } })
        expect(twin).toEqual({
            previous: { href: '/blog/one.html', name: 'one' },
            next: { href: '/blog/three.html', name: 'three' },
        })
        expect(last).toEqual({ previous: { href: '/blog/one.html', name: 'one' }, next: false })
    })

    it('links only pages of the same directory', () => {
        const result = addPagePagination(
            [
                dated('a', 1),
                dated('b', 2),
                dated('x', 1, undefined, { href: '/docs/x.html', dirname: '/docs' }),
                dated('y', 2, undefined, { href: '/docs/y.html', dirname: '/docs' }),
                dated('alone', 1, undefined, { href: '/alone.html', dirname: '/' }),
            ],
            CONFIG,
        )

        expect(chain(result, '/blog')).toEqual(['a', 'b'])
        expect(chain(result, '/docs')).toEqual(['x', 'y'])
        expect(result[4].meta.pagePagination).toEqual({ previous: false, next: false })
    })

    it('uses the page title as the link name, undefined when there is none', () => {
        const [first] = addPagePagination([dated('a', 1), dated('b', 2, undefined, { title: undefined })], CONFIG)

        expect(first.meta.pagePagination.next).toEqual({ href: '/blog/b.html', name: undefined })
    })

    it('keeps the content, every other meta key and what else a page carries, and changes no page it was given', () => {
        const pagesData = [{ ...dated('a', 1, undefined, { lang: 'de', tags: ['x'] }), extra: 1 }, dated('b', 2)]
        const before = structuredClone(pagesData)
        const [first] = addPagePagination(pagesData, CONFIG)

        expect(first).toMatchObject({ content: '<h1>a</h1>', extra: 1 })
        expect(first.meta).toMatchObject({ title: 'a', href: '/blog/a.html', dirname: '/blog', lang: 'de', tags: ['x'] })
        expect(pagesData).toEqual(before)
    })

    it('gives two pages their own link objects', () => {
        const [first, , last] = addPagePagination([dated('a', 1), dated('b', 2), dated('c', 3)], CONFIG)

        expect(first.meta.pagePagination.next).toEqual(last.meta.pagePagination.previous)
        expect(first.meta.pagePagination.next).not.toBe(last.meta.pagePagination.previous)
    })
})

describe('sibling ordering', () => {
    // Regression: the first comparator fell back to dates whenever *either*
    // page lacked an order, which is not transitive. This exact triple gave
    // a<b, b<c and c<a, and the same three pages sorted three different ways
    // depending only on the order fs.readdir returned them in.
    describe('when only some pages define pagination_order', () => {
        const pages = [dated('a', 1, '2024-03-01'), dated('b', 2, '2024-01-01'), dated('c', undefined, '2024-02-01')]

        it('produces the same order for every input permutation', () => {
            stableOrder(pages)
        })

        it('places explicitly ordered pages before unordered ones', () => {
            expect(order(pages).titles).toEqual(['a', 'b', 'c'])
        })
    })

    it('is stable across permutations with a larger mixed set', () => {
        const pages = [
            dated('w', 2, '2024-05-01'),
            dated('x', undefined, '2024-01-01'),
            dated('y', 1, '2024-06-01'),
            dated('z', undefined, '2024-04-01'),
        ]

        // ordered pages first by order (y=1, w=2), then unordered by date (x=Jan, z=Apr)
        expect(stableOrder(pages)).toEqual(['y', 'w', 'x', 'z'])
    })

    // Regression: the guard was `a.meta[op] && b.meta[op]`, so a legitimate
    // `pagination_order: 0` was falsy and fell through to the date.
    it('treats pagination_order: 0 as a real value, not as absent', () => {
        expect(stableOrder([dated('one', 1, '2024-01-01'), dated('zero', 0, '2024-12-01'), dated('two', 2, '2024-02-01')]))
            .toEqual(['zero', 'one', 'two'])
    })

    it('treats an empty pagination_order as absent', () => {
        expect(stableOrder([dated('none', null, '2024-01-01'), dated('one', 1, '2024-12-01')])).toEqual(['one', 'none'])
    })

    it('orders pages with no order at all by date, the oldest first', () => {
        const pages = [
            dated('late', undefined, '2024-03-01'),
            dated('early', undefined, '2024-01-01'),
            dated('mid', undefined, '2024-02-01'),
        ]

        expect(stableOrder(pages)).toEqual(['early', 'mid', 'late'])
    })

    it('orders by the published date before createdAt', () => {
        const birth = new Date('2026-11-30T08:00:00Z')
        const pages = [
            dated('c', undefined, birth, { published: '2024-03-01' }),
            dated('a', undefined, birth, { date: new Date('2024-01-01') }),
            dated('b', undefined, birth, { datePublished: '2024-02-01T09:00:00Z' }),
            dated('d', undefined, birth),
        ]

        expect(stableOrder(pages)).toEqual(['a', 'b', 'c', 'd'])
        expect(order(pages).warnings).toEqual([])
    })

    it('orders pages with the same order value by date', () => {
        expect(stableOrder([dated('late', 1, '2024-03-01'), dated('early', 1, '2024-01-01'), dated('first', 0, '2024-06-01')]))
            .toEqual(['first', 'early', 'late'])
    })

    it('breaks ties on href so equal keys are still deterministic', () => {
        expect(stableOrder([dated('b', 1, '2024-01-01'), dated('a', 1, '2024-01-01')])).toEqual(['a', 'b'])
        expect(stableOrder([dated('b'), dated('a'), dated('c')])).toEqual(['a', 'b', 'c'])
    })

    // By character code, the same on every machine. A locale-aware
    // comparison puts `apple` before `Zebra` and `ärger` before `zoo`.
    it('breaks ties on href by character code', () => {
        expect(stableOrder([dated('apple'), dated('Zebra'), dated('zoo'), dated('ärger'), dated('a_b'), dated('a-b')]))
            .toEqual(['Zebra', 'a-b', 'a_b', 'apple', 'zoo', 'ärger'])
    })

    // Bug: the dates were read with `new Date(value)`, so a time without an
    // offset meant another moment on every machine. In Los Angeles `night`
    // came out after `utc`.
    it('gives the same order in every time zone', () => {
        const pages = [dated('utc', undefined, '2024-01-02T03:00:00Z'), dated('night', undefined, '2024-01-01 23:30')]

        for (const zone of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
            vi.stubEnv('TZ', zone)

            expect(stableOrder(pages)).toEqual(['night', 'utc'])
        }
    })

    it('puts pages without a usable date last, by href, and warns about each unreadable one once', () => {
        const pages = [
            dated('good', undefined, '2024-01-01'),
            dated('missing'),
            dated('bogus', undefined, 'not-a-date'),
            dated('german', undefined, '5.1.2024', { date: '5.1.2024' }),
        ]

        expect(stableOrder(pages)).toEqual(['good', 'bogus', 'german', 'missing'])
        expect(order(pages).warnings.toSorted()).toEqual([
            '/blog/bogus.html: ignoring createdAt "not-a-date", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
            '/blog/german.html: ignoring date "5.1.2024", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    // `published: true` is a draft flag on some sites: it is no date and
    // no mistake, so the page is ordered by `createdAt` without a word.
    it('orders a page with a boolean published by createdAt, silently', () => {
        const { titles, warnings } = order([
            dated('late', undefined, '2024-03-01', { published: true }),
            dated('early', undefined, '2024-01-01', { published: false }),
            dated('first', undefined, '2023-01-01', { date: '2023-01-01', published: true }),
        ])

        expect(titles).toEqual(['first', 'early', 'late'])
        expect(warnings).toEqual([])
    })

    // Core copies a truthy `date` into `createdAt`, so `date: true` arrives
    // with `createdAt: true`: the flag under `date` is skipped, the copy is
    // no date and warns under its own name. A boolean `datePublished` and a
    // `date: false` (which core does not copy) are silent.
    it('warns about date: true as createdAt true and orders the page last', () => {
        const pages = [
            dated('flag', undefined, true, { date: true }),
            dated('late', undefined, '2024-03-01', { datePublished: true }),
            dated('early', undefined, '2024-01-01', { datePublished: false, date: false }),
        ]

        expect(stableOrder(pages)).toEqual(['early', 'late', 'flag'])
        expect(order(pages).warnings).toEqual([
            '/blog/flag.html: ignoring createdAt true, expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    // A `published` that is neither a date nor a flag is still a mistake.
    it('warns about a published that is text but no date', () => {
        const { titles, warnings } = order([
            dated('late', undefined, '2024-03-01', { published: 'yes' }),
            dated('early', undefined, '2024-01-01'),
        ])

        expect(titles).toEqual(['early', 'late'])
        expect(warnings).toEqual([
            '/blog/late.html: ignoring published "yes", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('orders a page whose createdAt is null after the dated ones, silently', () => {
        const { titles, warnings } = order([
            dated('none', undefined, null),
            dated('b', undefined, '2024-02-01'),
            dated('a', undefined, '2024-03-01'),
        ])

        expect(titles).toEqual(['b', 'a', 'none'])
        expect(warnings).toEqual([])
    })

    it.each([
        ['an offset without a colon', '2026-10-01T09:30:00+0200'],
        ['a lowercase t and z', '2026-10-01t09:30:00z'],
        ['a bare year', '2026'],
        ['a year and a month', '2026-10'],
    ])('takes %s for no date', (_, value) => {
        const { titles, warnings } = order([
            dated('odd', undefined, undefined, { date: value, createdAt: value }),
            dated('plain', undefined, '2027-01-01'),
        ])

        expect(titles).toEqual(['plain', 'odd'])
        expect(warnings).toEqual([
            `/blog/odd.html: ignoring date ${JSON.stringify(value)}, `
                + 'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('does not read a date that decides nothing', () => {
        const pages = [dated('one', 1, 'not-a-date'), dated('two', 2, 'not-a-date'), dated('alone', undefined, 'x', { dirname: '/x' })]

        expect(order(pages)).toEqual({ titles: ['one', 'two'], warnings: [] })
    })

    // Regression: the comparator returned `aOrder - bOrder`, which is NaN for
    // a non-numeric order, and these three pages came back in a different
    // order for each of the six input permutations.
    it('orders non-numeric pagination_order deterministically', () => {
        expect(stableOrder([dated('a', 'intro', '2024-01-01'), dated('b', 'setup', '2024-02-01'), dated('c', 'zed', '2024-03-01')]))
            .toEqual(['a', 'b', 'c'])
    })

    it('still compares numeric strings as numbers, not as text', () => {
        // Text order would be 1, 10, 2.
        expect(stableOrder([dated('ten', '10', '2024-01-01'), dated('two', '2', '2024-02-01'), dated('one', '1', '2024-03-01')]))
            .toEqual(['one', 'two', 'ten'])
    })

    it('orders a number before text that starts with a letter', () => {
        expect(stableOrder([dated('num', 1, '2024-01-01'), dated('text', 'intro', '2024-02-01'), dated('other', 'setup', '2024-03-01')]))
            .toEqual(['num', 'text', 'other'])
    })

    // Bug until 2.4.0: a number and text compared as text, so '9' was
    // before '10' (numbers), '10' before '1a' and '1a' before '9' (text): a
    // cycle, and the chain followed the order the files were read in. Every
    // number now comes before every text.
    it('gives one order when numeric text and other text are mixed: numbers first', () => {
        expect(stableOrder([dated('ten', '10'), dated('nine', '9'), dated('one-a', '1a')]))
            .toEqual(['nine', 'ten', 'one-a'])
        expect(stableOrder([dated('hash', '#one'), dated('nine', 9), dated('intro', 'intro'), dated('two', '2'), dated('none')]))
            .toEqual(['two', 'nine', 'hash', 'intro', 'none'])
    })

    // 2.4.0 compared a number and text with `localeCompare`, where every
    // punctuation mark and symbol sorts before a digit: `_draft` came
    // before `2`. Whatever the text starts with, the number is first now.
    it('orders a number before text that starts with a punctuation mark or symbol', () => {
        const texts = [' x', '!x', '#x', '-x', '.x', ':x', '=x', '@x', '[x', '_draft', '~x', '★']

        for (const text of texts) {
            expect(stableOrder([dated('text', text), dated('two', 2)])).toEqual(['two', 'text'])
        }
        expect(stableOrder([dated('tilde', '~x'), dated('draft', '_draft'), dated('two', 2), dated('at', '@x'), dated('ten', '10')]))
            .toEqual(['two', 'ten', 'at', 'draft', 'tilde'])
    })

    // `Number()` reads a boolean as 1 or 0, so it sorts with the numbers.
    it('orders a boolean order value with the numbers, before text', () => {
        expect(stableOrder([dated('apple', 'apple'), dated('go', 'go'), dated('yes', true), dated('two', 2), dated('no', false)]))
            .toEqual(['no', 'yes', 'two', 'apple', 'go'])
    })

    it('orders text values by character code', () => {
        expect(stableOrder([dated('a', 'alpha'), dated('z', 'Zed'), dated('ae', 'ärger'), dated('zb', 'zebra')]))
            .toEqual(['z', 'a', 'zb', 'ae'])
    })

    it('orders negative numbers and fractions by size', () => {
        expect(stableOrder([dated('half', 1.5), dated('quarter', 1.25), dated('minus', -1), dated('zero', '0')]))
            .toEqual(['minus', 'zero', 'quarter', 'half'])
    })

    // An unreadable `createdAt` that is not core's copy of `date` warns,
    // also when it is a boolean; core's copy of an unreadable `date` warns
    // once, as `date`.
    it('warns once per page about a createdAt or a date it cannot read', () => {
        const { titles, warnings } = order([
            dated('good', undefined, '2024-01-01'),
            dated('flag', undefined, true),
            dated('copy', undefined, 'March 3, 2024', { date: 'March 3, 2024' }),
            dated('next', undefined, '5.1.2024', { date: '5.1.2024', published: '2024-01-07' }),
        ])

        expect(titles).toEqual(['good', 'next', 'copy', 'flag'])
        expect(warnings.sort()).toEqual([
            '/blog/copy.html: ignoring date "March 3, 2024", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
            '/blog/flag.html: ignoring createdAt true, expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
            '/blog/next.html: ignoring date "5.1.2024", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('does not warn through console.warn when no logger is given', () => {
        const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})

        try {
            addPagePagination([dated('a', undefined, 'not-a-date'), dated('b', undefined, 'x')], CONFIG)
            expect(spy).not.toHaveBeenCalled()
        } finally {
            spy.mockRestore()
        }
    })

    // Regression: core writes a page to public/ only if its frontmatter has a
    // `layout`, so a layout-less sibling was linked to a URL that does not
    // exist. nera-plugin-stacks recommends omitting `layout`.
    it('does not link to siblings that have no layout', () => {
        const pages = [dated('first', 1), dated('draft', 2, undefined, { layout: undefined }), dated('last', 3)]

        expect(order(pages).titles).toEqual(['first', 'last'])
    })

    it('gives a layout-less page itself no pagination', () => {
        const result = addPagePagination([dated('first', 1), dated('draft', 2, undefined, { layout: undefined })], CONFIG)

        expect(result.map(({ meta }) => meta.pagePagination)).toEqual([
            { previous: false, next: false },
            { previous: false, next: false },
        ])
    })

    it('leaves a page without an href out of the chain', () => {
        const result = addPagePagination([dated('first', 1), dated('nowhere', 2, undefined, { href: undefined }), dated('last', 3)], CONFIG)

        expect(result.map(({ meta }) => meta.pagePagination)).toEqual([
            { previous: false, next: { href: '/blog/last.html', name: 'last' } },
            { previous: false, next: false },
            { previous: { href: '/blog/first.html', name: 'first' }, next: false },
        ])
    })

    // Core renders a page only when `layout` names a template.
    it('leaves a page whose layout is no text out of the chain', () => {
        const pages = [dated('first', 1), dated('odd', 2, undefined, { layout: true }), dated('blank', 3, undefined, { layout: ' ' })]

        expect(order(pages).titles).toEqual(['first'])
    })

    it('gives a page object without meta an empty pagination instead of throwing', () => {
        const [first, bare] = addPagePagination([dated('first', 1), { content: 'x' }], CONFIG)

        expect(first.meta.pagePagination).toEqual({ previous: false, next: false })
        expect(bare).toEqual({ content: 'x', meta: { pagePagination: { previous: false, next: false } } })
    })

    it('orders by the configured frontmatter key', () => {
        const pages = [
            doc('second', { weight: 2, pagination_order: 1, createdAt: '2024-01-01' }),
            doc('first', { weight: 1, pagination_order: 2, createdAt: '2024-12-01' }),
        ]

        expect(stableOrder(pages, { order_property: 'weight' })).toEqual(['first', 'second'])
        expect(stableOrder(pages)).toEqual(['second', 'first'])
    })
})
