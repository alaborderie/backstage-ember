import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { buiVariables, emberStylesheet, emberVariables } from './cssVariables';
import { emberTokens } from './tokens';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('Ember stylesheet', () => {
  it('only sets variables that @backstage/ui defines', () => {
    const bui = readFileSync(
      join(dirname(require.resolve('@backstage/ui')), 'css', 'styles.css'),
      'utf8',
    );
    const missing = Object.keys(buiVariables).filter(
      name => !bui.includes(`${name}:`),
    );
    expect(missing).toEqual([]);
  });

  it.each([
    ['--bui-bg-solid', emberTokens.color.ember],
    ['--bui-bg-solid-hover', emberTokens.color.emberPress],
    ['--bui-bg-solid-pressed', emberTokens.color.emberPress],
    ['--bui-bg-solid-disabled', emberTokens.color.surface3],
    ['--bui-fg-solid', emberTokens.color.onEmber],
    ['--bui-fg-solid-disabled', emberTokens.color.fg3],
    ['--bui-bg-neutral-1', emberTokens.color.surface1],
    ['--bui-bg-neutral-2', emberTokens.color.surface2],
    ['--bui-bg-neutral-1-disabled', emberTokens.color.surface3],
    ['--bui-fg-primary', emberTokens.color.fg1],
    ['--bui-fg-disabled', emberTokens.color.lineInput],
    ['--bui-ring', emberTokens.color.emberFg],
  ] as const)('themes button and toggle state token %s', (name, value) => {
    expect(buiVariables[name]).toBe(value);
    expect(emberStylesheet('ember')).toContain(`${name}: ${value};`);
  });

  it('applies only while the Ember theme is active', () => {
    const css = emberStylesheet('ember');
    expect(css).toContain("body[data-theme-name='ember'] {");
    expect(css).toContain('--bui-bg-app: #0F0E0E;');
    expect(css).toContain('--ember-fg-tertiary: #958B89;');
    expect(css).not.toMatch(/^:root/m);
    expect(
      Object.keys(emberVariables).every(name => name.startsWith('--ember-')),
    ).toBe(true);
  });
});

describe('CSS variable references', () => {
  const pluginsDir = join(__dirname, '..', '..', '..');
  const repoDir = join(pluginsDir, '..');
  const self = join(__dirname, 'cssVariables.ts');
  const bui = readFileSync(
    join(dirname(require.resolve('@backstage/ui')), 'css', 'styles.css'),
    'utf8',
  );
  const emberFile = 'plugins/app-module-ember/src/theme/cssVariables.ts';

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      const wanted =
        /\.(css|tsx?)$/.test(entry.name) && !/\.test\./.test(entry.name);
      return wanted && path !== self ? [path] : [];
    });
  }

  function problems(): string[] {
    const found: string[] = [];
    const files = readdirSync(pluginsDir).flatMap(name =>
      sourceFiles(join(pluginsDir, name, 'src')),
    );
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/var\(\s*(--[\w-]+)/g)) {
        const [opening, name = ''] = match;
        const start = match.index ?? 0;
        let depth = 1;
        let end = start + opening.length;
        while (depth > 0 && end < text.length) {
          if (text[end] === '(') depth++;
          if (text[end] === ')') depth--;
          end++;
        }
        const hasFallback = text.slice(start, end).includes(',');
        const line = text.slice(0, start).split('\n').length;
        const where = `${relative(repoDir, file)}:${line}  var(${name}…)  `;
        if (name.startsWith('--ember-')) {
          if (!(name in emberVariables)) {
            found.push(
              `${where}not defined by emberVariables in ${emberFile}, so it silently uses its fallback. Add it there or correct the name.`,
            );
          }
          if (!hasFallback) {
            found.push(
              `${where}has no fallback, so it breaks without the Ember theme. Add one, e.g. var(${name}, <bui token>).`,
            );
          }
        } else if (name.startsWith('--bui-')) {
          if (!bui.includes(`${name}:`)) {
            found.push(
              `${where}is not defined by @backstage/ui styles.css, so it resolves to nothing. Correct the name.`,
            );
          }
        } else if (!hasFallback && !text.includes(`${name}:`)) {
          found.push(
            `${where}is not declared in this file and has no fallback. Declare ${name}: or add a fallback.`,
          );
        }
      }
    }
    return found;
  }

  it('resolves every var() reference in the plugins', () => {
    expect(problems()).toEqual([]);
  });
});

describe('Ember contrast', () => {
  const c = emberTokens.color;
  it.each([
    ['fg1 on canvas', c.fg1, c.canvas],
    ['fg2 on surface1', c.fg2, c.surface1],
    ['fg3 on surface1', c.fg3, c.surface1],
    ['fg3 on surface3', c.fg3, c.surface3],
    ['white on ember', c.onEmber, c.ember],
    ['ember text on canvas', c.emberFg, c.canvas],
    ['ok on surface1', c.ok, c.surface1],
    ['danger on surface1', c.danger, c.surface1],
  ])('%s passes WCAG AA for text', (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps input boundaries at 3:1 against the canvas', () => {
    expect(contrast(c.lineInput, c.canvas)).toBeGreaterThanOrEqual(3);
  });
});
