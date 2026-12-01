// The plugin's config: config/page-pagination.yaml in the site, its one key
// optional. The readers of @nera-static/plugin-utils/config merge the file
// over defaults() key by key and warn about an unknown key or a bad value,
// which then keeps its default rather than failing the build.
import { createConfigReader, loadPluginConfig } from '@nera-static/plugin-utils/config'
import { isText } from '@nera-static/plugin-utils/values'

/** The config file's name in the site's config folder, without `.yaml`. */
export const CONFIG_NAME = 'page-pagination'

/** The config file as the site owner knows it, the prefix of every config warning. */
export const CONFIG_FILE = `config/${CONFIG_NAME}.yaml`

// The frontmatter key that orders the pages of a directory. A site without
// the file gets it too.
const DEFAULTS = Object.freeze({
    order_property: 'pagination_order',
})

const READERS = {
    // The name of a frontmatter key: trimmed text. A bad value warns and
    // keeps the default.
    order_property: (value, current, reader) => (
        isText(value) ? value.trim() : reader.bad('order_property', value, current)
    ),
}

/** The full default config, a fresh copy on every call. */
export function defaults() {
    return structuredClone(DEFAULTS)
}

/**
 * The config from a parsed config/page-pagination.yaml: defaults() with
 * every valid key of `raw` over it. Pure apart from warnings;
 * `normalizeConfig({})` is the full default config.
 *
 * @param {unknown} raw the parsed file (`{}` when it is missing)
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {{ order_property: string }}
 */
export function normalizeConfig(raw, { warn } = {}) {
    return createConfigReader({ file: CONFIG_FILE, defaults: DEFAULTS, readers: READERS, warn }).normalize(raw)
}

/**
 * The site's config: config/page-pagination.yaml below `cwd`, in
 * `app.folders.config` when the build uses another config folder. Called
 * inside the hook, not at module scope, so each build (and each test) sees
 * the current file.
 *
 * @param {{ cwd?: string, app?: object, warn?: (message: string) => void }} [options]
 * @returns {ReturnType<typeof normalizeConfig>}
 */
export function loadConfig({ cwd = process.cwd(), app, warn } = {}) {
    return normalizeConfig(loadPluginConfig(CONFIG_NAME, { cwd, app }), { warn })
}
