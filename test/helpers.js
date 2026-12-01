import path from 'node:path'
import pug from 'pug'

export const ROOT = path.resolve(import.meta.dirname, '..')
export const VIEWS = path.join(ROOT, 'views')

/** Every file the plugin ships under views/, relative to it. */
export const TEMPLATES = ['page-pagination.pug']

/**
 * The shipped template, rendered as it stands in the package.
 *
 * @param {object} [locals] `meta`, `t` and whatever else a layout passes on
 * @returns {string}
 */
export function renderTemplate(locals = {}) {
    return pug.renderFile(path.join(VIEWS, 'page-pagination.pug'), locals)
}

/**
 * One entry of `pagesData` as core hands it to the hook: a rendered page
 * `/blog/<title>.html`, its title as its name.
 *
 * @param {string} title
 * @param {object} [meta] more frontmatter, such as `pagination_order` or `date`; a key set to `undefined` is left out
 * @returns {{ content: string, meta: object }}
 */
export function doc(title, meta = {}) {
    const page = {
        content: `<h1>${title}</h1>`,
        meta: { title, href: `/blog/${title}.html`, dirname: '/blog', layout: 'layouts/default.pug', ...meta },
    }
    for (const [key, value] of Object.entries(page.meta)) {
        if (value === undefined) delete page.meta[key]
    }
    return page
}

/**
 * The titles of one directory's pages in the order their previous/next
 * links give, which is what a visitor sees: from the page without a
 * previous one, along `next`.
 *
 * @param {Array<{ meta: object }>} result what the hook returned
 * @param {string} [dirname]
 * @returns {string[]}
 */
export function chain(result, dirname = '/blog') {
    const metas = result.map((page) => page.meta).filter((meta) => meta.dirname === dirname && meta.layout)
    const byHref = new Map(metas.map((meta) => [meta.href, meta]))
    const titles = []

    for (let meta = metas.find((item) => item.pagePagination.previous === false); meta;) {
        titles.push(meta.title)
        meta = meta.pagePagination.next ? byHref.get(meta.pagePagination.next.href) : null
    }
    return titles
}

/**
 * Every order of `items`.
 *
 * @template T
 * @param {T[]} items
 * @returns {T[][]}
 */
export function permutations(items) {
    if (items.length <= 1) return [items]
    return items.flatMap((item, index) => (
        permutations(items.toSpliced(index, 1)).map((rest) => [item, ...rest])
    ))
}
