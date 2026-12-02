// What the plugin writes to every page: `meta.pagePagination`, the previous
// and the next page of the same directory: pages with an order value first,
// by that value (numbers before text), then by date, then by href. That
// order is a total one, so it never depends on the order core hands the
// pages over in, which is the file system's. The rule itself is
// plugin-utils' (`byValue`, `byOrderDate`), shared with the other plugins
// that order pages.
//
// Runs on Node 20 too: no API newer than that in here.
import { byOrderDate } from '@nera-static/plugin-utils/dates'
import { isRenderedPage } from '@nera-static/plugin-utils/pages'
import { byValue } from '@nera-static/plugin-utils/sort'

/**
 * The comparator for the pages of one directory: pages with a value under
 * `orderProperty` first, by that value (`byValue`: numbers and numeric
 * text by size, then text by character code; `0` is an order, only a
 * missing or empty key is none); then, and among equal values, the older
 * page first, pages without a usable date last; then by href
 * (`byOrderDate`). A page's date is read once, and only when it decides,
 * so a date nothing is ordered by never warns.
 *
 * @param {string} orderProperty the frontmatter key that holds the order
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {(a: { meta: object }, b: { meta: object }) => number}
 */
export function bySiblingOrder(orderProperty, { warn = () => {} } = {}) {
    const byOrder = byValue((page) => page.meta[orderProperty])
    const byPageOrder = byOrderDate({ warn })

    return (a, b) => byOrder(a, b) || byPageOrder(a, b)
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
