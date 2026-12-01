// What the plugin writes to every page: `meta.pagePagination`, the previous
// and the next page of the same directory: pages with an order value first,
// by that value, then by date, then by href. With order values that are all
// numbers (or numeric text) or all text, that order is a total one, so it
// never depends on the order core hands the pages over in, which is the file
// system's. With numbers and text mixed in one directory it is not (see
// `compareOrder`), and the chain can then depend on that order.
//
// Runs on Node 20 too: no API newer than that in here.
import { byDate, pageDate, toDate } from '@nera-static/plugin-utils/dates'
import { isRenderedPage } from '@nera-static/plugin-utils/pages'
import { byHref, byString } from '@nera-static/plugin-utils/sort'

// `pagination_order: 0` is an order; only a missing or empty key is none.
const isSet = (value) => value !== undefined && value !== null

/**
 * Compares two order values. Numbers and numeric text (`'10'`) compare as
 * numbers, so 2 comes before 10. When one of the two is no number
 * (`intro`), both compare as text, by character code: subtracting them
 * would be NaN, which leaves `Array.prototype.sort` without an order.
 *
 * Not transitive when the two kinds mix: `'9'` is before `'10'` (numbers),
 * `'10'` before `'1a'` and `'1a'` before `'9'` (text). Within one kind it is.
 *
 * @param {unknown} a
 * @param {unknown} b
 * @returns {number} negative, 0 or positive, for `Array.prototype.sort`
 */
export function compareOrder(a, b) {
    const left = Number(a)
    const right = Number(b)

    if (Number.isNaN(left) || Number.isNaN(right)) return byString(String(a), String(b))
    return left === right ? 0 : left - right
}

/**
 * The date a page is ordered by: its published date (`date`,
 * `datePublished`, `published`; see `pageDate`), else `createdAt`, which
 * core fills from the frontmatter or from the file's birth time. Read as
 * UTC when it names no offset, so the order is the same on every machine.
 * A value that is no date warns and is not used.
 *
 * @param {object} meta the page's `meta`
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {Date | null} `null` for a page without a usable date
 */
export function orderDate(meta, { warn = () => {} } = {}) {
    const published = pageDate(meta, 'published', { warn })
    if (published) return published

    const created = toDate(meta.createdAt)
    // Core copies `date` into `createdAt` when the frontmatter has no
    // `createdAt`: `pageDate` has warned about that value already.
    if (!created && isSet(meta.createdAt) && meta.createdAt !== meta.date) {
        const shown = meta.createdAt instanceof Date ? 'an invalid date' : JSON.stringify(meta.createdAt)
        warn(
            `${meta.href}: ignoring createdAt ${shown}, ` +
                'expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        )
    }
    return created
}

/**
 * The comparator for the pages of one directory: pages with a value under
 * `orderProperty` first, by that value; then, and among equal values, the
 * older page first, pages without a usable date last; then by href. A
 * page's date is read once, and only when it decides, so a date nothing is
 * ordered by never warns.
 *
 * @param {string} orderProperty the frontmatter key that holds the order
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {(a: { meta: object }, b: { meta: object }) => number}
 */
export function bySiblingOrder(orderProperty, { warn } = {}) {
    const dates = new Map()
    const dateOf = (page) => {
        if (!dates.has(page)) dates.set(page, orderDate(page.meta, { warn }))
        return dates.get(page)
    }
    const byOrderDate = byDate(dateOf)

    return (a, b) => {
        const aOrder = a.meta[orderProperty]
        const bOrder = b.meta[orderProperty]

        if (isSet(aOrder) !== isSet(bOrder)) return isSet(aOrder) ? -1 : 1
        return (isSet(aOrder) && compareOrder(aOrder, bOrder)) || byOrderDate(a, b) || byHref(a, b)
    }
}

// The pages of each directory, in the order given. A plain loop, not
// `Map.groupBy`, which Node 20 does not have.
function byDirectory(pages) {
    const directories = new Map()

    for (const page of pages) {
        const siblings = directories.get(page.meta.dirname)
        if (siblings) siblings.push(page)
        else directories.set(page.meta.dirname, [page])
    }
    return [...directories.values()]
}

// A neighbour as the template renders it, `false` at either end of the chain.
const neighbour = (page) => (page ? { href: page.meta.href, name: page.meta.title } : false)

/**
 * Every page with its `meta.pagePagination`: `{ previous, next }`, each the
 * neighbour's `{ href, name }` or `false`. Only pages core renders (a
 * `layout` and an `href`) are linked and get neighbours: a page without a
 * layout is never written to public/, so a link to it would lead nowhere.
 *
 * @param {Array<{ meta: object }>} pagesData every page of the build
 * @param {{ order_property: string }} config the normalized config
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {Array<{ meta: object }>} new page objects, the given ones untouched
 */
export function addPagePagination(pagesData, config, { warn } = {}) {
    const compare = bySiblingOrder(config.order_property, { warn })
    const rendered = pagesData.filter((page) => isRenderedPage(page.meta))
    const neighbours = new Map()

    for (const siblings of byDirectory(rendered)) {
        siblings.sort(compare).forEach((page, index, chain) => {
            neighbours.set(page, { previous: neighbour(chain[index - 1]), next: neighbour(chain[index + 1]) })
        })
    }

    return pagesData.map((page) => ({
        ...page,
        meta: { ...page.meta, pagePagination: neighbours.get(page) ?? { previous: false, next: false } },
    }))
}
