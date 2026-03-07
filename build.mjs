import * as esbuild from 'esbuild';
import { readFileSync } from 'fs';

// Alle optionalen Template-Engines die @vue/compiler-sfc intern per
// require() referenziert (consolidate.js). Die werden nie genutzt,
// daher markieren wir sie als "external" damit esbuild sie ignoriert.
const optionalDeps = [
  'velocityjs', 'dustjs-linkedin', 'atpl', 'liquor', 'twig', 'ejs',
  'eco', 'jazz', 'jqtpl', 'hamljs', 'hamlet', 'whiskers', 'haml-coffee',
  'hogan.js', 'templayed', 'handlebars', 'underscore', 'lodash', 'walrus',
  'mustache', 'just', 'ect', 'mote', 'toffee', 'dot', 'bracket-template',
  'ractive', 'htmling', 'babel-core', 'plates', 'react', 'react-dom/server',
  'vash', 'slm', 'marko', 'teacup/lib/express', 'coffee-script', 'squirrelly',
  'twing', 'sass',
];

await esbuild.build({
  entryPoints: ['./src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.js',
  external: ['vscode', ...optionalDeps],
  format: 'cjs',
  platform: 'node',
  minify: true,
  sourcemap: false,
});

console.log('✅ Build complete → dist/extension.js');
