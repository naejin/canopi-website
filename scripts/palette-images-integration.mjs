// Astro integration that installs the pinned WebP plant photos (src/data/palette-images-release.json)
// into gitignored public/data/consortium/images/ before `astro build` (or from cache on `astro dev`).
import { ensurePaletteImages } from './install-palette-images.mjs';

/** @param {{ ensure?: typeof ensurePaletteImages }} [options] @returns {import('astro').AstroIntegration} */
export function paletteImages({ ensure = ensurePaletteImages } = {}) {
  return {
    name: 'canopi:palette-images',
    hooks: {
      'astro:config:setup': async ({ command, logger }) => {
        const log = (/** @type {string} */ msg) => (msg.startsWith('warning:') ? logger.warn(msg.slice(9)) : logger.info(msg));
        if (command === 'build') {
          await ensure({ log });
        } else if (command === 'dev') {
          await ensure({ log, allowDownload: false }).catch((err) => {
            logger.warn(`${err.message} Run \`npm run install:palette-images\` once to cache WebP plant photos for dev.`);
          });
        }
      },
    },
  };
}
