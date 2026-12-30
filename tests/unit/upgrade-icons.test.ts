import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { ARENA_EQUIPMENT } from '../../src/data/TournamentArena.ts';
import { ARENA_ART, STATION_ART, UPGRADE_ICONS, VIP_ART, VR_ART, upgradeUrl } from '../../src/ui/UpgradeIcons.ts';
import { upgradeCards } from '../../src/ui/tournament/TournamentUpgrades.ts';

test('the supplied icon kit has WebPs and the additional cash collector has a PNG', () => {
  const sources = readdirSync('source-assets/upgrade-icons', { recursive: true })
    .filter(path => path.endsWith('.png')).map(path => basename(path, '.png'));
  assert.equal(sources.length, 171);
  assert.equal(new Set(UPGRADE_ICONS).size, sources.length + 1);
  assert.deepEqual([...UPGRADE_ICONS].sort(), [...sources, 'employee_cash_collector'].sort());
  for (const icon of UPGRADE_ICONS) {
    const bytes = readFileSync('public' + upgradeUrl(icon));
    if (icon === 'employee_cash_collector') assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a');
    else assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', icon);
  }
});

test('equipment selectors use distinct artwork for each component', () => {
  for (const [art, count] of [[STATION_ART.pc, 8], [STATION_ART.console, 5],
    [STATION_ART.stream, 10], [VR_ART, 7]] as const) {
    assert.equal(art.length, count);
    assert.equal(new Set<string>(art).size, count);
    for (const name of art) assert.ok(UPGRADE_ICONS.includes(name));
  }
});

test('arena upgrade cards include the matching item and VIP furnishings', () => {
  assert.equal(ARENA_ART.length, ARENA_EQUIPMENT.length);
  const arena = { level: 5, active: null, last: null, equipment: ARENA_ART.map(() => 5) };
  for (const [index, name] of ARENA_ART.entries()) {
    const html = upgradeCards(arena, 50, [index], false, () => '');
    assert.ok(html.includes(upgradeUrl(name)), name);
    for (const [art] of VIP_ART) assert.equal(html.includes(upgradeUrl(art)), index === 13);
  }
});
