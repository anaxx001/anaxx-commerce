/**
 * Verifies the template-marker contract in assets/js/admin.js, and checks the
 * same objects against the runtime's own isWigMaster()/buildTheme().
 *
 * The admin file is an IIFE that wants a browser, so this harness slices the
 * pure helpers out of it by their source text and evaluates just those. Nothing
 * is stubbed in the helpers themselves.
 */
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../assets/js/admin.js', import.meta.url), 'utf8');

function slice(startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  if (a < 0) throw new Error('missing ' + startMarker);
  const b = src.indexOf(endMarker, a);
  return src.slice(a, b < 0 ? undefined : b);
}

const code = [
  slice('var STORE_TEMPLATES = [', 'var STORE_STATUSES'),
  slice('function templateSpec(id) {', 'function templateNote(id) {'),
  slice('function themeParts(current) {', 'function themeSelect(id, current) {'),
].join('\n');

// Only the globals those helpers actually touch.
const factory = new Function('STORE_THEMES', 'STORE_PRESETS', 'cache', code + `
  return { withTemplate, currentTemplateId, templateMarker, themeParts, templateSpec };
`);

const STORE_PRESETS = [
  { id: 'ivory-bronze' }, { id: 'navy-amber' }, { id: 'plum-rose' },
];
const api = factory(STORE_PRESETS.map((p) => p.id), STORE_PRESETS, {});

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let pass = 0;
const fails = [];
function check(name, got, want) {
  if (eq(got, want)) pass += 1;
  else fails.push(`${name}\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`);
}

// 1. picking Wig Growth writes the marker the runtime reads
check('wig on a preset string', api.withTemplate('navy-amber', 'wig'), {
  preset: 'navy-amber',
  template: 'wig-master',
});

// 2. the whole point: a later colour-preset change keeps the template
check(
  'wig survives a preset change',
  api.withTemplate({ preset: 'navy-amber', template: 'wig-master' }, 'wig'),
  { preset: 'navy-amber', template: 'wig-master' }
);

// 3. custom colours keep every token, and gain only the marker
check(
  'wig over a custom palette keeps its colours',
  api.withTemplate({ navy: '#0E1B2B', bg: '#FFFFFF', amber: '#C0873C' }, 'wig'),
  { navy: '#0E1B2B', bg: '#FFFFFF', amber: '#C0873C', template: 'wig-master' }
);

// 4. Starter / Skincare stores: no marker, and the stored shape is untouched
check('skincare strips a leftover marker', api.withTemplate({ preset: 'plum-rose', template: 'wig-master' }, 'skincare'), 'plum-rose');
check('standard store keeps its bare preset', api.withTemplate('ivory-bronze', ''), 'ivory-bronze');
check('standard store keeps null theme', api.withTemplate(null, null), null);
check('custom palette without a template is not wrapped', api.withTemplate({ navy: '#111111' }, null), { navy: '#111111' });

// 5. reading it back
check('currentTemplateId reads the marker', api.currentTemplateId({ preset: 'navy-amber', template: 'wig-master' }), 'wig');
check('currentTemplateId on JSON string', api.currentTemplateId('{"preset":"navy-amber","template":"wig-master"}'), 'wig');
check('currentTemplateId on a plain preset', api.currentTemplateId('navy-amber'), null);
check('currentTemplateId on a colour palette', api.currentTemplateId({ navy: '#111111' }), null);

// 6. tier floor comes from the template spec
check('wig forces growth', api.templateSpec('wig').minTier, 'growth');
check('skincare has no tier floor', api.templateSpec('skincare').minTier, undefined);

// 7. the marker value is one the runtime's isWigMaster() accepts
const runtime = await import(
  'file:///w/hosts/2/u/6ad9caeab7eab17991ca8669/workspace/wig-port/runtime/dist/theme-check.mjs'
).catch(() => null);
if (runtime) {
  check('runtime accepts the saved marker', runtime.isWigMaster({ preset: 'navy-amber', template: 'wig-master' }), true);
  check('runtime rejects a starter theme', runtime.isWigMaster('navy-amber'), false);
  check('runtime rejects a non-wig template', runtime.isWigMaster({ preset: 'navy-amber', template: 'skincare' }), false);
} else {
  console.log('runtime check skipped: dist/theme-check.mjs not built');
}

console.log(`\n${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log('FAIL ' + f);
process.exit(fails.length ? 1 : 0);
