import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';

// Combine the three modules so the hosted function does not need TypeScript
// files at runtime. Their imports only refer to each other.
const inputs = ['demo', 'metrics', 'hosted-usage'].map((name) =>
  readFileSync(new URL('../src/' + name + '.ts', import.meta.url), 'utf8').replace(
    /^import .*;\n/gm,
    '',
  ),
);
const body = stripTypeScriptTypes(inputs.join('\n'), { mode: 'strip' });
const filepath = fileURLToPath(new URL('../api/usage.js', import.meta.url));

// Node's strip mode replaces type annotations with spaces. Format the result
// so the committed output has neither artificial gaps nor padded parameters.
const banner =
  '// Generated from src by scripts/build-hosted-api.mjs. Edit the TypeScript source.\n';
const formatted = await format(banner + body, { ...(await resolveConfig(filepath)), filepath });
writeFileSync(filepath, formatted);
