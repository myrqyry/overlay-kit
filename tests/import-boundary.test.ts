import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = join(ROOT, 'src');
const SERVER_DIR = join(ROOT, 'server');
const SOURCE_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);
const NODE_BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map(name => `node:${name}`),
]);
const IMPORT_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const DOM_GLOBAL_RE =
  /\b(?:document|window|localStorage|sessionStorage|navigator|requestAnimationFrame)\s*\.|\b(?:HTMLElement|HTMLCanvasElement|SVGElement)\b/;

function walkSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkSourceFiles(full));
    } else if (SOURCE_EXTS.has(extname(entry.name))) {
      out.push(full);
    }
  }
  return out.sort();
}

function collectSpecifiers(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const specs: string[] = [];
  IMPORT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMPORT_RE.exec(text)) !== null) {
    const spec = match[1] || match[2] || match[3];
    if (spec) specs.push(spec);
  }
  return specs;
}

function resolveLocalModule(fromFile: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(fromFile), spec);
  const candidates = [
    base,
    ...[...SOURCE_EXTS].map(ext => `${base}${ext}`),
    ...[...SOURCE_EXTS].map(ext => join(base, `index${ext}`)),
  ];
  for (const candidate of candidates) {
    try {
      readFileSync(candidate);
      return candidate;
    } catch {
      // Try next extension candidate.
    }
  }
  return base;
}

describe('static import boundaries between src/ and server/', () => {
  it('prevents src/ from importing from server/', () => {
    const violations: string[] = [];
    for (const file of walkSourceFiles(SRC_DIR)) {
      const fromRel = relative(ROOT, file);
      for (const spec of collectSpecifiers(file)) {
        const resolved = resolveLocalModule(file, spec);
        if (!resolved) continue;
        const targetRel = relative(ROOT, resolved);
        if (targetRel === 'server' || targetRel.startsWith(`server${sep}`)) {
          violations.push(`${fromRel} -> ${spec}`);
        }
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('prevents src/ from importing ws or Node built-in modules', () => {
    const violations: string[] = [];
    for (const file of walkSourceFiles(SRC_DIR)) {
      const fromRel = relative(ROOT, file);
      for (const spec of collectSpecifiers(file)) {
        const isWs = spec === 'ws' || spec.startsWith('ws/');
        const isNodeBuiltin = spec.startsWith('node:') || NODE_BUILTINS.has(spec);
        if (isWs || isNodeBuiltin) {
          violations.push(`${fromRel} -> ${spec}`);
        }
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('prevents server/ from importing browser DOM or editor UI modules from src/', () => {
    const violations: string[] = [];
    for (const file of walkSourceFiles(SERVER_DIR)) {
      const fromRel = relative(ROOT, file);
      for (const spec of collectSpecifiers(file)) {
        const resolved = resolveLocalModule(file, spec);
        if (!resolved) continue;
        const targetRel = relative(ROOT, resolved);
        if (targetRel !== 'src' && !targetRel.startsWith(`src${sep}`)) continue;
        const isEditorUi = /(?:^|\/)editor-/.test(targetRel) || targetRel.endsWith('.css');
        const usesDom = SOURCE_EXTS.has(extname(resolved))
          ? DOM_GLOBAL_RE.test(readFileSync(resolved, 'utf8'))
          : false;
        if (isEditorUi || usesDom) {
          violations.push(`${fromRel} -> ${targetRel}`);
        }
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });
});
