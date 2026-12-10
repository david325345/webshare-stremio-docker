// Stejnojmenné seriály podle CZ názvu (TMDB cs-CZ) – jen data do archivu, report 2026-12-10:
// „Nevinný“ = netflixový The Innocent Man 2018 i britský Innocent 2018. TMDB je nahrazené, bez sítě.
process.env.ARCHIVE = '0';
process.env.TMDB_API_KEY = 'testkey';
process.env.CACHE_DIR = require('os').tmpdir() + `/webshare-samecz-test-${process.pid}`;
const Module = require('module');
const assert = require('assert');

const OURS = 80000, ITV = 81000;
const SEARCH = {
    nevinny: [
        { id: OURS, name: 'Nevinný', original_name: 'The Innocent Man', first_air_date: '2018-12-14', vote_count: 150, origin_country: ['US'] },
        { id: ITV, name: 'Nevinný', original_name: 'Innocent', first_air_date: '2018-05-21', vote_count: 60, origin_country: ['GB'] },
        { id: 82000, name: 'Nevinná', original_name: 'Innocente', first_air_date: '2020-01-01', vote_count: 20, origin_country: ['ES'] },
        { id: 83000, name: 'Nevinný', original_name: 'Unschuldig', first_air_date: '2008-03-01', vote_count: 4, origin_country: ['DE'] }
    ]
};
const SEASONS = {
    [`${ITV}/1`]: [46, 47, 46, 45].map((runtime, i) => ({ episode_number: i + 1, runtime })),
    [`${ITV}/2`]: [47, 47, 48, 46].map((runtime, i) => ({ episode_number: i + 1, runtime }))
};
const calls = [];
const needleMock = async (method, url) => {
    calls.push(url);
    const se = url.match(/\/tv\/(\d+)\/season\/(\d+)/);
    if (se) {
        const eps = SEASONS[`${se[1]}/${se[2]}`];
        return eps ? { statusCode: 200, body: { episodes: eps } } : { statusCode: 404, body: { status_code: 34 } };
    }
    const q = decodeURIComponent((url.match(/[?&]query=([^&]+)/) || [])[1] || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return { statusCode: 200, body: { results: SEARCH[q] || [] } };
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

(async () => {
    const info = { media: 'tv', tmdbId: OURS, cz: 'Nevinný', en: 'The Innocent Man', year: 2018 };
    // jmenovec se stejným CZ názvem i ze stejného roku, bez nás; "Nevinná" ne; s délkou dílu a mediánem sezóny
    const r = await E.sameNameCz(info, 1, 2, '');
    assert.deepStrictEqual(r.map(o => o.id), [ITV, 83000], 'podle hodnocení, bez nás a bez jiného názvu');
    assert.deepStrictEqual(r[0], { id: ITV, y: 2018, v: 60, c: 'uk', en: 'Innocent', e: 47, m: 46 });
    assert.strictEqual(r[1].e, undefined, 'jmenovec bez sezóny na TMDB → bez délky');
    assert.ok(calls.some(u => /\/search\/tv\?query=Nevinn%C3%BD&language=cs-CZ/.test(u)));
    // seznam z mezipaměti (délky mají vlastní mezipaměť)
    const n0 = calls.filter(u => /search\/tv/.test(u)).length;
    await E.sameNameCz(info, 1, 3, '');
    assert.strictEqual(calls.filter(u => /search\/tv/.test(u)).length, n0, 'z mezipaměti');
    // sezóna, kterou jmenovec nemá → medián 1. sezóny, bez délky stejného dílu
    const s3 = await E.sameNameCz(info, 3, 1, '');
    assert.deepStrictEqual({ e: s3[0].e, m: s3[0].m }, { e: undefined, m: 46 });
    // bez CZ názvu / film / bez jmenovce → nic
    assert.strictEqual(await E.sameNameCz({ ...info, cz: null }, 1, 1, ''), null);
    assert.strictEqual(await E.sameNameCz({ ...info, media: 'movie' }, 1, 1, ''), null);
    assert.strictEqual(await E.sameNameCz({ media: 'tv', tmdbId: 1, cz: 'Úplně jiný', year: 2020 }, 1, 1, ''), null);

    // archiv: pole sameNameCz v záznamu; posouzení souborů se nemění
    const recs = [];
    E.hooks.archiveOn = () => true; E.hooks.archive = rec => recs.push(rec);
    const names = [{ text: 'Nevinný', kind: 'franchise' }, { text: 'The Innocent Man', kind: 'franchise' }];
    const plan = { type: 'series', id: 'tt9:1:1', names, allow: new Set(['nevinny', 'innocent', 'man']), year: 2018, season: 1, episode: 1 };
    const files = new Map([['a', { ident: 'a', name: 'Nevinný S01E01 - Propuštěný 1080p CZ Dabing.mkv', size: 1 }]]);
    const before = E.judgeFile(files.get('a'), plan);
    E.archiveSearch({ ...plan, sameNameCz: r }, ['q'], files, [], 10, new Map(), 'test', new Map(), {}, new Set());
    E.archiveSearch(plan, ['q'], files, [], 10, new Map(), 'test', new Map(), {}, new Set());
    assert.deepStrictEqual(recs[0].sameNameCz, r);
    assert.strictEqual(recs[1].sameNameCz, undefined);
    assert.deepStrictEqual(E.judgeFile(files.get('a'), { ...plan, sameNameCz: r }), before);
    assert.strictEqual(recs[0].files[0].ok, recs[1].files[0].ok);
    console.log('stejný CZ název: ✓');
})().catch(e => { console.error(e); process.exit(1); });
