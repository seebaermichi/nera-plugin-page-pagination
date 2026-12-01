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
