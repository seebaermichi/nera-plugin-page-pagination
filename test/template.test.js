import { describe, expect, it } from 'vitest'
import { renderTemplate } from './helpers.js'

// The shipped view, rendered from a `meta.pagePagination` as the hook writes
// it. Markup and class names are the public contract a site styles against,
// so every expectation is the whole string: these are the bytes 2.4.0
// rendered, before the view moved from 2 to 4 spaces of indentation.

const PREVIOUS = { href: '/docs/a.html', name: 'A & <b>' }
const NEXT = { href: '/docs/c.html', name: 'C' }

const PREVIOUS_LINK = '<a class="page-pagination__link page-pagination__link--previous" href="/docs/a.html">A &amp; &lt;b&gt;</a>'
const NEXT_LINK = '<a class="page-pagination__link page-pagination__link--next" href="/docs/c.html">C</a>'
const nav = (inner, label = 'Pagination') => `<nav class="page-pagination" aria-label="${label}">${inner}</nav>`

const meta = (previous, next) => ({ pagePagination: { previous, next } })

describe('page-pagination.pug', () => {
    it('renders both links in a named <nav>, the previous one first', () => {
        expect(renderTemplate({ meta: meta(PREVIOUS, NEXT) })).toBe(nav(PREVIOUS_LINK + NEXT_LINK))
    })

    it('renders only the previous link on the last page', () => {
        expect(renderTemplate({ meta: meta(PREVIOUS, false) })).toBe(nav(PREVIOUS_LINK))
    })

    it('renders only the next link on the first page', () => {
        expect(renderTemplate({ meta: meta(false, NEXT) })).toBe(nav(NEXT_LINK))
    })

    it('renders an empty <nav> for a page without neighbours', () => {
        expect(renderTemplate({ meta: meta(false, false) })).toBe(nav(''))
    })

    it('names the <nav> through t(), falling back to English', () => {
        const t = (key) => ({ Pagination: 'Seitennavigation' })[key] || key

        expect(renderTemplate({ meta: meta(PREVIOUS, NEXT), t })).toBe(nav(PREVIOUS_LINK + NEXT_LINK, 'Seitennavigation'))
        expect(renderTemplate({ meta: meta(false, false), t: (key) => key })).toBe(nav(''))
    })

    // Regression: the template dereferenced `meta.pagePagination.previous`
    // unguarded. On pages created by a plugin that runs after this one
    // (plugin-tags builds its tag overview pages inside its own getMetaData,
    // and this plugin sorts before it alphabetically) the key is absent, not
    // empty, so the render threw and took the whole build down.
    it('renders an empty <nav> rather than throwing when pagePagination is absent', () => {
        expect(renderTemplate({ meta: { title: 'Generated page' } })).toBe(nav(''))
        expect(renderTemplate({ meta: {} })).toBe(nav(''))
    })

    it('renders an empty <nav> rather than throwing when meta itself is absent', () => {
        expect(renderTemplate({})).toBe(nav(''))
        expect(renderTemplate({ meta: null })).toBe(nav(''))
    })
})
