// Webshare "visí": sonda s kratším limitem (wsBudgetMs) – runQueries nečeká na zaseknuté dotazy (report 2026-12-04).
process.env.ARCHIVE = '0';
process.env.HELLSPY_PROXY = 'direct';   // Hellspy zapnutý (P.hsRequest se níž nahradí)
process.env.CACHE_DIR = require('os').tmpdir() + `/webshare-probe-test-${process.pid}`;
const Module = require('module');
const assert = require('assert');
const ok = name => ({ name, value: 'OK' });
const needleMock = (method, url) => {
    if (/\/api\/salt\//.test(url)) return Promise.resolve({ statusCode: 200, body: { children: [ok('status'), { name: 'salt', value: 'abcdefgh' }] } });
    if (/\/api\/login\//.test(url)) return Promise.resolve({ statusCode: 200, body: { children: [ok('status'), { name: 'token', value: 'tok123' }] } });
    return new Promise(() => {});   // hledání visí
};
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
    if (request === 'needle') return '/__mock__/needle';
    return resolve.call(this, request, parent, ...rest);
};
const m = new Module('/__mock__/needle');
m.filename = '/__mock__/needle'; m.loaded = true; m.exports = needleMock;
require.cache['/__mock__/needle'] = m;
require('./stub-deps');
const E = require('../lib/engine.js');

const keep = setInterval(() => {}, 1000);   // časovače hledání jsou unref() – proces by skončil dřív
(async () => {
    const cfg = { username: 'u', password: 'p', hellspy: false };
    const q = [{ q: 'matrix', limit: 10 }, { q: 'matrix 1999', limit: 10 }];
    let t = Date.now();
    const full = await E.runQueries(cfg, q, { budgetMs: 700 });
    assert.ok(Date.now() - t >= 650, 'bez sondy čeká celý limit');
    assert.strictEqual(full.wsTimedOut, true);
    t = Date.now();
    const probe = await E.runQueries(cfg, q, { budgetMs: 4000, wsBudgetMs: 300 });
    const ms = Date.now() - t;
    assert.ok(ms >= 250 && ms < 1500, `sonda skončí po ~300 ms (${ms} ms)`);
    assert.strictEqual(probe.dead.ws, true);
    assert.strictEqual(probe.wsTimedOut, true);
    assert.strictEqual(probe.deg.ws.timeout, true);
    assert.strictEqual(E.wsDown(), false, 'stav výpadku nastavuje až findFiles po dvou hledáních');
    // Hellspy: sonda stejně (hsBudgetMs); hsSearch jde přes P.hsRequest – tady visí
    const P = require('../lib/platform');
    P.hsRequest = () => new Promise(() => {});
    t = Date.now();
    const hsProbe = await E.runQueries({ hellspy: true }, q, { budgetMs: 4000, hsBudgetMs: 300 });
    {
        assert.ok(Date.now() - t < 1500, `Hellspy sonda skončí po ~300 ms (${Date.now() - t} ms)`);
        assert.strictEqual(hsProbe.dead.hs, true);
    }
    assert.strictEqual(E.hsSlow(), false);
    console.log('sonda Webshare a Hellspy: ✓');
    clearInterval(keep);
})().catch(e => { console.error(e); process.exit(1); });
