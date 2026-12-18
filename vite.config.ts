import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        // Keep shared geometry code cacheable when scenery or controls change.
        codeSplitting: {
          groups: [{ name: 'three-core', test: /three[\\/]build[\\/]three\.core\.js$/ }],
        },
      },
    },
  },
})
