import { cpSync, createReadStream, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/* The elevation grids are data, not imports: 22 MB of base64 that the page
   fetches at runtime, so it has to exist as a URL. The package ships them
   (`earth-geo-data/data`), and copying them into public/ would make a second
   source of truth — one that goes stale the moment a dataset is regenerated.
   So: serve the installed package's folder in dev, copy it into dist on build. */
const DATASETS = '/data/earthGeoData/';

function earthGeoData(): Plugin {
  const require = createRequire(import.meta.url);
  const root = join(dirname(require.resolve('earth-geo-data/package.json')), 'data');
  let outDir = 'dist';

  return {
    name: 'earth-geo-data',

    configResolved(config) {
      outDir = config.build.outDir;
    },

    configureServer(server) {
      // registered here, so it runs before Vite's own static handler
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? '';
        if (!url.startsWith(DATASETS)) return next();

        /* Anything under this prefix is a dataset or it is nothing. Falling
           through to Vite would answer a typo with index.html and a 200, and the
           decoder would report a JSON syntax error at character 0 instead of a
           file that is not there. */
        const notFound = () => {
          response.statusCode = 404;
          response.setHeader('Content-Type', 'text/plain; charset=utf-8');
          response.end(`no such dataset: ${url}`);
        };

        const path = decodeURIComponent(url.slice(DATASETS.length).split('?')[0]);
        const file = join(root, path);
        // `..` must not escape the package
        if (!file.startsWith(root + sep)) return notFound();

        const stats = statSync(file, { throwIfNoEntry: false });
        if (!stats?.isFile()) return notFound();

        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('Content-Length', stats.size);
        createReadStream(file).pipe(response);
      });
    },

    /* Only the manifest and the terrain grid main.ts loads. The package also
       ships etopo and landcover (another ~50 MB) that this page never fetches. */
    closeBundle() {
      const target = join(outDir, 'data/earthGeoData');
      cpSync(join(root, 'index.json'), join(target, 'index.json'));
      cpSync(join(root, 'terrain'), join(target, 'terrain'), { recursive: true });
    },
  };
}

export default defineConfig(({ command }) => ({
  plugins: [earthGeoData()],

  /* GitHub Pages serves this repo at /planes3d/, so the build's URLs need that
     prefix. Dev stays at / so the dataset middleware above keeps matching. */
  base: command === 'build' ? '/planes3d/' : '/',

  /* main.ts awaits its data at the top level — the elevation grid and the
     thirteen aircraft models have to be in hand before the first frame is
     drawn, and there is no reason to wrap the whole file in an async main()
     to say so. Top-level await is Chrome 89 / Safari 15 / Firefox 89; the
     default esbuild target here is older than that, so name the target. */
  build: {
    target: 'esnext',
  },
  server: {
    port: 3000,
    host: true,
    allowedHosts: true,
  },
}));
