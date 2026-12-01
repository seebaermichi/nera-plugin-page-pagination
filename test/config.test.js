import { beforeEach, describe, expect, it } from 'vitest'
import { createLogger } from '@nera-static/plugin-utils/log'
import { captureConsole, tempDir, writeFiles } from '@nera-static/test-utils'
import { defaults, loadConfig, normalizeConfig } from '../src/config.js'

// The plugin's own logger, so the warnings read exactly as a build prints them.
const { warn } = createLogger('plugin-page-pagination')
const normalize = (raw) => normalizeConfig(raw, { warn })

const PREFIX = '⚠️ plugin-page-pagination: config/page-pagination.yaml: '

let warnings

beforeEach(() => {
    warnings = captureConsole('warn')
})

describe('normalizeConfig', () => {
    it('returns the defaults for an empty or missing config', () => {
        expect(normalize({})).toEqual(defaults())
        expect(normalize(null)).toEqual(defaults())
        expect(normalize(undefined)).toEqual(defaults())
        expect(warnings()).toEqual([])
    })

    it('defaults to the key the README documents', () => {
        expect(defaults()).toEqual({ order_property: 'pagination_order' })
    })

    it('takes another frontmatter key for the order', () => {
        expect(normalize({ order_property: 'weight' })).toEqual({ order_property: 'weight' })
        expect(warnings()).toEqual([])
    })

    it('trims the key', () => {
        expect(normalize({ order_property: ' weight ' })).toEqual({ order_property: 'weight' })
        expect(warnings()).toEqual([])
    })

    it('treats a key that is present but empty like an absent one', () => {
        expect(normalize({ order_property: null })).toEqual(defaults())
        expect(warnings()).toEqual([])
    })

    it('warns about an order_property that is no text and keeps the default', () => {
        for (const value of [5, true, false, 0, '', '  ', ['a', 'b'], { a: 1 }]) {
            expect(normalize({ order_property: value })).toEqual(defaults())
        }
        expect(warnings()).toEqual(
            ['5', 'true', 'false', '0', '""', '"  "', '["a","b"]', '{"a":1}'].map(
                (shown) => `${PREFIX}invalid order_property ${shown}, using "pagination_order"`,
            ),
        )
    })

    it('warns about an unknown key and ignores it', () => {
        expect(normalize({ order: 'x', constructor: 'y', order_property: 'z' })).toEqual({ order_property: 'z' })
        expect(warnings()).toEqual([
            `${PREFIX}ignoring unknown key "order"`,
            `${PREFIX}ignoring unknown key "constructor"`,
        ])
    })

    it('warns about a file whose top level is no mapping and uses the defaults', () => {
        expect(normalize(['a'])).toEqual(defaults())
        expect(normalize('abc')).toEqual(defaults())
        expect(warnings()).toEqual([
            `${PREFIX}expected a mapping at the top level, using defaults`,
            `${PREFIX}expected a mapping at the top level, using defaults`,
        ])
    })

    it('hands out a fresh copy of the defaults every time', () => {
        const first = defaults()
        first.order_property = 'changed'

        expect(defaults().order_property).toBe('pagination_order')
        expect(normalize({}).order_property).toBe('pagination_order')
    })
})

describe('loadConfig', () => {
    const site = (files) => writeFiles(tempDir('page-pagination-config-'), files)

    it('reads config/page-pagination.yaml below cwd', () => {
        const cwd = site({ 'config/page-pagination.yaml': 'order_property: weight\n' })

        expect(loadConfig({ cwd, warn })).toEqual({ order_property: 'weight' })
        expect(warnings()).toEqual([])
    })

    it.each([
        ['is missing', {}],
        ['is empty', { 'config/page-pagination.yaml': '' }],
        // What the package shipped up to 2.4.0, and `nera add` copied.
        ['holds only comments', { 'config/page-pagination.yaml': '# order_property: pagination_order\n' }],
    ])('returns the defaults, silently, when the file %s', (label, files) => {
        expect(loadConfig({ cwd: site(files), warn })).toEqual(defaults())
        expect(warnings()).toEqual([])
    })

    it('reads the file from app.folders.config, and only from there', () => {
        const cwd = site({
            'settings/page-pagination.yaml': 'order_property: moved\n',
            'config/page-pagination.yaml': 'order_property: left-behind\n',
        })

        expect(loadConfig({ cwd, app: { folders: { config: 'settings' } }, warn })).toEqual({ order_property: 'moved' })
        expect(loadConfig({ cwd, app: { folders: { config: 'other' } }, warn })).toEqual(defaults())
        expect(warnings()).toEqual([])
    })

    it('throws on YAML that does not parse, so the build stops', () => {
        const cwd = site({ 'config/page-pagination.yaml': 'order_property: [unclosed\n' })

        expect(() => loadConfig({ cwd, warn })).toThrow()
    })
})
