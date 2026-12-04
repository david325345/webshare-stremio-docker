// Zkrácený název, kterým se na TMDB jmenuje jiný seriál ("Naruto" × Naruto: Šippúden) – report 2026-12-04.
// TMDB je nahrazené (needle podvržený před načtením jádra), bez sítě.
process.env.ARCHIVE = '0';
process.env.TMDB_API_KEY = 'testkey';
process.env.CACHE_DIR = require('os').tmpdir() + `/webshare-shadow-test-${process.pid}`;
const Module = require('module');
const assert = require('assert');

// podvržený needle: /search/tv podle dotazu
const SEARCH = {
    naruto: [{ id: 46260, name: 'Naruto', original_name: 'ナルト', vote_count: 5400 }, { id: 31910, name: 'Naruto: Šippúden', original_name: 'ナルト 疾風伝', vote_count: 6000 }],
    'mushoku tensei': [{ id: 94664, name: 'Mushoku Tensei: Jobless Reincarnation', original_name: '無職転生', vote_count: 900 }],
    pokemon: [{ id: 60572, name: 'Pokémon', original_name: 'ポケットモンスター', vote_count: 1700 }],
    malo: [{ id: 1, name: 'Malo', original_name: 'Malo', vote_count: 3 }]
};
const calls = [];
const needleMock = async (method, url) => {
    calls.push(url);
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
const M = require('../matcher.js');

(async () => {
    // TMDB: jiný seriál s přesně tímto názvem a aspoň 10 hlasy
    assert.deepStrictEqual(await E.shadowedShorts({ media: 'tv', tmdbId: 31910 }, ['Naruto'], ''), ['naruto']);
    assert.deepStrictEqual(await E.shadowedShorts({ media: 'tv', tmdbId: 94664 }, ['Mushoku Tensei'], ''), []);   // jen my
    assert.deepStrictEqual(await E.shadowedShorts({ media: 'tv', tmdbId: 2 }, ['Malo'], ''), []);                   // málo hlasů
    assert.deepStrictEqual(await E.shadowedShorts({ media: 'movie', tmdbId: 3 }, ['Naruto'], ''), []);              // jen seriály
    const n0 = calls.length;
    assert.deepStrictEqual(await E.shadowedShorts({ media: 'tv', tmdbId: 31910 }, ['Naruto'], ''), ['naruto']);
    assert.strictEqual(calls.length, n0, 'z mezipaměti');
    assert.ok(calls.every(u => /language=cs-CZ/.test(u)));

    const plan = (texts, extra) => {
        const names = texts.map(([text, more = {}]) => ({ text, kind: 'franchise', ...more }));
        return { type: 'series', names, allow: new Set(names.flatMap(n => M.nameTokens(n.full || n.text))), ...extra };
    };
    const judge = (p, name) => E.judgeFile({ name }, p);
    const shippuden = plan([['Naruto: Šippúden'], ['Naruto Shippuden'], ['Naruto', { short: true, full: 'Naruto: Šippúden' }]],
        { year: 2007, season: 1, episode: 21, shadowed: ['naruto'] });
    for (const f of ['Naruto.S01E21.CZdab.avi', 'Naruto 1x21 - Identifikujte se! Přicházejí noví protivníci!! (CZ Dabing)', 'Naruto S01E21 - CZ TITULKY']) {
        assert.strictEqual(judge(shippuden, f).reason, 'jiný seriál (kratší název)', f);
    }
    assert.strictEqual(judge(shippuden, 'Naruto Shippuden S01E21 CZ tit.mkv').ok, true);
    assert.strictEqual(judge(shippuden, 'Naruto (2007) S01E21.mkv').ok, true, 'náš rok');
    // bez zastínění (TMDB nic nenašlo) jako dřív
    assert.strictEqual(judge({ ...shippuden, shadowed: [] }, 'Naruto.S01E21.CZdab.avi').ok, true);

    const horizons = plan([['Pokémon: Horizonty – seriál'], ['Pokémon Horizons: The Series'], ['Pokémon', { short: true, full: 'Pokémon: Horizonty – seriál' }],
        ['Pokémon Horizons', { short: true, full: 'Pokémon Horizons: The Series' }]],
        { year: 2023, season: 1, episode: 1, shadowed: ['pokemon'] });
    assert.strictEqual(judge(horizons, 'Pokemon.S01E01.Volím si tebe.avi').ok, false);
    assert.strictEqual(judge(horizons, 'Pokémon Horizonty S01E01 CZ dabing.mkv').ok, true, 'zbytek plného názvu');
    assert.strictEqual(judge(horizons, 'Pokemon Horizons S01E01 1080p.mkv').ok, true);

    console.log('zastíněné názvy: ✓');
})().catch(e => { console.error(e); process.exit(1); });
