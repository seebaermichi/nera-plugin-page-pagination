import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadYaml } from '@nera-static/test-utils'
import { defaults, normalizeConfig } from '../src/config.js'
import { ROOT } from './helpers.js'

// `nera add page-pagination` copies this file into a site that has none, so
// it must change nothing: it lists the one key with its default.
const shipped = path.join(ROOT, 'config/page-pagination.yaml')

describe('config/page-pagination.yaml', () => {
    it('lists every key with its default', () => {
        expect(loadYaml(shipped)).toEqual(defaults())
    })

    it('reads without a warning', () => {
        const warnings = []

        expect(normalizeConfig(loadYaml(shipped), { warn: (message) => warnings.push(message) })).toEqual(defaults())
        expect(warnings).toEqual([])
    })
})

describe('README.md', () => {
    it('shows the shipped config file as it is', () => {
        const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf-8')

        expect(readme).toContain(`\`\`\`yaml\n${fs.readFileSync(shipped, 'utf-8')}\`\`\``)
    })
})

describe('package.json files', () => {
    // index.js imports src/, so a tarball without it fails on import.
    it('ships the config, the entry point, src/ and the view with its bin', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'))

        expect(pkg.files).toEqual(expect.arrayContaining(['bin', 'config', 'index.js', 'src', 'views']))
    })
})
