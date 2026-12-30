// Drobné opravy parseru z nočních reportů 2026-11-24 a 2026-11-26 – bez sítě.
process.env.ARCHIVE = '0';
require('./stub-deps');
const assert = require('assert');
const S = require('../server.js');
const E = require('../lib/engine.js');
const M = require('../matcher.js');

const plan = (type, texts, extra = {}) => {
    const names = texts.map(t => ({ text: t, kind: 'franchise' }));
    return { type, names, allow: new Set(names.flatMap(n => M.nameTokens(n.text))), ...extra };
};
const j = (p, name) => S.judgeFile({ name }, p);
const ok = (p, name) => assert.strictEqual(j(p, name).ok, true, `${name}: ${j(p, name).reason}`);
const no = (p, name, reason) => {
    const r = j(p, name);
    assert.strictEqual(r.ok, false, `${name} prošel (${r.reason})`);
    if (reason) assert.strictEqual(r.reason, reason, name);
};

// 1) zvukové kanály za kodekem ("DDP5 1", "AAC5.1") nejsou číslo dílu – film nesmí projít jako S01E01 seriálu
const indo = plan('series', ['Indomptables'], { year: 2026, season: 1, episode: 1 });
no(indo, 'Indomptables 2025 1080p AMZN WEB-DL DDP5 1 H 264-Kitsune.mkv', 'bez čísla dílu');
no(indo, 'Indomptables.2025.1080p.WEBRip.x264.AAC5.1-WORLD.mp4', 'bez čísla dílu');
ok(indo, 'Indomptables S01E01 1080p WEB-DL DDP5.1 H 264.mkv');

// 2) [Cap.101] = S01E01 (španělské značení v hranaté závorce)
assert.deepStrictEqual(M.parseEpisode('Agata Y Lola [HDTV 1080p][Cap.101].mkv', ['agata', 'lola']), { season: 1, episode: 1, explicit: true });
assert.deepStrictEqual(M.parseEpisode('Show [HDTV][Cap.1012].mkv', ['show']), { season: 10, episode: 12, explicit: true });
const agata = plan('series', ['Ágata y Lola'], { year: 2025, season: 1, episode: 1 });
ok(agata, 'Agata Y Lola [HDTV 1080p][Cap.101].mkv');
no(agata, 'Agata Y Lola [HDTV 1080p][Cap.102].mkv', 'jiný díl (S1E2)');

// 3) FullHD je technický údaj
const sinister = plan('movie', ['Sinister'], { year: 2012 });
ok(sinister, 'Sinister_1_FullHD_CZdabing');
ok(sinister, '+Sinister 1 FullHD CZdabing');

// 4) "UK" = "United Kingdom" (jen porovnání), Francie/Španělsko dál ne
const criminal = plan('series', ['Criminal: Velká Británie', 'Criminal: UK'], { year: 2019, season: 1, episode: 1 });
ok(criminal, 'criminal.united.kingdom.s01e01.1080p.web.x264-paleale.mkv');
ok(criminal, 'Criminal United Kingdom S01E01 CZtit V OBRAZE');
no(criminal, 'criminal.france.s01e01.1080p.web.x264.mkv');
assert.deepStrictEqual(E.nameVariants('Criminal: UK'), ['Criminal: United Kingdom']);
// varianta se do dotazů nedostane – plán zůstává beze změny
assert.strictEqual(criminal.names.length, 2);

// 5) úvodní značka uploadera v kulaté závorce (1–2 slova bez čísel)
assert.strictEqual(M.stripLeadingGroups('(Lena BL) Junjou romantica S01E01 CZ tit.mp4'), 'Junjou romantica S01E01 CZ tit.mp4');
assert.strictEqual(M.stripLeadingGroups('(B-A) Film 2020.mkv'), 'Film 2020.mkv');
assert.strictEqual(M.stripLeadingGroups('(500) Days of Summer 2009.mkv'), '(500) Days of Summer 2009.mkv');
assert.strictEqual(M.stripLeadingGroups('(Ne)zadaní 2020.mkv'), '(Ne)zadaní 2020.mkv');
assert.strictEqual(M.stripLeadingGroups('(plechova-kavalerie)-06-svah 79'), '(plechova-kavalerie)-06-svah 79');
assert.strictEqual(M.stripLeadingGroups('(Mike Perry — Inside The Lines) S01E01'), '(Mike Perry — Inside The Lines) S01E01');
const junjou = plan('series', ['Junjou Romantica'], { year: 2008, season: 1, episode: 1 });
ok(junjou, '(Lena BL) Junjou romantica S01E01 CZ tit.mp4');

// 7) anilist:ID:ID:díl (Nuvio) – díl je poslední část; velké prostřední číslo je ID záznamu, malé sezóna
assert.deepStrictEqual(E.animeIdParts('anilist:12189:12189:13'.split(':')), { animeId: '12189', episode: 13 });
assert.deepStrictEqual(E.animeIdParts('anilist:101922:142329:5'.split(':')), { animeId: '142329', episode: 5 });
assert.deepStrictEqual(E.animeIdParts('anilist:101922:2:5'.split(':')), { animeId: '101922', episode: 5 });
assert.deepStrictEqual(E.animeIdParts('anilist:12189:13'.split(':')), { animeId: '12189', episode: 13 });
assert.deepStrictEqual(E.animeIdParts('kitsu:12'.split(':')), { animeId: '12', episode: null });

// 8) značka NxNN před víceslovným názvem → zbytek je název dílu
const sousede = plan('series', ['Sousedské noční můry'], { year: 2014, season: 1, episode: 1 });
ok(sousede, '1x01 Sousedské noční můry - Můj soused psychopat.avi');
no(sousede, '1x02 Sousedské noční můry - Podpal bližního svého.avi');

// 9) apostrof jako mezera ("L'Aile" × "L Aile")
const aile = plan('movie', ["L'Aile ou la Cuisse", 'Křidýlko nebo stehýnko'], { year: 1976 });
ok(aile, 'L Aile ou la cuisse 1976 (Kridylko nebo Stehynko) CZE sub.no 0.ch ToMyX.mov');
ok(aile, "L'Aile ou la cuisse 1976 1080p.mkv");

// ── report 2026-11-28 ──
// 1) náš název až za značkou dílu, před kterou stojí jiný název = díl jiného seriálu
const dog = plan('series', ['Dog Days'], { year: 2011, season: 1, episode: 2, isAnime: true });
no(dog, 'All Creatures Great & Small - s01e02 - Dog Days.avi');
no(dog, 'Všechny velké a malé bytosti cz - s01e02 - Dog-Days.mkv');
ok(dog, '[AKT] Dog Days 02 CZ.mp4');
const cena = plan('series', ['Druhá světová válka, Cena říše'], { year: 2009, season: 1, episode: 10 });
ok(cena, 'S01E10 Operace Overlord - Druhá světová válka, Cena říše.avi');   // značka na začátku nevadí
const cizinka = plan('movie', ['Cizinka: Krev mé krve', 'Outlander: Blood of My Blood'], { year: 2025 });
no(cizinka, 'Hra o trůny - 06x06 - Krev mé krve.mkv');

// 2) bonusy z BD a ukázky – kromě slov z našeho názvu
no(dog, 'Dog Days 2 - End Card 01 (BD 720p) [1E7081A2].mkv', 'bonus / ukázka');
no(dog, 'Dog Days 2 - Menu 01a (BD 720p) [54A8248E].mkv', 'bonus / ukázka');
const dangers = plan('series', ['Boku no Kokoro no Yabai Yatsu'], { year: 2023, season: 0, episode: 1, isAnime: true });
no(dangers, 'Boku no Kokoro no Yabai Yatsu 2024 NCOP2-[1080p][BDRIP][AV1.OPUS].mkv', 'bonus / ukázka');
no(plan('movie', ['SpongeBob: Search for SquarePants'], { year: 2025 }), 'THE SPONGEBOB MOVIE - SEARCH FOR SQUAREPANTS (2025) - Trailer [4K Ultra HD].mkv', 'bonus / ukázka');
ok(plan('movie', ['The Menu', 'Menu'], { year: 2022 }), 'The Menu 2022 1080p CZ dabing.mkv');
ok(plan('series', ['Trailer Park Boys'], { year: 2001, season: 1, episode: 1 }), 'Trailer Park Boys S01E01 1080p.mkv');

// 3) HTML entity v názvech (indexer, ČSFD)
assert.strictEqual(E.decodeEntities('Girls &amp; Panzer'), 'Girls & Panzer');
assert.strictEqual(E.decodeEntities('Law &amp; Order Toronto: Criminal Intent'), 'Law & Order Toronto: Criminal Intent');
assert.strictEqual(E.decodeEntities('Tom &quot;Kid&quot; &#39;x&#39; &#x2013; y'), 'Tom "Kid" \'x\' – y');
assert.strictEqual(E.decodeEntities('R&D &unknown; Fast&Furious'), 'R&D &unknown; Fast&Furious');

// ── report 2026-11-30 ──
// 1) anime 2. řada, kterou TMDB vede jako pokračování 1. řady (Blue Box: TMDB S1E26 = "Ao no Hako Season 2" díl 1)
const boxNames = [{ text: 'Mládí na hřišti', kind: 'franchise' }, { text: 'Ao no Hako Season 2', kind: 'anime' }];
boxNames.push(...E.seasonBaseNames(boxNames));
assert.deepStrictEqual(boxNames.slice(2), [{ text: 'Ao no Hako', kind: 'anime', seasonOnly: 2 }]);
const box = { type: 'series', isAnime: true, names: boxNames, allow: new Set(boxNames.flatMap(n => M.nameTokens(n.text))),
    year: 2024, season: 1, episode: 26, alSeason: 1, alEpisode: 1 };
ok(box, 'Ao no Hako Season 2 - 01 CZ.mkv');
ok(box, '[Erai-raws] Ao no Hako Season 2 - 01 [1080p NF WEB-DL AVC EAC3][MultiSub].mkv');
ok(box, 'Ao no Hako S2 - 01.mkv');
ok(box, '[Judas] Ao no Hako - S02E01.mkv');
no(box, 'Ao no Hako - 02 CZ.mkv');        // díl 1. řady – bez značky 2. řady
no(box, 'Ao no Hako S2 - 02.mkv');        // jiný díl 2. řady
no(box, 'Ao no Hako - 01 CZ.mkv');        // 1. díl 1. řady

// 2) žánr jako přídavné jméno nebo zkratka za názvem
ok(plan('movie', ['Komáří pohár'], { year: 2026 }), 'Komáří pohár - válečné drama USA (2026) CZdab.UHDR.mkv');
ok(plan('movie', ['Vánoce na sílu'], { year: 2026 }), 'Vánoce na sílu - romant.komedie USA (2026) CZdab.UHDR.mkv');
ok(plan('movie', ['Hrbáč, duch města Paříže'], { year: 2026 }), 'Hrbáč, duch města Paříže - histor.drama Francie (2026) CZdab.1080p.BluRay.mkv');
no(plan('movie', ['Komáří pohár'], { year: 2026 }), 'Komáří pohár - Návrat (2026) CZdab.mkv');   // jiný podtitul dál ne

// 3) Vol. = Volume
const gotg = plan('movie', ['Strážci Galaxie: Volume 3', 'Guardians of the Galaxy Vol. 3'], { year: 2023 });
ok(gotg, 'Strážci Galaxie Vol. 3 2023 CZ dab.mkv');
ok(gotg, 'Strážci Galaxie Volume 3 - Guardians Of The Galaxy Volume 3 2023 1080p.mkv');

// ── report 2026-12-02 ──
const named = (type, list, extra) => {
    const names = list.map(([text, kind = 'franchise', more = {}]) => ({ text, kind, ...more }));
    return { type, names, allow: new Set(names.flatMap(n => M.nameTokens(n.full || n.text))), ...extra };
};
// 1) kratší název nepřebije delší, který soubor nese celý
const keroro = named('series', [['Keroro gunsó'], ['Keroro Gunsou', 'anime'], ['Keroro', 'anime']],
    { isAnime: true, year: 2004, season: 1, episode: 1, alEpisode: 1, alSeason: 1 });
no(keroro, '[SubsPlease] Keroro Gunsou (2026) - 01 (1080p) [ABCD1234].mkv');
ok(keroro, 'Keroro Gunsou - 01 [DVD].mkv');
const bleach = named('series', [['Bleach'], ['Bleach: Thousand-Year Blood War']], { year: 2004, season: 1, episode: 1 });
no(bleach, 'Bleach.Thousand-Year.Blood.War.2022.S01E01.1080p.WEB.mkv');
ok(bleach, 'Bleach S01E01 CZ tit.mkv');
const apo = named('series', [['Apokalypsa: 1. světová válka'], ['Apokalypsa', 'franchise', { short: true, full: 'Apokalypsa: 1. světová válka' }]],
    { year: 2014, season: 1, episode: 1 });
no(apo, 'Apokalypsa 1. světová válka 4. Zuřivost.avi');
// výjimka: delší název = kratší + značka sezóny ("… World II") – kratší se značkou pokračování dál platí
assert.deepStrictEqual(E.seasonSuffix('Log Horizon 2', { names: [{ text: 'Log Horizon' }] }), { base: 'Log Horizon', season: 2 });
assert.strictEqual(E.seasonSuffix('Kobra 11', { names: [{ text: 'Kobra' }] }), null);
assert.strictEqual(E.seasonSuffix('World War II', { names: [{ text: 'World War II' }] }), null);   // základ není v plánu

// 2) "wo" × "o" v opravě zkomoleného anime názvu
const darling = named('series', [['My Dress-Up Darling'], ['Sono Bisque Doll wa Koi wo Suru Season 2', 'anime']],
    { isAnime: true, year: 2022, season: 2, episode: 8, alEpisode: 8, alSeason: 1 });
ok(darling, 'Sono Bisque Doll wa Koi o Suru Season 2 - 08 CZ - Dokážu vyjádřit svoji vděčnost jedině penězi.mkv');
no(darling, 'Sono Bisque Doll wa Koi o Suru Season 2 - 09 CZ.mkv');

// 3) oprava překlepu i u "jiný podtitul"
const loghora = named('series', [['Log Horizon: Hra bez konce'], ['Log Horizon'], ['Log Horizon 2'], ['Hra bez konce']],
    { year: 2013, season: 1, episode: 1 });
ok(loghora, 'Log horizon hra bez konca - 01x01 - 1. epizóda.mp4');
no(loghora, 'Log horizon hra bez konca - 01x02 - 2. epizóda.mp4');

// 4) "Log Horizon 2" (alias franšízy, v plánu je i "Log Horizon") = 2. řada
no(loghora, 'Log Horizon II 01.mp4');
ok(named('series', [['Log Horizon'], ['Log Horizon 2']], { year: 2013, season: 2, episode: 1 }), 'Log Horizon 2 - 01.mkv');

// ── report 2026-12-04 ──
const vietnam = named('series', [['Válka ve Vietnamu'], ['The Vietnam War']], { year: 2017, season: 1, episode: 5 });
// 2) jiné dílo za pomlčkou: soubor nese rok a žádný není náš
no(vietnam, 'Zlomové okamžiky - Válka ve Vietnamu S01E05 (2025)_dokument_CZdabing_1080p.mp4');
// 3) rozsah let s měsícem uprostřed je období děje, ne rok vydání
ok(vietnam, 'Válka ve Vietnamu S01E05 - Tohle je naše práce (Červenec 1967 - Prosinec 1967) CZ Dabing.mkv');
ok(named('series', [['The Vietnam War']], { year: 2017, season: 1, episode: 7 }), 'The.Vietnam.War.S01E07.The.Veneer.of.Civilization.June.1968-May.1969.1080p.CZE.SUB.mkv');
assert.deepStrictEqual(M.fileYears('X (Červenec 1967 - Prosinec 1967) 2017', { noRanges: true }), [2017]);
// 4) celý náš název v závorce a přesně náš rok
const mosquito = named('movie', [['Komáří pohár'], ['The Mosquito Bowl']], { year: 2026 });
ok(mosquito, 'Miska_komárov_(The_Mosquito_Bowl)_2026_cz.dab_H264.mkv');
no(mosquito, 'Miska_komárov_(The_Mosquito_Bowl)_2019_cz.dab_H264.mkv');

// ── report 2026-12-06 ──
// 1) Dinosaurové (1991, díl 23 min) × The Dinosaurs (2026, 48 min): medián tvoří cizí seriál → délka z TMDB
const dino = named('series', [['Dinosaurové'], ['Dinosaurs']],
    { year: 1991, season: 1, episode: 1, epRuntime: 23, sameName: [{ y: 2026, v: 50, c: 'us' }, { ours: true, v: 300, c: 'us' }] });
const dItems = [
    ['The Dinosaurs S01E01 Rise 2160p NF WEB-DL DDP5 1 Atmos H 265-XEBEC.mkv', 48],
    ['The Dinosaurs S01E01 1080p NF WEB-DL DDPA5 1 H 264-Kitsune.mkv', 48],
    ['The Dinosaurs - S01E01 - Rise.mkv', 48],
    ['The.Dinosaurs.S01E01.720p.NF.WEB-DL.H264_New-Team_il68k.mkv', 48],
    ['Dinosauři S01E01 Vzestup.mkv', 48],
    ['Dinosaurs - S01E01.mkv', 24],
    ['Dinosaurove_CZ_Dinosaurs_1991_01x01_Straslivy_Megalosaurus.avi', 24],
    ['Dinosaurus.1x01.Straslivy.megalosaurus.wmv', 22]
].map(([name, min], i) => ({ f: { ident: `d${i}`, name }, info: { len: min * 60 } }));
const dBad = S.durationFilter(dino, dItems.filter(it => S.judgeFile(it.f, dino).ok));
for (const it of dItems) {
    const okNow = S.judgeFile(it.f, dino).ok && !dBad.has(it.f.ident);
    assert.strictEqual(okNow, it.info.len < 30 * 60, `${it.f.name}: ${dBad.get(it.f.ident) || S.judgeFile(it.f, dino).reason}`);
}

// 2) rok v podpisu uploadera na konci názvu není rok vydání
assert.deepStrictEqual(M.fileYears('The.Night.Agent.S02E01.1080p.WEB.H.264-FLUX-[Feranki1980].mp4'), []);
assert.deepStrictEqual(M.fileYears('Dobrý voják Švejk. Top2026'), []);
assert.deepStrictEqual(M.fileYears('Ospalá díra CZ Dabing 1080p. BeDev2026.mkv'), []);
assert.deepStrictEqual(M.fileYears('Film CZdabing1985.avi'), [1985]);
assert.deepStrictEqual(M.fileYears('Film DABING2015.avi'), [2015]);
assert.deepStrictEqual(M.fileYears('Most-spionu2015CZ.avi'), [2015]);
ok(named('series', [['Noční agent'], ['The Night Agent']], { year: 2023, season: 2, episode: 1 }),
    'The.Night.Agent.S02E01.1080p.WEB.H.264-FLUX-[Feranki1980].mp4');

// 3) náš víceslovný název hned před naším rokem (jiný rok soubor nenese), ne předložka na začátku
ok(vietnam, 'Vietnamská válka_S01E05_This Is What We Do_The Vietnam War_2017_HC.titulky.CZ.avi');
no(vietnam, 'Turning Point The Vietnam War S01E05.mkv');
no(named('movie', [['V hlavě'], ['Inside Out']], { year: 2015 }), 'Hřebík v hlavě - 2015.avi');

// 4) zkomolený anime název končící "Ii" (normalize × tokens)
const archdemon = named('series', [["An Archdemon's Dilemma: How to Love Your Elf Bride"],
    ['Maou no Ore ga Dorei Elf wo Yome ni Shitanda ga, Dou Medereba Ii?', 'anime']],
    { isAnime: true, year: 2024, season: 1, episode: 3, alEpisode: 3, alSeason: 1 });
ok(archdemon, 'Maou no Ore ga Dorei Elf o Yome ni Shitanda ga, Dou Medereba Ii? - S1E3 CZ JA.mkv');

// ── report 2026-12-08 ──
// 1) starší stejnojmenný seriál je „známější“, dokud náš nemá aspoň 1,5× víc hodnocení (Gone 2026: 36 × 35)
const gone = v => named('series', [['Gone']], { year: 2026, season: 1, episode: 1, epRuntime: 49,
    sameName: [{ y: 2018, v: 35, c: 'us' }, { y: 2023, v: 20, c: 'us' }, { ours: true, v, c: 'us' }] });
no(gone(36), 'Gone S01E01 - 1. epizoda 1080p CZ Dabing.mkv', 'bez roku (starší seriál 2018)');
no(gone(36), 'The Gone S01E01 1080p AMZN WEB-DL DDP5 1 H 264-FLUX.mkv', 'bez roku (starší seriál 2018)');
ok(gone(36), 'Gone 2026 S01E01 1080p WEB-DL.mkv');
ok(gone(60), 'Gone S01E01 - 1. epizoda 1080p CZ Dabing.mkv');   // náš má ≥ 1,5× víc → soubor bez roku je náš

// 2) číslo za názvem + slovo + značka dílu = jiný díl série, ne číslo dílu
const denD = named('series', [['Apokalypsa: Den D'], ['Apokalypsa', 'franchise', { short: true, full: 'Apokalypsa: Den D' }]],
    { year: 2024, season: 1, episode: 1 });
no(denD, 'APOKALYPSA 2. světová válka s01e01.mkv');
no(denD, 'Apokalypsa: 1. světová válka S01E01 - Vztek 1080p CZ Dabing.mp4');
no(denD, 'Apokalypsa 1 světová válka  S01E01.mp4');
ok(denD, 'Apokalypsa Den D S01E01 CZ.mkv');
const apo2 = named('series', [['Apokalypsa: 2. světová válka'], ['Apokalypsa', 'franchise', { short: true, full: 'Apokalypsa: 2. světová válka' }]],
    { year: 2009, season: 1, episode: 3 });
no(apo2, 'Apokalypsa - 1.světová válka 2013 S01E03 (H264-CZ).mp4');
ok(apo2, 'Apokalypsa: 2. světová válka S01E03 - Šok 1080p CZ Dabing');   // číslo je v našem názvu
// zůstává: bez značky dílu, slovo řady, závorka za číslem
const gantz = named('series', [['Gantz']], { year: 2004, season: 1, episode: 9 });
ok(gantz, 'Gantz - 09 - Kill It.mkv');
assert.strictEqual(M.subtitleNoise('Simpsonovi 6 řada S06E07.avi', 'Simpsonovi', new Set(['simpsonovi']), 'series'), false);
const saint = named('series', [['A Tale of the Secret Saint']], { year: 2026, season: 1, episode: 2 });
ok(saint, '[SubsMix] A Tale of the Secret Saint - 02 (S01E02) - (WEB 1080p AVC x264 AAC 2.0).mkv');
const kenDeshita = named('series', [['Tensei Shitara Ken Deshita']], { year: 2022, season: 2, episode: 2 });
ok(kenDeshita, 'Tensei Shitara Ken Deshita 14 (S02E02) SK.mkv');

// 3) pravidlo „délka nesedí na náš seriál“ ukotvené 2 soubory s naším rokem už od 3 souborů s délkou (Payback)
const payback = named('series', [['Payback']], { year: 2023, season: 1, episode: 1, epRuntime: 57,
    sameName: [{ y: 2026, v: 5, c: 'th' }, { ours: true, v: 40, c: 'kr' }] });
const pItems = [
    ['Payback 2023 S01E01 1080p WEB-DL.mkv', 3409],
    ['Payback.2023.S01E01.720p.mkv', 3415],
    ['Payback S01E01 - 1. epizoda CZ Titulky', 2640],
    ['[Doomdos] - PAYBACK (UNCUT) - 1 [2160p IQ WEB-DL].mkv', 2650]
].map(([name, len], i) => ({ f: { ident: `p${i}`, name }, info: { len } }));
const pBad = S.durationFilter(payback, pItems.filter(it => S.judgeFile(it.f, payback).ok));
assert.deepStrictEqual([...pBad.keys()].sort(), ['p2', 'p3']);

// 5) jednoslovný název za značkou dílu a dalším slovem, před značkou cizí název = díl jiného seriálu
const cas = named('series', [['Čas'], ['Time']], { year: 2021, season: 1, episode: 1 });
no(cas, 'Neporazitelný - Invincible S01E01 - Je čas (2021) animovaný akční dobrodružný Sci-Fi thriller czdab.mkv');
ok(cas, 'Čas S01E01 2021 CZ.mkv');
assert.strictEqual(M.titleMatches('Strašák.S01E01.The Scarecrow.2026.mkv', 'The Scarecrow', ['Strašák', 'The Scarecrow'], 2026), true);
assert.strictEqual(M.titleMatches('Čmuchalové S01E01, Bloodhounds (2023).mkv', 'Bloodhounds', ['Čmuchalové', 'Bloodhounds'], 2023), true);

// ── report 2026-12-10 ──
// a) rok i za značkou pokračování; b) číslo 2–9 + značka jiné sezóny = název pokračování
const whiteAlbum = named('series', [['White Album'], ['White Album I', 'anime']], { year: 2009, season: 1, episode: 1, alEpisode: 1, isAnime: true });
no(whiteAlbum, 'White Album 2 2013 S01E01-[1080p][BDRIP][x265.OPUS].mkv', 'rok nesedí (2013)');
no(whiteAlbum, 'White Album 2 - S1E1 White Album JA', 'jiný díl série');
ok(whiteAlbum, 'White Album - S1E1 White Album JA');
const blackadder = named('series', [['Černá zmije'], ['The Black Adder']], { year: 1983, season: 1, episode: 1 });
no(blackadder, 'Černá zmije III - S01E01 - Vůl a volby', 'jiný díl série');
ok(blackadder, 'Černá zmije S01E01 - Věštba.avi');
// zůstává: číslo = sezóna, číslo v našich názvech, číslo = hledaná sezóna
ok(named('series', [['Simpsonovi']], { year: 1989, season: 6, episode: 7 }), 'Simpsonovi 6 S06E07.avi');
const wa2 = named('series', [['White Album 2'], ['White Album', 'franchise', { short: true, full: 'White Album 2' }]], { year: 2013, season: 1, episode: 1 });
ok(wa2, 'White Album 2 - S1E1 White Album JA');
no(named('series', [['Mushoku Tensei']], { year: 2021, season: 2, episode: 1 }), 'Mushoku Tensei 2 S01E01 1080p.mkv', 'jiná sezóna (S1)');   // jako dřív, ne „jiný díl série“
// posun AniListu v 1. sezóně (prolog „00“): franšíza bez absolutního čísla, S01Exx podle TMDB, holé číslo pod anime názvem podle AniListu
const dragonRaja = named('series', [['Dragon Raja'], ['Dragon Raja -The Blazing Dawn-', 'anime']],
    { year: 2024, season: 1, episode: 1, alEpisode: 2, isAnime: true });
no(dragonRaja, '[SubsPlease] Dragon Raja - 02 (1080p) [9C00EFC9].mkv');
no(dragonRaja, 'dragon.raja.the.blazing.dawn.s01e02.1080p.web.h264-kawaii[EZTVx.to].mkv');
ok(dragonRaja, '[SubsPlease] Dragon Raja - 01 (1080p) [ACB040BF].mkv');
ok(dragonRaja, 'dragon.raja.the.blazing.dawn.s01e01.1080p.web.h264-kawaii.mkv');
ok(dragonRaja, 'Dragon Raja -The Blazing Dawn- 02 [1080p].mkv');
// beze změny: absolutní číslo v pozdější sezóně (One Piece) a rozdělená sezóna
ok(named('series', [['One Piece']], { year: 1999, season: 22, episode: 10, alEpisode: 1094, isAnime: true }), '[SubsPlease] One Piece - 1094 (1080p).mkv');

// ── report 2026-12-12 ──
// 1) řada Apokalypsa: francouzské řadové číslovky, zkratka podtitulu, číslo + dvě cizí slova bez značky dílu
const stalin = named('series', [['Apokalypsa: Stalin'], ['Apokalypsa', 'franchise', { short: true, full: 'Apokalypsa: Stalin' }],
    ['Apocalypse: Staline'], ['Apocalypse', 'franchise', { short: true, full: 'Apocalypse: Staline' }]], { year: 2015, season: 1, episode: 2 });
assert.deepStrictEqual(M.tokens('La 2ème Guerre, 1ère, 1er, 2e'), ['la', '2', 'guerre', '1', '1', '2']);
no(stalin, 'Apocalypse : La 2ème Guerre mondiale S01E02 L’Écrasement 1080p CZ Dabing.mp4');
no(stalin, 'Apocalypse la 1ère Guerre mondiale S01E02 - CZ');
no(stalin, 'Apokalypsa- H.m.n.v S01E02 (Rozhodující boj) 2021_WEBRip_HEVC_Audio.Cz_Tit.Cz_by.serzent.mkv');
no(stalin, 'Apokalypsa - 2. světová válka (3-6) Nečekaná rána.DVB-T.rip..mkv');
no(stalin, 'Apokalypsa_2.svetova_valka_cz_6_Konec_hruzy.avi');
ok(stalin, 'Apokalypsa: Stalin S01E02 - Rudý car 1080p CZ.mkv');
const hmnv = named('series', [['Apokalypsa: Hitler míří na východ'],
    ['Apokalypsa', 'franchise', { short: true, full: 'Apokalypsa: Hitler míří na východ' }]], { year: 2021, season: 1, episode: 2 });
ok(hmnv, 'Apokalypsa- H.m.n.v S01E02 (Rozhodující boj) 2021_WEBRip_HEVC_Audio.Cz_Tit.Cz_by.serzent.mkv');   // naše zkratka
// zůstává: číslo s nulou a pomlčkou ("Cena Říše 07 - Bod zvratu"), číslo z našeho názvu
const cenaRise = named('series', [['Druhá světová válka: Cena říše'], ['Cena říše', 'franchise', { short: true, full: 'Druhá světová válka: Cena říše' }]],
    { year: 2022, season: 1, episode: 7 });
ok(cenaRise, 'Cena Říše 07 - Bod zvratu.mkv');
assert.strictEqual(M.shortNameIsNoise('Apokalypsa - 2. světová válka (3-6) Nečekaná rána', 'Apokalypsa', 'Apokalypsa: 2. světová válka',
    new Set(['apokalypsa', '2', 'svetova', 'valka'])), false);

// 2) Hellspy: %XX v názvu jako UTF-8
assert.deepStrictEqual(M.tokens('Fugú-šoku %22kanteiši%22 ga džicu wa saikjó datta - S1E8 JA'),
    M.tokens('Fugú-šoku "kanteiši" ga džicu wa saikjó datta - S1E8 JA'));
assert.strictEqual(M.unescapePct('Mlad%C3%A9_pu%C5%A1ky'), 'Mladé_pušky');
assert.strictEqual(M.unescapePct('100%ZZ C++'), '100%ZZ C++');           // bez %XX beze změny, i "+"
assert.strictEqual(M.unescapePct('Show %E2%28 x'), 'Show %E2%28 x');      // neplatná sekvence zůstane
const fugu = named('series', [['Fugú-šoku "kanteiši" ga džicu wa saikjó datta']], { year: 2025, season: 1, episode: 8 });
ok(fugu, 'Fugú-šoku %22kanteiši%22 ga džicu wa saikjó datta - S1E8 JA');

// 3b) slovo před „of (the) <náš název>“ z názvu jiného dílu kolekce
const hulkColl = { i: 1, n: 6, w: ['return', 'incredible', 'hulk', 'neuveritelny', 'smrt', 'v', 'rodine', 'bride', 'nevesta',
    'neuveritelneho', 'hulka', 'returns', 'navrat', 'trial', 'proces', 's', 'neuveritelnym', 'hulkem', 'death'] };
const hulk = named('movie', [['Neuveriteľný Hulk'], ['The Incredible Hulk']], { year: 1977, runtime: 95, coll: hulkColl });
no(hulk, 'The Trial of the Incredible Hulk 1080p CZ Dabing', 'jiný díl série (trial)');
no(hulk, 'The.Incredible.Hulk.Movie.02.The Return.of.the.Incredible.Hulk.[A Death in the Family].1977.1080p.mkv', 'jiný díl série (return)');
ok(hulk, 'The.Incredible.Hulk.Movie.01.The.Incredible.Hulk.1977.1080p.10bit.BRRip.2CH.x265.HEVC-Tomo.mkv');
assert.ok(!/jiný díl série \(rise\)/.test(S.judgeFile({ name: 'Rise of the Incredible Hulk 1977.mkv' }, hulk).reason));   // slovo mimo kolekci

// 3a) novější stejnojmenný film převažuje → soubor bez roku se známou délkou jen ±3 % / PAL
const hItems = [
    ['The.Incredible.Hulk.Movie.01.The.Incredible.Hulk.1977.1080p.mkv', 5685],
    ['Neuvěřitelný Hulk CZ', 6460],          // film 2008
    ['Neuvěřitelný Hulk 1080p.mkv', 5690],   // sedí na TMDB 95 min
    ['Neuvěřitelný Hulk PAL.avi', 5470],     // PAL
    ['Neuvěřitelný Hulk.avi', null]           // bez délky zůstává
].map(([name, len], i) => ({ f: { ident: `h${i}`, name }, info: len ? { len } : null }));
const hOk = hItems.filter(it => S.judgeFile(it.f, hulk).ok);
assert.deepStrictEqual([...S.durationFilter({ ...hulk, newerSame: 121 }, hOk).keys()], ['h1']);
assert.deepStrictEqual([...S.durationFilter({ ...hulk, newerSame: 1 }, hOk).keys()], [], 'bez novějšího jmenovce nic');
const twoOurs = hOk.concat({ f: { ident: 'h5', name: 'Neuvěřitelný Hulk (1977) CZ.mkv' }, info: { len: 5700 } });
assert.deepStrictEqual([...S.durationFilter({ ...hulk, newerSame: 3 }, twoOurs).keys()], [], 'novějších méně než 2× našich s rokem');

// ── report 2026-12-14 ──
// 1) prodloužená verze: "ext" jako značka; kopie bez značky se stejnou délkou (±0,5 %) jako ≥ 2 přijaté se značkou
const brasco = named('movie', [['Krycí jméno Donnie Brasco'], ['Donnie Brasco']], { year: 1997, runtime: 127 });
const bItems = [
    ['Donnie.Brasco.1997.EXTENDED.CUT.1080p.BluRay.H264.AAC-RARBG.mp4', 8828],
    ['Krycí jméno Donnie Brasco (1997) CZ, EN.51 (prodloužená verze).mkv', 8828],
    ['Krycí jméno Donnie Brasco - 1997 CS', 8827],                     // stejná délka → projde
    ['Donnie.Brasco.1997.ext.1080p.mkv', 8830],                        // značka "ext"
    ['Krycí jméno Donnie Brasco 1997 CZ dab.avi', 7289],               // kino verze
    ['Donnie Brasco 1997 CZ.mkv', 8770],                               // nad 115 % a −0,7 % od prodloužené → vyřazená
    ['Donnie Brasco 1997 1080p.mkv', 11500]                            // nad 145 % TMDB
].map(([name, len], i) => ({ f: { ident: `b${i}`, name }, info: { len } }));
const bOk = bItems.filter(it => S.judgeFile(it.f, brasco).ok);
assert.strictEqual(bOk.length, bItems.length, 'všechny projdou názvem');
assert.deepStrictEqual([...S.durationFilter(brasco, bOk).keys()].sort(), ['b5', 'b6']);
// jen jedna kopie se značkou → beze změny
const oneExt = bOk.filter(it => !['b1', 'b3'].includes(it.f.ident));
assert.deepStrictEqual([...S.durationFilter(brasco, oneExt).keys()].sort(), ['b2', 'b5', 'b6']);
ok(brasco, 'Donnie Brasco EXT 1997 BDRip 1080p CZ.mkv');               // "ext" není podtitul

// 2) trojmístné číslo za zkráceným názvem + značka dílu = jiný titul
const stalin3 = named('series', [['Apokalypsa: Stalin'], ['Apocalypse: Staline'],
    ['Apocalypse', 'franchise', { short: true, full: 'Apocalypse: Staline' }]], { year: 2015, season: 1, episode: 2 });
no(stalin3, 'Apocalypse 101 S01E02 - EN');
assert.strictEqual(M.shortNameIsNoise('Mob Psycho 100 S01E02.mkv', 'Mob Psycho', 'Mob Psycho 100', new Set(['mob', 'psycho', '100'])), false);

// 3) "anim." jako popisné slovo
const berserk3 = named('movie', [['Berserk: Golden Age Arc III - Descent'], ['Berserk The Golden Age Arc III - The Descent']], { year: 2013, runtime: 107 });
ok(berserk3, 'Berserk The Golden Age Arc III - The Descent anim. CZ TIT°.mp4');

// 4) nedokončená stahování
const frierenE1 = named('series', [['Frieren: Když jedna cesta končí'], ['Sousou no Frieren', 'anime']], { year: 2023, season: 1, episode: 1, alEpisode: 1, isAnime: true });
no(frierenE1, 'Sousou no Frieren - 01 CZ(1).WYZ4XIML.mkv.part', 'nepřehratelný soubor');
no(named('movie', [['Deadpool']], { year: 2016 }), 'Deadpool-2016-CZ-tit.-by-Slanec.avi.crdownload', 'nepřehratelný soubor');
no(named('movie', [['Deadpool']], { year: 2016 }), 'Deadpool.2016.avi.0y1uz05.partial', 'nepřehratelný soubor');

// ── report 2026-12-16 ──
const lenItems = (list, prefix) => list.map(([name, len], i) => ({ f: { ident: `${prefix}${i}`, name }, info: len ? { len } : null }));
// 1) dlouhý název seriálu s jedním jiným slovem a s přesně naším rokem
const ww2 = named('series', [['Nejdůležitější okamžiky 2. světové války v barvě'], ['Greatest Events of WWII in Colour']], { year: 2019, season: 1, episode: 1 });
assert.strictEqual(S.judgeFile({ name: 'Nejdůležitější události 2. světové války v barvě E01 - Blitzkrieg (2019) (CZ, EN, CZ Sub, DVB 1080i).mkv' }, ww2).reason,
    'dlouhý název, jedno jiné slovo');
no(ww2, 'Nejdůležitější události 2. světové války v barvě E02 - Bitva o Británii (2019).mkv');            // jiný díl
no(ww2, 'Nejdůležitější události 2. světové války v barvě E01 - Blitzkrieg (2020).mkv', 'název nesedí');   // jiný rok
no(ww2, 'Nejdůležitější události 2. světové války v barvě E01 - Blitzkrieg.mkv', 'název nesedí');          // bez roku
no(ww2, 'Nejdůležitější události 3. světové války v barvě E01 (2019).mkv', 'název nesedí');                // dvě jiná slova

// 2) seriál bez délky dílu z TMDB: soubor nad 120 min je film
const hpSeries = named('series', [['Harry Potter'], ['Harry Potter a Kámen mudrců']], { year: 2026, season: 1, episode: 1 });
const hpItems = lenItems([
    ['Harry Potter 1 CZ Dabing 4K HD  Luky', 9141], ['Harry Potter a Kámen mudrců (2026) S01E01', 3659],
    ['Icons꞉ Harry Potter S01E01.mkv', 2558], ['Harry Potter S01E01-03 2026 CZ', 9000], ['Harry Potter S01E01 2026', null]
], 'hp');
assert.deepStrictEqual([...S.durationFilter(hpSeries, hpItems).keys()], ['hp0']);
assert.deepStrictEqual([...S.durationFilter({ ...hpSeries, epRuntime: 60 }, hpItems.slice(0, 1)).keys()], ['hp0'], 's délkou dílu jako dřív');

// 3) cizí seriál stejné délky: aspoň 3 soubory téhož dílu pod cizím názvem se stejnou délkou + 3 správné
const cia = named('series', [['CIA']], { year: 2026, season: 1, episode: 1, epRuntime: 43 });
const ciaOk = lenItems([['CIA S01E01 - 1. epizoda CZ Dabing', 5510], ['CIA.2026.S01E01.1080p.WEB.h264-ETHEL.mkv', 2581],
    ['CIA 2026 S01E01 720p WEB H264-JFF.mkv', 2581], ['CIA.S01E01.720p.HDTV.x264-SYNCOPY.mkv', 2567], ['CIA S01E01-02 CZ', 5162]], 'c');
const ciaRej = lenItems([['V síti CIA S01E01 - 1. epizoda CZ Dabing', 5510], ['V síti CIA - S1E1 The Company: Part 1 CS', 5510],
    ['V síti CIA - The Company S01E01 (2007) 720p CZ Dabing', 5511]], 'r').map(it => ({ ...it, why: 'název nesedí' }));
assert.deepStrictEqual([...S.durationFilter(cia, ciaOk, new Date(), ciaRej).keys()], ['c0']);
assert.deepStrictEqual([...S.durationFilter(cia, ciaOk, new Date(), ciaRej.slice(0, 2)).keys()], [], 'jen 2 cizí → nic');
assert.deepStrictEqual([...S.durationFilter(cia, ciaOk.slice(0, 3), new Date(), ciaRej).keys()], [], 'jen 2 správné → nic');

// 4) podpis uploadera při starším jmenovci: ±0,5 % na některou z aspoň 3 našich kopií s rokem
const re26 = named('movie', [['Resident Evil']], { year: 2026, runtime: 94, olderSame: 40 });
const reItems = lenItems([['Resident Evil 2026 1080p.mkv', 5630], ['Resident.Evil.2026.CZ.mkv', 5631], ['Resident Evil (2026) CZ dabing', 5629],
    ['Resident Evil.Retribution..avi', 5760], ['Resident Evil Rozklad.avi', 5530], ['Resident Evil Luky.avi', 5632]], 're')
    .map(it => ({ ...it, why: /2026/.test(it.f.name) ? 'název' : 'podpis uploadera za názvem' }));
assert.deepStrictEqual([...S.durationFilter(re26, reItems).keys()].sort(), ['re3', 're4']);
assert.deepStrictEqual([...S.durationFilter({ ...re26, olderSame: 0 }, reItems).keys()].sort(), [], 'bez staršího jmenovce ±3 % na TMDB');

// 5) film „jiný podtitul“ s přesně naším rokem a délkou se vrátí; koncert ne
const kral = named('movie', [['Král Šumavy'], ['The King of Šumava']], { year: 1959, runtime: 89 });
const kralRej = lenItems([['The King of Šumava - Smugglers of Death (1959) CZ Dabing', 5377], ['The King of Šumava - Smugglers of Death (1958)', 5377],
    ['The King of Šumava - Smugglers of Death (1959) CZ', 5800], ['The King of Šumava - Live Tour (1959)', 5377]], 'k')
    .map(it => ({ ...it, why: S.judgeFile(it.f, kral).reason }));
assert.strictEqual(kralRej[0].why, 'jiný podtitul');
assert.deepStrictEqual(S.rescueFiles(kral, [], kralRej).map(it => it.f.ident), ['k0']);
// aspoň 2 přijaté kopie s délkou → ±0,2 % i na některou z nich
const kralOk = lenItems([['Král Šumavy (1959).avi', 5340], ['Král Šumavy 1959 CZ.mkv', 5341]], 'ko');
assert.deepStrictEqual(S.rescueFiles(kral, kralOk, kralRej), []);
assert.deepStrictEqual(S.rescueFiles({ ...kral, coll: { i: 1, n: 2 } }, [], kralRej), [], 'film z kolekce ne');
const rivals = named('movie', [['Rivalové'], ['Rush']], { year: 2013, runtime: 123 });
const rush = lenItems([['Rush - Clockwork Angels Tour 2013 (CZdab)', 7380]], 'ru').map(it => ({ ...it, why: S.judgeFile(it.f, rivals).reason }));
assert.deepStrictEqual(S.rescueFiles(rivals, [], rush), [], 'koncert se nevrací');

// 6) rozlišení a číslo kopie v závorce se nepočítají jako čísla dílů
const beast = named('movie', [['V srdci divočiny'], ['Heart of the Beast']], { year: 2026, runtime: 105 });
const beastItems = lenItems([['Heart of the Beast 720.mkv', null], ['Heart of the Beast 26 - 4K - 2.0CZ.mkv', null], ['V srdci divočiny (1)', null]], 'hb');
assert.deepStrictEqual([...S.durationFilter(beast, beastItems).keys()], []);
const deathNote = named('movie', [['The Death Note']], { year: 2017, runtime: 100 });
assert.deepStrictEqual([...S.durationFilter(deathNote, lenItems([['Death Note - 01.avi', null], ['Death Note - 02.avi', null], ['Death Note - 16.avi', null]], 'dn')).keys()].length, 3);

// ── report 2026-12-18 ──
// 1) jiný náš název před názvem neplatí, když mezi ním a značkou dílu stojí cizí slovo
const zaLinii = named('series', [['Druhá světová válka: Za nepřátelskou linií'],
    ['Druhá světová válka', 'franchise', { short: true, full: 'Druhá světová válka: Za nepřátelskou linií' }], ['Za nepřátelskou linií']],
    { year: 2026, season: 1, episode: 1 });
no(zaLinii, '2 světová válka Ženy v první linii S01E01 Za nepřátelskou linií');
ok(zaLinii, 'Druhá světová válka Za nepřátelskou linií S01E01 CZ.mkv');
const vietnamWar = named('series', [['Válka ve Vietnamu'], ['The Vietnam War']], { year: 2017, season: 1, episode: 1 });
ok(vietnamWar, 'Válka ve Vietnamu The Vietnam War S01E01 CZ.mkv');                       // jiný náš název, žádné cizí slovo
ok(vietnamWar, 'Válka ve Vietnamu 2017 S01E01 The Vietnam War.mkv');                     // rok mezi názvem a značkou nevadí
const t2 = named('movie', [['Terminátor 2: Den zúčtování'], ['Terminátor 2: Deň zúčtovania'], ['Terminator 2: Judgment Day'],
    ['Terminátor 2', 'franchise', { short: true }], ['Den zúčtování', 'franchise', { short: true }], ['Judgment Day', 'franchise', { short: true }]],
    { year: 1991 });
ok(t2, 'Terminátor 2 Den zúčtování - Terminator 2 Judgment Day  (1991) USA Akčni Cz dab.avi');   // bez značky dílu beze změny

// 2) jazykové značky před názvem se nepočítají
const nedokonale = named('series', [['Nedokonalé ženy'], ['Imperfect Women']], { year: 2026, season: 1, episode: 1 });
ok(nedokonale, 'tit.cz Nedokonalé ženy_S01E01_Eleanor');
const mccabe = named('movie', [['McCabe a paní Millerová'], ['McCabe and Mrs Miller']], { year: 1971 });
ok(mccabe, 'western cz tit-McCabe and Mrs Miller (1971)-cz tit.mkv');

// 3) hudební klipy = bonus / ukázka; slovo z našeho názvu ne
const vHlave = named('movie', [['V hlavě'], ['Inside Out']], { year: 2015 });
no(vHlave, 'Culture Beat - Inside Out (Official Video).mp4', 'bonus / ukázka');
no(named('movie', [['Sexbomba od vedle'], ['The Girl Next Door']], { year: 2004 }), 'Bobby Brown - Girl Next Door (Official Music Video).mp4', 'bonus / ukázka');
ok(named('movie', [['Music Video']], { year: 2020 }), 'Music Video (2020) CZ.mkv');
ok(named('movie', [['Lyrics']], { year: 2021 }), 'Lyrics 2021 1080p.mkv');

// ── report 2026-12-20 ──
// 1) "Název A - BB" = sezóna A, díl BB
const haikyuu = named('series', [['Haikyu!!'], ['Haikyuu']], { year: 2014, season: 1, episode: 1 });
no(haikyuu, 'Haikyuu 1 - 02 CZ tit (Lena).mp4');
ok(haikyuu, 'Haikyuu 1 - 01 CZ tit (Lena).mp4');
const dobro = n => named('series', [['Dobrodruzi z vesmíru']], { year: 2003, season: 1, episode: n });
no(dobro(1), 'Dobrodruzi z vesmíru 1 - 04 - Létající hadi.avi');
ok(dobro(4), 'Dobrodruzi z vesmíru 1 - 04 - Létající hadi.avi');
no(dobro(10), 'Dobrodruzi z vesmíru 10 - 50.avi');
ok(named('series', [['Show']], { year: 2020, season: 1, episode: 1 }), 'Show 01 - 12.mkv');    // rozsah s nulou beze změny
ok(named('series', [['Haikyu!!'], ['Haikyuu']], { year: 2014, season: 7, episode: 41 }), 'Haikyuu 7 - 41.mkv');   // 2–9 jako dřív

// 2) Webshare bez délky převezme vyřazení od stejnojmenné kopie na Hellspy / Fastshare (stejná velikost)
const friday = named('movie', [['Pátek třináctého'], ['Friday the 13th']], { year: 2009, runtime: 97 });
const fItems = [
    { f: { ident: 'w1', name: 'Kavej 23 (Piatok trinásteho).mp4', size: 90e6 }, info: null },
    { f: { ident: 'hs:1', hs: true, name: 'Kavej 23 (Piatok trinásteho)', size: 91e6 }, info: { len: 540 } },
    { f: { ident: 'w2', name: 'The Dark Knight.mp4', size: 1828e6 }, info: null },                       // jiná velikost
    { f: { ident: 'hs:2', hs: true, name: 'The.Dark.Knight.cd2', size: 734e6 }, info: { len: 4304 } },
    { f: { ident: 'w3', name: 'Pátek třináctého 2009 CZ.mkv', size: 1e9 }, info: null },
    { f: { ident: 'fs:3', fs: true, name: 'Pátek třináctého 2009 CZ.mkv', size: 1e9 }, info: { len: 540 } },
    { f: { ident: 'hs:4', hs: true, name: 'Pátek třináctého 2009 CZ', size: 1e9 }, info: { len: 5820 } }   // jiná kopie prošla
].map(it => ({ ...it, why: 'název' }));
const fBad = S.durationFilter({ ...friday, names: friday.names }, fItems);
assert.ok(fBad.get('w1') && /podle stejnojmenné kopie/.test(fBad.get('w1')));
assert.ok(!fBad.has('w2'), 'jiná velikost → jiný soubor');
assert.ok(!fBad.has('w3'), 'jiná stejnojmenná kopie délkou prošla');

// 3) slovo + značka dílu + náš název = díl cizího seriálu; číslo místo slova beze změny
const krvava = named('series', [['Krvavá oběť'], ['Blood Sacrifice']], { year: 2026, season: 1, episode: 2 });
no(krvava, 'The Watcher S01E02 Blood Sacrifice 2160p Netflix WEB-DL.mkv');
ok(krvava, 'Blood Sacrifice S01E02 2160p Netflix WEB-DL.mkv');
ok(named('series', [['Její vina'], ['Her Fault']], { year: 2025, season: 1, episode: 2 }), '373006 - 1x02. Její vina (WEBRip-Cz SS23 bt).avi');

// 4) "vs" / "versus" před naším názvem = crossover; "vs" v našem názvu ne
const jasonX = named('movie', [['Jason X']], { year: 2001 });
no(jasonX, 'Fredy-vs-Jason-X CZ Dabing 1080p. Be.20.8.', 'název nesedí');
no(jasonX, 'Freddy versus Jason X.avi', 'název nesedí');
ok(jasonX, 'Jason X (2001) CZ.avi');
ok(named('movie', [['Alien vs. Predator']], { year: 2004 }), 'Vetřelec vs Predátor - Alien vs. Predator (2004).mkv');

// 5) značka uploadera "-H-" před skupinou
ok(named('movie', [['Koe no katači'], ['Koe no Katachi']], { year: 2016 }), '-H- [Himitsu] Koe no Katachi - MOVIE BD 1080p.mp4');

// ── report 2026-12-22 ──
// 1) Fastshare: délka v celých hodinách = neznámá
const incred2 = named('movie', [['Úžasňákovi 2'], ['Incredibles 2']], { year: 2018, runtime: 118 });
const iItems = [
    { f: { ident: 'fs:1', fs: true, name: 'Úžasňákovi 2 (2018) CZ Dabing.mp4' }, info: { len: 3600 } },
    { f: { ident: 'fs:2', fs: true, name: 'Úžasňákovi 2 2018 CZ EN.mkv' }, info: { len: 7200 } },
    { f: { ident: 'fs:3', fs: true, name: 'Úžasňákovi 2 2018 CZ.mkv' }, info: { len: 3000 } },     // jiná délka platí dál
    { f: { ident: 'w1', name: 'Úžasňákovi 2 2018 1080p.mkv' }, info: { len: 3600 } }               // Webshare 3 600 s platí
].map(it => ({ ...it, why: 'název' }));
assert.deepStrictEqual([...S.durationFilter(incred2, iItems).keys()].sort(), ['fs:3', 'w1']);

// 2) soubor bez délky převezme vyřazení od kopie se stejnou velikostí na bajt (libovolný zdroj, ne Fastshare)
const hpS = named('series', [['Harry Potter']], { year: 2026, season: 1, episode: 1 });
const sItems = [
    { f: { ident: 'w1', name: '1.Harry-Potter-a-Kamen-mudrcu.avi', size: 734083068 }, info: null },
    { f: { ident: 'w2', name: '1-Harry-Potter-a-Kamen-mudrcu-cz-dabing.avi', size: 734083068 }, info: { len: 8639 } },
    { f: { ident: 'w3', name: 'Harry Potter S01E01 2026.mkv', size: 2e9 }, info: null },
    { f: { ident: 'w4', name: 'Harry Potter S01E01 2026 CZ.mkv', size: 2e9 }, info: { len: 3659 } },
    { f: { ident: 'w5', name: 'Harry Potter S01E01 2026 1080p.mkv', size: 3e9 }, info: null },
    { f: { ident: 'w6', name: 'Harry Potter S01E01 EN.mkv', size: 3e9 }, info: { len: 9000 } },
    { f: { ident: 'w7', name: 'Harry Potter S01E01 CZ.mkv', size: 3e9 }, info: { len: 3650 } },    // jiná kopie té velikosti prošla
    { f: { ident: 'fs:8', fs: true, name: 'Harry Potter 1 Fastshare.avi', size: 734083068 }, info: null }
].map(it => ({ ...it, why: 'název' }));
const sBad = S.durationFilter(hpS, sItems);
assert.ok(/podle kopie stejné velikosti/.test(sBad.get('w1') || ''));
assert.ok(!sBad.has('w3') && !sBad.has('w5') && !sBad.has('fs:8'));

// 3) herci za pomlčkou: shoda ±0,2 % s ≥ 2 kopiemi → na TMDB stačí ±3 %
const vjj = named('movie', [['Ve jménu jiného']], { year: 2026, runtime: 126 });
const vjjRej = [{ f: { ident: 'r1', name: 'Ve jménu jiného - Eduard Fernández, Mario Casas 2026 Cz Dab mkv' }, info: { len: 7727 } }]
    .map(it => ({ ...it, why: S.judgeFile(it.f, vjj).reason }));
assert.strictEqual(vjjRej[0].why, 'jiný podtitul');
const vjjOk = [7727, 7727, 7728].map((len, i) => ({ f: { ident: `o${i}`, name: `Ve jménu jiného 2026 CZ ${i}.mkv` }, info: { len } }));
assert.deepStrictEqual(S.rescueFiles(vjj, vjjOk, vjjRej).map(it => it.f.ident), ['r1']);
assert.deepStrictEqual(S.rescueFiles(vjj, vjjOk.slice(0, 1), vjjRej), [], 'jen 1 kopie → ±1,5 % na TMDB');

// 4) "(1)" na konci názvu se stejnou délkou jako jiná kopie
const koe = named('movie', [['Koe no katači'], ['Koe no Katachi']], { year: 2016, runtime: 130, olderSame: 3 });
const koeItems = [['[AKT] Koe no Katachi (1).mp4', 7804], ['[TT] Koe no Katachi 1080p.mkv', 7804], ['Koe no Katachi (2).mkv', 6000]]
    .map(([name, len], i) => ({ f: { ident: `k${i}`, name }, info: { len }, why: 'název' }));
assert.deepStrictEqual([...S.durationFilter(koe, koeItems).keys()], ['k2']);

// 5) seriál bez délky dílu: krátká ukázka vypadne; ne anime
const hpShort = [['1. Harry Potter a kámen Mudrců.avi', 115], ['Harry Potter S01E01 2026', 3659], ['Harry Potter 2026 S01E01 CZ', 3650]]
    .map(([name, len], i) => ({ f: { ident: `u${i}`, name }, info: { len }, why: 'název' }));
assert.deepStrictEqual([...S.durationFilter(hpS, hpShort).keys()], ['u0']);
assert.deepStrictEqual([...S.durationFilter({ ...hpS, isAnime: true }, hpShort).keys()], []);

// ── report 2026-12-24 ──
// 1) film z kolekce: "jiný podtitul" se vrátí při shodě ±0,2 % na ≥ 3 kopie a ±5 % na TMDB, bez slova z kolekce
const cliffW = [...new Set(M.nameTokens('Once Upon a Time... in Hollywood Tenkrát v Hollywoodu'))];
const cliff = named('movie', [['Další (ne)zdary Cliffa Boothe'], ['The Adventures of Cliff Booth']],
    { year: 2026, runtime: 141, coll: { i: 2, n: 2, w: cliffW } });
const cliffRej = [['Další (ne)zdary Cliffa Boothe.. Brad Pitt..(2026).Dabing CZ..mkv', 8744],
    ['Další (ne)zdary Cliffa Boothe - Brad Pit (2026) CZdab.1080p.BluRay.mkv', 8737]]
    .map(([name, len], i) => ({ f: { ident: `c${i}`, name }, info: { len } }))
    .map(it => ({ ...it, why: S.judgeFile(it.f, cliff).reason }));
assert.deepStrictEqual(cliffRej.map(it => it.why), ['jiný podtitul', 'jiný podtitul']);
const cliffOk = [8744, 8744, 8737, 8740].map((len, i) => ({ f: { ident: `o${i}`, name: `Další (ne)zdary Cliffa Boothe 2026 CZ ${i}.mkv` }, info: { len } }));
assert.deepStrictEqual(S.rescueFiles(cliff, cliffOk, cliffRej).map(it => it.f.ident), ['c0', 'c1']);
assert.deepStrictEqual(S.rescueFiles(cliff, cliffOk.slice(0, 2), cliffRej), [], 'u kolekce aspoň 3 kopie');
assert.deepStrictEqual(S.rescueFiles({ ...cliff, runtime: 130 }, cliffOk, cliffRej), [], 'TMDB mimo ±5 %');
assert.deepStrictEqual(S.rescueFiles({ ...cliff, coll: { i: 2, n: 2 } }, cliffOk, cliffRej), [], 'bez slov kolekce nic');
const cliffHw = [{ f: { ident: 'h', name: 'Další (ne)zdary Cliffa Boothe - Hollywood (2026) CZ.mkv' }, info: { len: 8744 }, why: 'jiný podtitul' }];
assert.deepStrictEqual(S.rescueFiles(cliff, cliffOk, cliffHw), [], 'slovo z jiného dílu kolekce');

// ── report 2026-12-26 ──
// 1) anime: alias pokračování ("Noragami Aragoto OVA", "Tokyo Ghoul:re") u 1. řady
const anS1 = { isAnime: true, season: 1, episode: 1, alEpisode: 1, alSeason: 1 };
const nora = named('series', [['Noragami'], ['Noragami Aragoto OVA'], ['Noragami: Stray God', 'anime'], ['Stray God', 'anime']], { ...anS1, year: 2014 });
no(nora, '[HorribleSubs] Noragami Aragoto - 01 [720p].mkv', E.SEQUEL_ALIAS);
no(nora, 'Noragami - Aragoto - S1E1 EN', E.SEQUEL_ALIAS);
no(nora, 'Noragami Aragoto OVA - 01.mkv', E.SEQUEL_ALIAS);
ok(nora, '[HorribleSubs] Noragami - 01 [720p].mkv');
ok(nora, '[HorribleSubs] Noragami - 01 A Housecat, a Stray God, and a Tail (2014).mkv');
ok({ ...nora, alW: ['noragami', 'aragoto'] }, '[HorribleSubs] Noragami Aragoto - 01 [720p].mkv');   // AniList sezóny má "aragoto"
const ghoulNames = [['Tokijský Ghúl'], ['Tokyo Ghoul'], ['Tokyo Ghoul:re'], ['Toukyou Ghoul', 'anime']];
const ghoul = named('series', ghoulNames, { ...anS1, year: 2014 });
no(ghoul, '[HorribleSubs] Tokyo Ghoul re - 01 [720p].mkv', E.SEQUEL_ALIAS);
no(ghoul, 'Tokyo Ghoul:Re 1x1', E.SEQUEL_ALIAS);
ok(ghoul, 'Tokyo Ghoul - S01E01 - Tragedy.mkv');
// AniList název sezóny splynul s franšízovým ("Tokyo Ghoul:re" jako 3. řada) → slova z AniList záznamu, ne ze seznamu
ok({ ...ghoul, alW: ['tokyo', 'ghoul', 're'] }, '[HorribleSubs] Tokyo Ghoul re - 01 [720p].mkv');
// zkrácený kratší název ("Naruto" z "Naruto: Shippūden") ne; značky sezóny a obecná slova ne
assert.deepStrictEqual(E.sequelAliases(named('series', [['Naruto: Shippūden'], ['Naruto', 'franchise', { short: true, full: 'Naruto: Shippūden' }]],
    { ...anS1, alW: ['naruto', 'shippuuden'] })), []);
assert.deepStrictEqual(E.sequelAliases(named('series', [['Cyberpunk: Edgerunners'], ['Cyberpunk: Edgerunners II'], ['Mushoku Tensei: Jobless Reincarnation'],
    ['Mushoku Tensei: Jobless Reincarnation Part 2'], ['Hellsing Ultimate'], ['Hellsing Ultimate Series']], { ...anS1, alW: ['cyberpunk', 'hellsing'] })), []);
assert.deepStrictEqual(E.sequelAliases({ ...nora, isAnime: false }), [], 'jen anime');
assert.deepStrictEqual(E.sequelAliases({ ...nora, names: nora.names.filter(n => n.kind === 'franchise') }), [], 'bez AniList názvů nic');

// 2) film z kolekce: "<název kolekce> <naše pořadí>, <náš název>"
const svejkW = ['good', 'soldier', 'svejk', 'dobry', 'vojak'];
const svejk2 = named('movie', [['Poslušně hlásím'], ['I Dutifully Report'], ['Dobrý voják Švejk - II. Díl']], { year: 1958, coll: { i: 2, n: 2, w: svejkW } });
assert.strictEqual(j(svejk2, 'Dobrý voják Švejk 2, Poslušně hlásím (1957) UP UHD cz.mkv').reason, E.COLL_PREFIX);
ok(svejk2, 'Dobry vojak Svejk 2 Poslusne hlasim [1957 Cz] (cz 1080p WEBRip).mkv');
ok(svejk2, 'Dobry-vojak-Svejk-II Poslusne-hlasim');
no(svejk2, 'Dobrý voják Švejk 02 1957 (UHD) cz By LII .mkv');        // za pořadím není náš název
no(svejk2, 'Dobrý voják Švejk 1, Poslušně hlásím (1957).mkv');       // jiné pořadí
no(svejk2, 'Dobrý voják Švejk 2, Poslušně hlásím (1965).mkv');       // rok nesedí
no({ ...svejk2, coll: { i: 2, n: 2 } }, 'Dobrý voják Švejk 2, Poslušně hlásím (1957).mkv');   // bez slov kolekce nic
const hpW = ['harry', 'potter', 'philosophers', 'stone', 'kamen', 'mudrcu', 'chamber', 'secrets', 'tajemna', 'komnata', 'part', '1', 'cast', '2'];
const hp3 = named('movie', [['Harry Potter a vězeň z Azkabanu'], ['Harry Potter and the Prisoner of Azkaban']], { year: 2004, coll: { i: 3, n: 8, w: hpW } });
ok(hp3, 'Harry Potter 3. Harry Potter a vězeň z Azkabanu.avi');
no(hp3, 'Harry Potter 2. Harry Potter a Tajemná komnata.avi');
// číslo v coll.w ("Part 2") se nepočítá jako slovo názvu kolekce
const hp2 = named('movie', [['Harry Potter a Tajemná komnata'], ['Harry Potter and the Chamber of Secrets']], { year: 2002, coll: { i: 2, n: 8, w: hpW } });
ok(hp2, 'Harry Potter 2. Harry Potter a Tajemná komnata.avi');
assert.strictEqual(E.collPrefixRest('2 Harry Potter 2 Harry Potter a Tajemná komnata', hp2), null);

// ── report 2026-12-30 ──
// 1) jednoslovný název: jiné poslední písmeno není překlep (Nezvěstná × Nezvestní, Oddělení Q × Oddelenie), i↔y ano
const lost = named('series', [['Ztraceni'], ['Lost'], ['Nezvestní']], { year: 2004, season: 1, episode: 9, epRuntime: 43 });
no(lost, "Nezvěstná - S1E9 Child's Play CS");
no(lost, 'Nezvěstná S01E09 CZ Dabing.avi');
no(lost, 'Nezvěstná+S01E09-10+2017+CZ+dab+1080p Dětská+hra.mkv');
assert.strictEqual(M.repairName('Nezvěstná S01E09 CZ Dabing.avi', ['Nezvestní'], 1, 9), null);
assert.strictEqual(M.repairName('Nezvestný S01E01 SKdab', ['Nezvestní'], 1, 1).how, 'překlep');
assert.strictEqual(M.repairName('Simsonovci s01e01 - Vánoce u Simpsonových.mkv', ['Simpsonovci'], 1, 1).how, 'překlep');
assert.strictEqual(M.repairName('Simps.novi S15E13  FHD 1080p CZ.mkv', ['Simpsonovi'], 15, 13).how, 'překlep');
const sev = named('series', [['Odloučení'], ['Severance'], ['Oddelenie']], { year: 2022, season: 1, episode: 7 });
no(sev, 'Oddělení Q S01E07 1080p CZ Dabing.mkv');
no(sev, 'Oddělení Q_S01E07_7_ díl.mkv');
assert.strictEqual(M.repairName('Dinosauři S01E01 Vzestup.mkv', ['Dinosaurs'], 1, 1), null);
assert.strictEqual(M.repairName('Dinosaurus.1x01.Straslivy.megalosaurus.wmv', ['Dinosaurs'], 1, 1).how, 'překlep');

// 2) delší název stejnojmenného seriálu před značkou dílu ("Kravaťáci L.A." × Kravaťáci)
const suits = named('series', [['Kravaťáci'], ['Suits']], { year: 2011, season: 1, episode: 5,
    sameName: [{ y: 2018, v: 11, c: 'jp', n: ['suits'] }, { y: 2025, v: 66, c: 'us', n: ['suits la', 'kravataci la'] }, { ours: true, v: 6113, c: 'us' }] });
no(suits, 'Kravaťáci L.A. S01E05-13 2025 CZ dab 1080p - Jsi na to sám.mkv', 'jiný seriál (kravataci la 2025)');
no(suits, 'Suits L A S01E05 Youre On Your Own 1080p AMZN WEB-DL DDP5 1 H 264-NTb.mkv', 'jiný seriál (suits la 2025)');
no(suits, 'Suits.L.A.S01E05.1080p.AMZN.WEB-DL.DDP5.1.H.264-NTb');
no(suits, 'Kravataci Suits LA S01E05 CZ dabing HD 1080p.mp4');
ok(suits, 'Kravaťáci S01E05 CZ dabing 1080p.mkv');
ok(suits, 'Suits.S01E05.Bail.Out.720p.WEB-DL.mkv');
ok(suits, 'Kravaťáci S01E05 - Na kauci (L.A. Law parodie).mkv');      // "LA" až za značkou dílu
assert.strictEqual(E.longerOtherName({ name: 'Kravaťáci L.A. - 05' }, suits, { others: suits.sameName.filter(o => !o.ours) }), null, 'bez značky dílu nic');

// 3) film: TMDB má délku jiné verze (Duel 74 min TV × 89 min kino) – shluk ≥ 5 se známou délkou a naším rokem
const duel = named('movie', [['Duel']], { year: 1971, runtime: 74, newerSame: 66 });
const dl = (id, name, len) => ({ f: { ident: id, name }, info: { len } });
const duelItems = [
    ...[1, 2, 3, 4, 5].map(i => dl(`y${i}`, `Duel (1971) CZ Dabing ${i} 1080p.mkv`, 5355 + i)),
    dl('ny', 'Duel 1080p CZ.mkv', 5350), dl('pal', 'Duel (1971) CZ PAL.avi', 5160), dl('long', 'Duel (1971) 4K.mkv', 6360)];
const dBad30 = S.durationFilter(duel, duelItems);
assert.deepStrictEqual([...dBad30.keys()].sort(), ['long', 'pal']);
const duel4 = duelItems.filter(it => it.f.ident !== 'y5');
assert.strictEqual(S.durationFilter(duel, duel4).size, duel4.length, 'shluk < 5');
const duelNy = duelItems.map(it => /^y[1-3]$/.test(it.f.ident) ? dl(it.f.ident, `Duel CZ ${it.f.ident}.mkv`, it.info.len) : it);
assert.strictEqual(S.durationFilter({ ...duel, newerSame: 0 }, duelNy).size, duelNy.length, 'méně než 5 s naším rokem');
assert.strictEqual(S.durationFilter({ ...duel, runtime: 60 }, duelItems).size, duelItems.length, 'medián mimo ×1,3');
assert.strictEqual(S.durationFilter(duel, [...duelItems, dl('ok', 'Duel (1971) TV verze.mkv', 74 * 60)]).size, 8, 'některá kopie délkou prošla');

console.log('opravy: ✓');
