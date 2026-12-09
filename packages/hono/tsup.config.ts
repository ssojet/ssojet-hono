import { defineConfig } from 'tsup'

const shared = {
  entry: ['src/index.ts'],
  dts: true,
  target: 'es2022',
  platform: 'neutral',
  external: ['hono', '@ssojet/server-js'],
} as const

export default defineConfig([
  { ...shared, format: ['esm'], clean: true },
  { ...shared, format: ['cjs'] },
])
