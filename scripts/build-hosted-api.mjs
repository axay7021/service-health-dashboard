import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const inputs = ['demo', 'metrics', 'hosted-usage'].map((name) =>
  readFileSync(new URL('../src/' + name + '.ts', import.meta.url), 'utf8').replace(
    /^import .*;\n/gm,
    '',
  ),
);
const body = stripTypeScriptTypes(inputs.join('\n'), { mode: 'strip' }).replace(/[ \t]+$/gm, '');
writeFileSync(
  new URL('../api/usage.js', import.meta.url),
  '// Generated from src by scripts/build-hosted-api.mjs; do not edit directly.\n' + body,
);
