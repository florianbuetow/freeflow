import { build } from 'vite'

await build({
  configFile: false,
  publicDir: false,
  logLevel: 'info',
  build: {
    emptyOutDir: true,
    outDir: 'dist/server',
    ssr: true,
    lib: {
      entry: { main: 'src/server/main.ts' },
      formats: ['es'],
      fileName: (_format, name) => name + '.js',
    },
    rollupOptions: {
      external: [/^node:/, /^[^./]/],
    },
  },
})
