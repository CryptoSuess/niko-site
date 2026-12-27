// @vitest-environment node
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
import { cleanWolf, validScore } from '../functions/_world.js';
import { onRequestPost as pack } from '../functions/api/world/pack.js';
import { onRequestGet as board, onRequestPost as rugs } from '../functions/api/world/rugs.js';

// Just enough of D1 on top of Node's own SQLite.
function d1() {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql, args = []) => ({
    bind: (...a) => prepare(sql, a),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
  });
  return { prepare, batch: async (list) => Promise.all(list.map((s) => s.run())) };
}
const send = (handler, env, body) => handler({ env, request: new Request('http://x', { method: 'POST', body: JSON.stringify(body) }) });
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const wolf = (id) => ({ id, x: 1, z: 2, ry: 0, look: 1, howl: false });

describe('Niko World server', () => {
  let env;
  beforeEach(() => { env = { DB: d1() }; vi.useRealTimers(); });

  it('says so when there is no database', async () => {
    expect((await send(rugs, {}, {})).status).toBe(503);
    expect((await send(pack, {}, wolf(A))).status).toBe(503);
  });

  it('posts a score once, and only after a full round', async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const { run } = await (await send(rugs, env, {})).json();
    expect((await send(rugs, env, { run, name: 'Pup', score: 500 })).status).toBe(422);
    vi.setSystemTime(1_000_000 + 61_000);
    expect((await send(rugs, env, { run, name: 'Pup', score: 500 })).status).toBe(200);
    expect((await send(rugs, env, { run, name: 'Pup', score: 900 })).status).toBe(409);
    expect((await (await board({ env })).json()).scores).toEqual([{ name: 'Pup', score: 500 }]);
  });

  it('rejects impossible scores', () => {
    for (const score of [0, -10, 15, 999999, '100']) expect(validScore(score, 61)).toBe(false);
  });

  it('shows other wolves without giving away their ids', async () => {
    await send(pack, env, wolf(A));
    const seen = await (await send(pack, env, wolf(B))).json();
    expect(seen.total).toBe(2);
    expect(seen.wolves).toHaveLength(1);
    expect(seen.wolves[0].tag).toBe('11111111');
    expect(JSON.stringify(seen)).not.toContain(A);
  });

  it('refuses made-up positions', () => {
    expect(cleanWolf(wolf(A))).toBeTruthy();
    for (const bad of [null, { ...wolf(A), id: 'me' }, { ...wolf(A), x: 1e9 }, { ...wolf(A), look: 9 }, { ...wolf(A), ry: 'x' }]) expect(cleanWolf(bad)).toBeNull();
  });
});
