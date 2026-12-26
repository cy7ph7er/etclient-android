import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as {
  version?: string;
};
const APP_VERSION = String(pkgJson.version || '0.0.0').trim();

// Verify Android versionName stays in sync with package.json version
const gradlePath = path.resolve(__dirname, 'android/app/build.gradle');
if (fs.existsSync(gradlePath)) {
  const gradleText = fs.readFileSync(gradlePath, 'utf8');
  const match = gradleText.match(/versionName\s+["']([^"']+)["']/);
  if (match && match[1] !== APP_VERSION) {
    throw new Error(
      `Version mismatch: package.json is "${APP_VERSION}" but android/app/build.gradle versionName is "${match[1]}". Keep them in sync.`
    );
  }
}

const PRODUCTION_CSP =
  "default-src 'self' capacitor://localhost https://localhost; img-src 'self' data: blob: https://api2.students.etlab.app https://students.etlab.app https://*.etlab.in https://*.etlab.app; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self' https://api2.students.etlab.app https://students.etlab.app https://*.etlab.in https://*.etlab.app https://*.ac.in https://vjcet.org; base-uri 'self'; form-action 'none';";

/**
 * Injects the strict production CSP only during `vite build` (APK / dist output),
 * so `vite dev` HMR WebSocket and @vitejs/plugin-react Fast Refresh preamble run cleanly.
 */
function productionCspPlugin(): Plugin {
  return {
    name: 'inject-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content: PRODUCTION_CSP,
            },
            injectTo: 'head',
          },
        ],
      };
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [react(), productionCspPlugin()],
  server: {
    host: true,
    port: 5173,
    strictPort: false,
    // Strictly local dev-server forwarder so desktop browser previews bypass CORS
    // when calling official EtLab HTTPS endpoints. Never bundled into dist/ or the APK.
    // On Android, CapacitorHttp connects directly to official EtLab HTTPS hosts.
    proxy: {
      '/__dev_etlab_api': {
        target: 'https://api2.students.etlab.app',
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/__dev_etlab_api/, ''),
      },
      '/__dev_etlab_portal': {
        target: 'https://students.etlab.app',
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/__dev_etlab_portal/, ''),
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2020',
  },
});
