import {defineConfig} from 'vite';
import {offlineBundlePlugin} from './scripts/build-offline.mjs';
export default defineConfig({base:'./',plugins:[offlineBundlePlugin()],build:{target:'es2022',chunkSizeWarningLimit:2000},worker:{format:'es'}});
