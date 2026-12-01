import { describe, expect, it, vi } from 'vitest'
import { addPagePagination, compareOrder, orderDate } from '../src/pagination.js'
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

describe('compareOrder', () => {
    it('compares numbers as numbers', () => {
        expect(compareOrder(2, 10)).toBeLessThan(0)
        expect(compareOrder(10, 2)).toBeGreaterThan(0)
        expect(compareOrder(-1, 0)).toBeLessThan(0)
        expect(compareOrder(1.5, 1.25)).toBeGreaterThan(0)
        expect(compareOrder(3, 3)).toBe(0)
    })

    it('compares numeric text as numbers too', () => {
        expect(compareOrder('2', '10')).toBeLessThan(0)
        expect(compareOrder('10', 2)).toBeGreaterThan(0)
        expect(compareOrder('3', 3)).toBe(0)
    })

    it('compares as text, by character code, when one side is no number', () => {
        expect(compareOrder('intro', 'setup')).toBeLessThan(0)
        expect(compareOrder('setup', 'intro')).toBeGreaterThan(0)
        expect(compareOrder('intro', 'intro')).toBe(0)
        expect(compareOrder(1, 'intro')).toBeLessThan(0)
        // Code units, the same on every machine: capitals before lowercase
        // letters, `ä` after `z`. A locale-aware comparison says otherwise.
        expect(compareOrder('Zed', 'alpha')).toBeLessThan(0)
        expect(compareOrder('ärger', 'zebra')).toBeGreaterThan(0)
    })

    it('never returns NaN', () => {
        for (const [a, b] of [['intro', 1], [Infinity, Infinity], [-Infinity, -Infinity], [{}, []], [NaN, NaN], [true, 'x']]) {
            expect(Number.isNaN(compareOrder(a, b))).toBe(false)
        }
        expect(compareOrder(Infinity, Infinity)).toBe(0)
    })
})

describe('orderDate', () => {
    const warned = (meta) => {
        const warnings = []
        const date = orderDate({ href: '/blog/a.html', ...meta }, { warn: (message) => warnings.push(message) })
        return { date: date && date.toISOString(), warnings }
    }

    it('takes createdAt, as core fills it from the file\'s birth time', () => {
        expect(warned({ createdAt: new Date('2024-03-01T10:00:00Z') })).toEqual({
            date: '2024-03-01T10:00:00.000Z',
            warnings: [],
        })
    })

    it.each(['date', 'datePublished', 'published'])('takes %s before createdAt', (key) => {
        expect(warned({ [key]: '2024-01-05', createdAt: new Date('2024-03-01T10:00:00Z') })).toEqual({
            date: '2024-01-05T00:00:00.000Z',
            warnings: [],
        })
    })

    it('reads a time without an offset as UTC, whatever the machine\'s time zone', () => {
        for (const zone of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
            vi.stubEnv('TZ', zone)

            expect(warned({ date: '2024-01-01 23:30', createdAt: '2024-01-01 23:30' }).date).toBe('2024-01-01T23:30:00.000Z')
            expect(warned({ createdAt: '2024-01-01T23:30' }).date).toBe('2024-01-01T23:30:00.000Z')
            expect(warned({ createdAt: '2024-01-01T23:30:00+02:00' }).date).toBe('2024-01-01T21:30:00.000Z')
        }
    })

    it('warns about a date it cannot read and falls back to the next key', () => {
        expect(warned({ date: '5.1.2024', published: '2024-01-07', createdAt: '5.1.2024' })).toEqual({
            date: '2024-01-07T00:00:00.000Z',
            warnings: ['/blog/a.html: ignoring date "5.1.2024", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z'],
        })
    })

    // Core copies an authored `date` into `createdAt`: one value, one warning.
    it('warns once when createdAt is the unreadable date itself', () => {
        expect(warned({ date: 'March 3, 2024', createdAt: 'March 3, 2024' })).toEqual({
            date: null,
            warnings: ['/blog/a.html: ignoring date "March 3, 2024", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z'],
        })
    })

    it('warns about a createdAt it cannot read', () => {
        const expected = (shown) => [
            `/blog/a.html: ignoring createdAt ${shown}, expected a date like 2026-10-01 or 2026-10-01T09:30:00Z`,
        ]

        expect(warned({ createdAt: 'not-a-date' })).toEqual({ date: null, warnings: expected('"not-a-date"') })
        expect(warned({ createdAt: '2024-02-30' })).toEqual({ date: null, warnings: expected('"2024-02-30"') })
        expect(warned({ createdAt: 1704067200000 })).toEqual({ date: null, warnings: expected('1704067200000') })
        expect(warned({ createdAt: new Date('x') })).toEqual({ date: null, warnings: expected('an invalid date') })
    })

    it('has no date, silently, for a page without one', () => {
        expect(warned({})).toEqual({ date: null, warnings: [] })
        expect(warned({ createdAt: null, date: '' })).toEqual({ date: null, warnings: [] })
    })
})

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

    // `published: true` is a draft flag on some sites. `pageDate` reads the
    // key as a date, so the flag warns (once per page, when the date
    // decides) and the page falls back to `createdAt`. README and CHANGELOG
    // say so.
    it('warns about a boolean published and orders the page by createdAt', () => {
        const { titles, warnings } = order([
            dated('late', undefined, '2024-03-01', { published: true }),
            dated('early', undefined, '2024-01-01', { published: false }),
            // With a `date`, `published` is never read.
            dated('first', undefined, '2023-01-01', { date: '2023-01-01', published: true }),
        ])

        expect(titles).toEqual(['first', 'early', 'late'])
        expect(warnings.sort()).toEqual([
            '/blog/early.html: ignoring published false, expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
            '/blog/late.html: ignoring published true, expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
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

    // Known, and the same in 2.4.0: numbers compare as numbers ('9' before
    // '10'), a number and text as text ('10' before '1a', '1a' before '9').
    // That is a cycle, so the chain follows the order the pages come in. The
    // README says not to mix the two styles; this pins that nothing claims
    // more. When the order is made total, this test changes with it.
    it('depends on the input order when numeric text and other text are mixed', () => {
        const pages = [dated('ten', '10'), dated('nine', '9'), dated('one-a', '1a')]
        const orders = new Set(permutations(pages).map((input) => order(input).titles.join(',')))

        expect(compareOrder('9', '10')).toBeLessThan(0)
        expect(compareOrder('10', '1a')).toBeLessThan(0)
        expect(compareOrder('1a', '9')).toBeLessThan(0)
        expect(orders.size).toBeGreaterThan(1)
        // Every page is still in every chain, once.
        for (const titles of orders) expect(titles.split(',').sort()).toEqual(['nine', 'one-a', 'ten'])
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
