// @nera-static/plugin-page-pagination — previous and next links between the
// pages of a directory.
//
// `getMetaData` reads config/page-pagination.yaml from the site (one optional
// key, the frontmatter key that orders the pages) and writes
// `meta.pagePagination` to every page: the page before and the page after it
// in its directory. The shipped template renders the two links. The hook is
// synchronous; the work lives in src/.
import { createLogger } from '@nera-static/plugin-utils/log'
import { loadConfig } from './src/config.js'
import { addPagePagination } from './src/pagination.js'

const log = createLogger('plugin-page-pagination')

/**
 * Adds `meta.pagePagination` to every page, keeping everything else of the page.
 *
 * @param {{ app?: object, pagesData?: Array<{ content: string, meta: object }> }} [data]
 * @returns {Array<{ content: string, meta: object }>}
 */
export function getMetaData({ app = {}, pagesData = [] } = {}) {
    if (!Array.isArray(pagesData)) return []

    const config = loadConfig({ app, warn: log.warn })
    return addPagePagination(pagesData, config, { warn: log.warn })
}
