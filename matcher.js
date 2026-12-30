// matcher.js — čisté funkce pro párování názvů souborů z Webshare
// (bez sítě, aby šly snadno testovat)

// Slova, která se při porovnání názvů ignorují
const STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'und', 'le', 'la', 'les', 'der', 'die', 'das']);

// Odstraní diakritiku, malá písmena, & → and, vše mimo písmena/čísla → mezera
// Odstraní diakritiku. Písmena, která NFD nerozloží (polské ł, severské ø, německé ß …), se přepíší –
// jinak by se smazala ("świateł" → "swiate" a soubor "swiatel" by neprošel)
const FOLD = {
    'ł': 'l', 'Ł': 'L', 'ø': 'o', 'Ø': 'O', 'ß': 'ss', 'ẞ': 'SS', 'đ': 'd', 'Đ': 'D', 'ð': 'd', 'Ð': 'D',
    'æ': 'ae', 'Æ': 'AE', 'œ': 'oe', 'Œ': 'OE', 'þ': 'th', 'Þ': 'Th', 'ı': 'i', 'ħ': 'h', 'Ħ': 'H'
};
function fold(str) {
    return unescapePct(String(str || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[łŁøØßẞđĐðÐæÆœŒþÞıħĦ]/g, c => FOLD[c]);
}
// Hellspy vrací v názvu zakódované znaky ("Fugú-šoku %22kanteiši%22", "Mlad%C3%A9_pu%C5%A1ky") → %XX jako UTF-8;
// "+" jako mezera jen v takovém názvu; neplatná sekvence zůstane, jak je
function unescapePct(s) {
    if (!/%[0-9a-f]{2}/i.test(s)) return s;
    return s.replace(/(?:%[0-9a-f]{2})+/gi, m => { try { return decodeURIComponent(m); } catch (_) { return m; } })
        .replace(/\+/g, ' ');
}

function normalize(str) {
    return fold(str)
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/['’`´]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

// Řadové číslovky a římská čísla → číslice, aby "Druhá světová válka" = "2.světová válka";
// stejná slova v různém zápisu: "Ford vs Ferrari" = "Ford v Ferrari", "Doktor House" = "Dr. House"
const ORDINALS = { prvni: '1', druha: '2', druhy: '2', druhe: '2', treti: '3', ctvrta: '4', ctvrty: '4', ii: '2', iii: '3',
    vs: 'v', versus: 'v', doktor: 'dr', doctor: 'dr', volume: 'vol' };

// francouzské řadové číslovky "1ère", "2ème", "1er", "2e" → číslo ("Apocalypse la 2ème Guerre mondiale")
const FR_ORD = /^(\d{1,2})(?:er|ere|eme|e)$/;
function tokens(str) {
    const n = normalize(str);
    return n ? fiveO(n.split(' ').map(t => ORDINALS[t] || (FR_ORD.test(t) ? t.replace(FR_ORD, '$1') : t))) : [];
}
// Oddělovač před každým tokenem, zarovnané s tokens() (pomlčka mezi číslem a slovy apod.)
function tokenSeps(str) {
    const s = fold(str).toLowerCase().replace(/&/g, ' and ').replace(/['’`´]/g, '');
    const out = [];
    let last = 0;
    for (const m of s.matchAll(/[a-z0-9]+/g)) { out.push(s.slice(last, m.index)); last = m.index + m[0].length; }
    return out;
}
// "Hawaii 5-0" = "5-O" = "5 O" = "Five-0" = "Five-O" → "5 0"
function fiveO(t) {
    for (let i = 0; i + 1 < t.length; i++) {
        if ((t[i] === '5' || t[i] === 'five') && (t[i + 1] === 'o' || t[i + 1] === '0')) { t[i] = '5'; t[i + 1] = '0'; }
    }
    return t;
}
// Tokeny se zachovanou velikostí písmen, zarovnané s tokens() (pro zkratky jako "NCIS LA")
function rawTokens(str) {
    const n = fold(str)
        .replace(/&/g, ' and ').replace(/['’`´]/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim();
    return n ? n.split(' ') : [];
}

// Skupiny v hranatých závorkách na začátku ("[SubsPlease] ", "[DB]") – pro porovnání názvu se odstraní,
// jinak by jednoslovný název nebyl první ("[DB]Working!!_-_01")
// "[Nekomoe kissaten][Chii Fuyo][01][1080p]" → "Chii Fuyo [01][1080p]" (závorka před číslem dílu je název)
// Úvodní značka uploadera v kulaté závorce: "(Lena BL) Junjou Romantica …", "(B-A) …" – 1–2 slova bez čísel,
// za závorkou mezera ("(500) Days of Summer", "(2019)", "(Ne)zadaní" ani "(plechova-kavalerie)" se neodstraní)
const LEAD_PAREN = /^\s*\(([^()]*)\)(?=[\s_.\-]|$)\s*[-_.]*\s*/;
function uploaderParen(inner) {
    if (/\d/.test(inner)) return false;
    if (/\p{L}{3,}-\p{L}{3,}/u.test(inner)) return false;   // "(plechova-kavalerie)" – adresa pořadu = název, ne značka
    const words = inner.split(/[^\p{L}]+/u).filter(Boolean);
    return words.length >= 1 && words.length <= 2;
}
function stripLeadingGroups(fileName) {
    let s = String(fileName || '');
    const re = /^\s*\[([^\]]*)\]\s*[-_.]*\s*/;
    let m;
    for (;;) {
        if ((m = s.match(re))) {
            const rest = s.slice(m[0].length);
            if (/[a-z]{2}/i.test(m[1]) && /^\[\s*\d{1,4}(?:v\d)?(?:\s*end)?\s*\]/i.test(rest)) return `${m[1].trim()} ${rest}`;
            s = rest;
        } else if ((m = s.match(LEAD_PAREN)) && uploaderParen(m[1]) && s.slice(m[0].length).trim()) {
            s = s.slice(m[0].length);
        } else if ((m = s.match(/^\s*-[A-Za-z]-\s+/)) && s.slice(m[0].length).trim()) {
            s = s.slice(m[0].length);                // značka uploadera "-H- [Himitsu] Koe no Katachi …"
        } else break;
    }
    return s;
}
function fileTokens(fileName) {
    return tokens(stripLeadingGroups(fileName));
}

// Významná slova názvu (bez stopwords); když by nezbylo nic, vrátí všechna
function nameTokens(name) {
    const all = tokens(name);
    const sig = all.filter(t => !STOPWORDS.has(t));
    return sig.length ? sig : all;
}

// Text vhodný jako dotaz na Webshare (bez diakritiky a speciálních znaků)
function queryText(str) {
    return fold(str)
        .replace(/[:!?*\/\\"„“’‘´`]/g, ' ')   // typografický apostrof ("Sex O’Clock") → mezera
        .replace(/\s+/g, ' ')
        .trim();
}

// Je název psaný latinkou (bez japonštiny, azbuky apod.)?
function isLatin(str) {
    return /^[\x00-\x7FÀ-ɏḀ-ỿ\s'’–—-]+$/.test(String(str || ''));
}

// Část názvu před dvojtečkou / pomlčkou s mezerami ("Pán prstenů: Společenstvo" → "Pán prstenů")
function shortTitle(str) {
    const s = String(str || '');
    const m = s.split(/\s*[:]\s+|\s+[-–—]\s+/)[0].trim();
    return m && m.length >= 3 && m !== s ? m : null;
}

// Pokud název obsahuje všechna významná slova hledaného názvu
// - jednoslovný název musí být na začátku souboru (do 3. slova) nebo hned před rokem,
//   aby "Batman" nesedělo na "Lego Batman" apod.
// - víceslovný název musí být na začátku; před ním smí stát jen číslo/značka dílu/rok
//   nebo jiný náš název (CZ "Válka ve Vietnamu - The Vietnam War"), jinak by
//   "Inside the Vietnam War" / "Turning Point The Vietnam War" sedělo na "The Vietnam War"
// year = rok titulu, maxYear = nejpozdější rok, který soubor ještě smí nést (u seriálu i pozdější řady)
function titleMatches(fileName, name, others, year, maxYear = year ? year + 1 : null) {
    const ft = fileTokens(fileName);
    const nt = nameTokens(name);
    if (!nt.length || !ft.length) return false;
    const set = new Set(ft);
    if (!nt.every(t => set.has(t))) return false;
    if (nt.length === 1) {
        const sig = ft.filter(t => !STOPWORDS.has(t));
        const idx = sig.indexOf(nt[0]);
        if (idx === 0) return true;
        const next = sig[idx + 1];
        if (idx > 0 && PREFIX_BAD.has(sig[idx - 1])) return false;   // "Lego Batman 2022"
        // před názvem jen číslo / značka dílu a soubor má značku dílu ("2 Reacher CZ S01E02")
        if (idx > 0 && sig.slice(0, idx).every(t => PREFIX_OK.test(t)) && looksLikeEpisode(fileName)) return true;
        // před názvem přesně náš rok ("2007 Ratatouille", "1995 Se7en", "2020_Šarlatán") – jen rok, ne jiné číslo
        if (idx === 1 && year && sig[0] === String(year)) return true;
        if (!next || !/^(19|20)\d{2}$/.test(next)) return false;
        // náš název až za značkou dílu a dalším slovem, před značkou cizí název = název dílu jiného seriálu
        // ("Neporazitelný - Invincible S01E01 - Je čas (2021)" × Čas); "Strašák.S01E01.The Scarecrow.2026"
        // a "Čmuchalové S01E01, Bloodhounds (2023)" (název hned za značkou) zůstávají
        const mi = sig.findIndex(t => /^(s\d{1,2}e\d{1,4}|\d{1,2}x\d{1,4})$/.test(t));
        if (mi > 0 && mi < idx - 1 && sig.slice(0, mi).some(t => /^[a-z]{2,}$/.test(t))) {
            const pre = sig.slice(0, mi).join(' ');
            const own = (others || []).some(o => {
                if (!o || o === name) return false;
                const h = afterName(pre, o);
                return !!h && h.start === 0;
            });
            if (!own) return false;
        }
        return true;
    }
    // víceslovný název: slova musí jít za sebou ve stejném pořadí (mezery do 3 slov),
    // jinak by "… World 2" sedělo na "… World … Opus 2.0"
    const hit = afterName(fileName, name);
    if (!hit) return false;
    if (hit.start === 0) return true;
    // "vs" / "versus" před naším názvem = crossover ("Fredy-vs-Jason-X" × Jason X); normalizace z "vs" dělá "v"
    // (římskou pětku), proto podle původních slov; ne když "vs" je v našem názvu ("Alien vs. Predator")
    const VS = t => /^(vs|versus)$/i.test(t);
    if (rawTokens(stripLeadingGroups(fileName)).slice(0, hit.startAll).some(VS) && !rawTokens(name).some(VS)) return false;
    const prefix = ft.filter(t => !STOPWORDS.has(t)).slice(0, hit.start);
    const words = prefix.filter(t => !PREFIX_OK.test(t) && !ROMAN_ANY.test(t) && !PREFIX_NOISE.has(t));
    if (!words.length) return true;
    // jedno slovo před názvem ("Batman 5 Temný rytíř", "HNS_Rokudenashi…") – kromě dokumentárních;
    // název začínající předložkou je za cizím slovem skoro vždy konec jiného názvu ("Právník na doživotí", "Veganka na útěku");
    // ne když mezi tím slovem a naším názvem stojí značka dílu – náš název je pak název dílu cizího seriálu
    // ("The Watcher S01E02 Blood Sacrifice" × Krvavá oběť, "HoT - 6x06. Krev mé krve" × Cizinka: Krev mé krve)
    if (words.length === 1 && !PREFIX_BAD.has(words[0]) && !PREPOSITIONS.has(nt[0])
        && !(/[a-z]/.test(words[0]) && prefix.slice(prefix.indexOf(words[0]) + 1).some(t => /^(s\d{1,2}e\d{1,4}|\d{1,2}x\d{1,4})$/.test(t)))) return true;
    // celý náš (víceslovný) název v závorce a přesně náš rok ("Miska_komárov_(The_Mosquito_Bowl)_2026",
    // "Siete francotiradores (Seven Snipers) (2026)") – slovenský / španělský název souboru
    const years = year ? fileYears(fileName, { noRanges: true }) : [];
    if (year && nt.length >= 2 && years.includes(year)) {
        const par = /[(\[]([^()[\]]+)[)\]]/g;
        let p;
        while ((p = par.exec(fileName))) if (nameTokens(p[1]).join(' ') === nt.join(' ')) return true;
    }
    // celý náš víceslovný název hned před naším rokem a jiný rok soubor nenese
    // ("Vietnamská válka_S01E01_Deja.Vu_The Vietnam War_2017_titulky.CZ", "Zakerny.Kapitola.2.Insidious.Chapter.2.2013");
    // ne předložka na začátku ("Hřebík v hlavě - 2015" × "V hlavě")
    if (year && nt.length >= 2 && !PREPOSITIONS.has(nt[0]) && years.length && years.every(y => y === year)) {
        const ft = tokens(fileName);
        for (let i = 1; i + nt.length < ft.length; i++) {
            if (ft[i + nt.length] !== String(year)) continue;
            if (nt.every((t, k) => ft[i + k] === t)) return true;
        }
    }
    // soubor nese rok a žádný není náš → text za pomlčkou není náš název, ale jiné dílo
    // ("Zlomové okamžiky - Válka ve Vietnamu S01E05 (2025)" × Válka ve Vietnamu 2017)
    if (year && years.length && !years.some(y => y >= year - 1 && y <= (maxYear || year + 1))) return false;
    // název oddělený pomlčkou ("Filmy od LM --- Temný rytíř povstal") – ne za značkou dílu, před kterou stojí
    // jiný název ("All Creatures Great & Small - s01e02 - Dog Days" je díl jiného seriálu);
    // značka na začátku nevadí ("S01E10 Operace Overlord - Druhá světová válka, Cena říše")
    const raw = stripLeadingGroups(fileName);
    const mark = raw.match(/(?:^|[\s._\-[(])(s\d{1,2}\s?e\d{1,4}|\d{1,2}x\d{1,4})(?=$|[\s._\-\])])/i);
    const markAt = mark && /\p{L}/u.test(raw.slice(0, mark.index)) ? mark.index : Infinity;
    const re = /\s+[-–—]+\s+|-{2,}|_-_|\s+\|\s+/g;
    let m;
    while ((m = re.exec(raw))) {
        if (m.index > markAt) break;
        const h = afterName(raw.slice(m.index + m[0].length), name);
        if (h && h.start === 0) return true;
    }
    // před názvem jiný náš název (CZ "Válka ve Vietnamu The Vietnam War") – ne když mezi ním a značkou dílu stojí
    // cizí slovo: náš název je pak až název dílu jiného seriálu ("2 světová válka Ženy v první linii S01E01 Za
    // nepřátelskou linií" × Druhá světová válka: Za nepřátelskou linií); bez značky dílu beze změny
    const pre = prefix.join(' ');
    const ours = new Set((others || []).flatMap(o => nameTokens(o || '')));
    return (others || []).some(o => {
        if (!o || o === name) return false;
        const h = afterName(pre, o);
        if (!h || h.start !== 0) return false;
        const mi = h.rest.findIndex(t => /^(s\d{1,2}e\d{1,4}|\d{1,2}x\d{1,4})$/.test(t));
        return !(mi > 0 && h.rest.slice(0, mi).some(t => !PREFIX_OK.test(t) && !ROMAN_ANY.test(t) && !PREFIX_NOISE.has(t) && !ours.has(t)));
    });
}
// předložky na začátku názvu ("Na doživotí", "Na útěku", "Z pekla") – samotné "k" ne ("K-pop …")
const PREPOSITIONS = new Set('na v ve z ze za do po o u ke s se od pro pod nad pred'.split(' '));
// slova před názvem, která se nepočítají (poznámky uploaderů, přípona kanálu, jazykové značky): "Novinka_fv_…",
// "Horror MKV-…", "tit.cz Nedokonalé ženy_S01E01", "[HorribleSubs] CZ(SK) Tensei Shitara Slime Datta Ken - 01"
const PREFIX_NOISE = new Set(['novinka', 'novinky', 'fv', 'mkv', 'avi', 'mp4', 'tit', 'titulky', 'cz', 'sk', 'dabing', 'dab']);
// slova, která smí stát před názvem: číslo, značka dílu, rok, římská číslice
const PREFIX_OK = /^(\d{1,4}|s\d{1,2}(e\d{1,4})?|e\d{1,4}|ep\d{0,4}|\d{1,2}x\d{1,4})$/;
const ROMAN_ANY = /^(i{1,3}|iv|v|vi{1,3}|ix|x)$/;
// slova před názvem, která značí jiný (dokumentární/odvozený) titul: "Inside the Vietnam War", "Lego Batman"
const PREFIX_BAD = new Set(('inside behind making becoming beyond lego untold secret secrets return revisiting remembering ' +
    'uncovering unmasking reliving decoding history story truth road after before ultimate complete official unofficial ' +
    'tribute parody honest pitch skutecna skutecny skutecne real true').split(' '));

// Roky v názvu souboru (1920–2035)
function fileYears(fileName, { noRanges = false } = {}) {
    const out = [];
    // ne rozlišení (1920x1080) ani CRC v hranatých závorkách ([1989E8F0])
    const re = /(?:^|[^0-9x])((?:19|20)\d{2})(?![0-9]|p\b|x\d)/gi;
    let m;
    let s = String(fileName).replace(/\[[0-9A-F]{8}\]/gi, ' ');
    // podpis uploadera s rokem na úplném konci ("… Top2026", "… BeDev2026", "…-[Feranki1980].mp4"):
    // slovo s velkým a pak malým písmenem a hned rok – ne "CZdabing1985", "DABING2015", "úteku2025"
    s = s.replace(/([\s.\-[_])(\p{Lu}\p{Ll}\p{L}*)(?:19|20)\d{2}(\]?(?:\.[A-Za-z0-9]{2,4})?)\s*$/u, '$1$2$3');
    // rozsah let ("1858 - 1961", "2004-2005", "Červenec 1967 - Prosinec 1967", "June.1968-May.1969")
    // = období děje / vysílání, ne rok vydání
    if (noRanges) s = s.replace(/(?<![0-9])[12]\d{3}[\s._]*[-–][\s._]*(?:\p{L}+[\s._]+)?[12]\d{3}(?![0-9])/gu, ' ');
    while ((m = re.exec(s))) {
        const y = parseInt(m[1], 10);
        if (y >= 1920 && y <= 2035) out.push(y);
    }
    return out;
}

// Vyčistí název souboru od technických údajů, které se pletou s čísly epizod
function stripTech(n) {
    return n
        .replace(/\b(19|20)\d{2}\b/g, ' ')
        .replace(/\b\d{3,4}\s*[pi]\b/g, ' ')
        .replace(/\b(4k|8k|uhd|fhd|hd|sd)\b/g, ' ')
        .replace(/\b[xh]\s*26[45]\b/g, ' ')
        .replace(/\b(hevc|avc|av1|xvid|divx)\b/g, ' ')
        .replace(/\b\d{1,2}\s*bit\b/g, ' ')
        .replace(/\b[1-9]\s+[01]\b/g, ' ')          // 5 1 / 7 1 / 2 0 (zvukové kanály po normalizaci)
        // kodek i s kanály: "DDP5.1" / "AAC5.1" → po normalizaci "ddp5 1" (jinak by "1" vypadalo jako díl)
        .replace(/\b(ddp?|dts|ac3|eac3|aac|flac|mp3|opus|truehd|atmos)\s*\d?(?:\s+[01])?\b/g, ' ')
        .replace(/\b\d{3,4}\s*x\s*\d{3,4}\b/g, ' ')    // 1920x1080
        .replace(/\b[0-9a-f]{8}\b/g, ' ')                // CRC [ABCD1234]
        .replace(/\s+/g, ' ')
        .trim();
}

// Rozpozná sezónu a epizodu z názvu souboru.
// excludeTokens = slova hledaného názvu (aby "Mob Psycho 100" nebylo epizoda 100)
// Vrací { season, episode, explicit } – explicit = měl SxxEyy / NxNN
const AIR_DATE = /\b(?:19|20)\d{2} (?:0[1-9]|1[0-2]) (?:0[1-9]|[12]\d|3[01])\b/g;   // po normalize: "2026 01 16"
// Rozsah dílů ve značce: "S01E01E02", "S01E01-E02", "S01E01-02", "1x01-02", "1x01+02", "1x01-1x02" → { season, from, to }.
// Na surovém názvu (normalize by smazal rozdíl mezi "-" a mezerou); konec rozsahu nejvýš o 4 díly dál
// ("S01E01 - 2004", "S01E01-720p", "01x01 - 2nd Stage" ani "S01E01 - 5.1" rozsah nejsou).
function episodeRange(fileName) {
    const raw = String(fileName || '').toLowerCase();
    const res = [
        /s0*(\d{1,2})[ ._]?e0*(\d{1,4})[ ._]?[-+&]?[ ._]?e0*(\d{1,4})(?![\da-z]|\.\d)/,
        /s0*(\d{1,2})[ ._]?e0*(\d{1,4})[ ._]?[-+&][ ._]?0*(\d{1,4})(?![\da-z]|\.\d)/,
        /(?:^|[^\da-z])(\d{1,2})x0*(\d{1,4})[ ._]?[-+&][ ._]?(?:\d{1,2}x)?0*(\d{1,4})(?![\da-z]|\.\d)/
    ];
    for (const re of res) {
        const m = raw.match(re);
        if (!m) continue;
        const season = +m[1], from = +m[2], to = +m[3];
        if (to > from && to - from <= 4) return { season, from, to };
    }
    return null;
}

function parseEpisode(fileName, excludeTokens, restTokens) {
    // datum vysílání ("Dateline.NBC.2026.01.16.…") není díl ani sezóna
    // – takový soubor má díl jen se značkou SxxEyy / NxNN, jinak "bez čísla dílu"
    const n0 = normalize(fileName);
    let n = n0.replace(AIR_DATE, ' ');
    const hasDate = n !== n0;
    let season = null, episode = null, explicit = false;

    // S01E05, S1 E5, S01.E05, S01-E05
    let m = n.match(/\bs\s?(\d{1,2})\s?e\s?(\d{1,4})\b/);
    if (m) return { season: +m[1], episode: +m[2], explicit: true };
    // S01E05 slepené s dalším textem (např. "s01e05v2")
    m = n.match(/s(\d{1,2})e(\d{1,4})(?![0-9])/);
    if (m) return { season: +m[1], episode: +m[2], explicit: true };
    // [1.04] / (1.04) – sezóna.díl v závorce
    m = String(fileName).match(/[\[(]\s*(\d{1,2})\.(\d{2,3})\s*[\])]/);
    if (m) return { season: +m[1], episode: +m[2], explicit: true };
    // [Cap.101] – španělské značení v hranaté závorce: sezóna a díl (101 = S01E01, 1012 = S10E12)
    m = String(fileName).match(/\[\s*cap[ ._]*(\d{1,2})(\d{2})\s*\]/i);
    if (m && +m[1] > 0 && +m[2] > 0) return { season: +m[1], episode: +m[2], explicit: true };
    // 1x05, 5x7 (Hellspy často bez nuly)
    m = n.match(/\b(\d{1,2})x(\d{1,4})\b/);
    if (m) return { season: +m[1], episode: +m[2], explicit: true };
    // 01E06 – sezóna a díl bez "S" ("Na seznamu smrti 01E06")
    m = n.match(/\b(\d{2})e(\d{2,3})\b/);
    if (m && +m[1] > 0) return { season: +m[1], episode: +m[2], explicit: true };

    if (hasDate) return { season: null, episode: null, explicit: false };

    // Sezóna: "season 2", "2nd season", "s2", "2 serie", "2 rada"
    m = n.match(/\b(\d{1,2})(?:st|nd|rd|th)\s?season\b/) || n.match(/\bseason\s?(\d{1,2})\b/) ||
        n.match(/\b(\d{1,2})\s?season\b/) ||
        n.match(/\bs(\d{1,2})\b/) || n.match(/\b(\d{1,2})\s(?:serie|series|rada|sezona|seria)\b/) ||
        n.match(/\b(?:serie|rada|sezona|seria)\s(\d{1,2})\b/);
    if (m) season = +m[1];

    // Epizoda: "ep 05", "episode 5", "e05", "dil 5", "5 dil", "cast 5"
    m = n.match(/\b(?:ep|episode|epizoda|e)\s?(\d{1,4})\b/) ||
        n.match(/\b(\d{1,4})\s(?:dil|cast)\b/) || n.match(/\b(?:dil|cast)\s(\d{1,4})\b/);
    if (m && !/^(19|20)\d{2}$/.test(m[1])) return { season, episode: +m[1], explicit: false };

    // Holé číslo hned za názvem (název je z hledání vyřazený, takže "Mob Psycho 100" ani "2.světová" nepřekáží)
    if (Array.isArray(restTokens)) {
        const restNums = stripTech(restTokens.join(' ')).split(' ').filter(t => /^\d{1,4}$/.test(t));
        if (season !== null) {
            const i = restNums.findIndex(t => +t === season);
            if (i !== -1 && restNums.length > 1) restNums.splice(i, 1);
        }
        if (restNums.length) return { season, episode: +restNums[0], explicit: false };
        m = restTokens.join(' ').match(/\b(\d{1,4})v\d\b/);
        return { season, episode: m ? +m[1] : null, explicit: false };
    }
    // Holé číslo: nejdřív " - 05" v původním názvu, pak samostatné číslo
    const raw = fold(fileName).toLowerCase();
    const dash = raw.match(/\s[-–]\s(\d{1,4})(?:v\d)?(?=[\s\[\(._]|$)/);
    const excl = new Set((excludeTokens || []).map(String));
    if (dash && !excl.has(String(+dash[1])) && !excl.has(dash[1])) {
        return { season, episode: +dash[1], explicit: false };
    }
    const nums = stripTech(n).split(' ').filter(t => /^\d{1,4}$/.test(t) && !excl.has(t) && !excl.has(String(+t)));
    // číslo sezóny ve tvaru "4 serie" je samostatný token – jednou ho odebereme
    if (season !== null) {
        const i = nums.findIndex(t => +t === season);
        if (i !== -1) nums.splice(i, 1);
    }
    if (nums.length >= 1) return { season, episode: +nums[0], explicit: false };
    m = n.match(/\b(\d{1,4})v\d\b/);
    if (m && !excl.has(String(+m[1]))) return { season, episode: +m[1], explicit: false };

    return { season, episode, explicit };
}

// Vypadá soubor jako díl seriálu? (pro filtrování filmů)
// noParts: "3. část" / "díl 2" se nepočítá (film z kolekce – "Ulice strachu – 3. část: 1666", pořadí hlídá kontrola série)
function looksLikeEpisode(fileName, noParts) {
    const n = normalize(fileName);
    return /\bs\s?\d{1,3}\s?e\s?\d{1,4}\b/.test(n) || /s\d{1,3}e\d{1,4}/.test(n) ||
        /\b\d{1,2}x\d{1,3}\b/.test(n) || /\b(?:ep|episode|epizoda)\s?\d{1,4}\b/.test(n) ||
        /\be\d{2,3}\b/.test(n) || (!noParts && (/\b\d{1,3}\s(?:dil|cast)\b/.test(n) || /\b(?:dil|cast)\s\d{1,3}\b/.test(n)));
}

// Jazyk a typ zvuku z názvu (po celých slovech)
function detectLang(fileName) {
    const n = ' ' + normalize(fileName).replace(/(cz|sk|en)(tit|dab|sub)/g, '$1 $2') + ' ';
    const has = re => re.test(n);
    const cz = has(/\s(cz|cze|czech|cesky|cestina|cs)\s/);
    const sk = has(/\s(sk|svk|slovak|slovensky|slovencina)\s/);
    const en = has(/\s(en|eng|english)\s/);
    const multi = has(/\s(multi|dual)\s/);
    const dub = has(/\s(dab|dabing|dabbing|dabovane|dabovany|dub|dubbed|rychlodabing)\s/);
    const sub = has(/\s(tit|titulky|titulkami|sub|subs|subtitles|forced)\s/);
    return { cz, sk, en, multi, dub, sub };
}

// Skóre jazyka pro řazení (CZ dabing > CZ > CZ titulky > SK …)
function langScore(l) {
    if (l.cz) return l.dub ? 50 : l.sub ? 30 : 40;
    if (l.sk) return l.dub ? 35 : l.sub ? 20 : 25;
    if (l.multi) return 5;
    return 0;
}

function detectQuality(fileName) {
    const n = ' ' + normalize(fileName) + ' ';
    let resolution = null, score = 0;
    if (/\s(2160p|4k|uhd)\s/.test(n)) { resolution = '4K'; score = 4; }
    else if (/\s1080[pi]\s/.test(n) || /\sfhd\s/.test(n)) { resolution = '1080p'; score = 3; }
    else if (/\s720p\s/.test(n) || /\shd\s/.test(n)) { resolution = '720p'; score = 2; }
    else if (/\s(576p|480p|360p|sd|dvdrip|xvid)\s/.test(n)) { resolution = 'SD'; score = 1; }
    const cam = /\s(cam|camrip|hdcam|ts|telesync|tc|hdts|hdtc|telecine|tsrip)\s/.test(n);
    if (cam) score = -1;
    const codec = /\s(hevc|x265|h265)\s/.test(n) ? 'HEVC' : /\s(x264|h264|avc)\s/.test(n) ? 'H.264' : /\sav1\s/.test(n) ? 'AV1' : null;
    const audio = /\s(truehd|atmos)\s/.test(n) ? 'TrueHD' : /\sdts\s/.test(n) ? 'DTS' : /\s(eac3|ddp)\s/.test(n) ? 'DD+' : /\s(ac3|dd)\s/.test(n) ? 'AC3' : /\saac\s/.test(n) ? 'AAC' : null;
    const hdr = /\s(hdr|hdr10|dv|dolby vision)\s/.test(n);
    const source = /\sremux\s/.test(n) ? 'REMUX' : /\s(bluray|bdrip|brrip|bd)\s/.test(n) ? 'BluRay' : /\s(web dl|webdl|webrip|web)\s/.test(n) ? 'WEB' : /\s(dvdrip|dvd)\s/.test(n) ? 'DVD' : /\shdtv\s/.test(n) ? 'HDTV' : null;
    return { resolution, score, codec, audio, hdr, source, cam };
}

// Slova, která za názvem v souboru nevadí (jazyk, kvalita, zdroj, verze …)
const TECH_WORDS = new Set(('cz cze czech cesky sk svk slovak en eng english jap jpn japanese cc multi dual dab dabing dabbing dub dubbed ' +
    'tit titulky sub subs forced hd fhd uhd fullhd ultrahd sd bluray bdrip brrip bd remux webrip web dl webdl hdtv dvdrip dvd rip ' +
    'xvid divx hevc avc aac ac3 dts ddp truehd atmos hdr dv extended ext edition directors cut uncut unrated remastered ' +
    'complete kompletni serie series season sezona rada episode ep epizoda dil cast part mp4 mkv avi vostfr ' +
    'tv ova movie film proper repack internal limited anime capitulo episodio folge odcinek bolum aflevering ' +
    'kvalita dobra pekna prodlouzena rozsirena mpg mpeg wmv ts mov flv m4v webm ' +
    'ddd yeff cam hdcam sbs 3d').split(' '));

// Najde v souboru slova názvu (v pořadí, mezery mezi nimi tolerované – "Rosario to Vampire" ~ "Rosario + Vampire");
// vrací pozici prvního slova a slova, která následují za posledním.
// Člen/spojka (the, of…) v mezeře mezi slovy, který v názvu na tom místě není, shodu ruší:
// "Vietnam The War That Changed America" ≠ "The Vietnam War"
function afterName(fileName, name) {
    const all = fileTokens(fileName);
    const pos2all = [];
    all.forEach((t, i) => { if (!STOPWORDS.has(t)) pos2all.push(i); });
    const ft = pos2all.map(i => all[i]);
    const nt = nameTokens(name);
    if (!nt.length) return null;
    // členy názvu mezi jeho významnými slovy: gaps[j] = členy mezi nt[j-1] a nt[j]
    const nAll = tokens(name);
    const gaps = [];
    if (nt.length < nAll.length && nAll.some(t => !STOPWORDS.has(t))) {
        let j = -1, cur = [];
        for (const t of nAll) {
            if (STOPWORDS.has(t)) { cur.push(t); continue; }
            if (j >= 0) gaps[j + 1] = cur;
            j++; cur = [];
        }
    }
    const checkStops = nAll.some(t => !STOPWORDS.has(t));
    const nStops = new Set(nAll.filter(t => STOPWORDS.has(t)));
    for (let i = 0; i < ft.length; i++) {
        if (ft[i] !== nt[0]) continue;
        let pos = i, ok = true;
        for (let j = 1; j < nt.length; j++) {
            const k = ft.indexOf(nt[j], pos + 1);
            if (k === -1 || k - pos > 3) { ok = false; break; }
            if (checkStops) {
                // člen, který v názvu je, ale jinde ("Vietnam The War" × "The Vietnam War"); chybějící/navíc "a" nevadí
                const allowed = gaps[j] || [];
                const extra = all.slice(pos2all[pos] + 1, pos2all[k]).filter(t => STOPWORDS.has(t));
                if (extra.some(t => !allowed.includes(t) && nStops.has(t))) { ok = false; break; }
            }
            pos = k;
        }
        if (ok) return { start: i, rest: ft.slice(pos + 1), endAll: pos2all[pos], startAll: pos2all[i] };
    }
    return null;
}

// Podtitul za dvojtečkou ("Druhá světová válka: Cena říše" → "Cena říše") – soubory se tak často jmenují
function subTitle(str) {
    const parts = String(str || '').split(/\s*:\s+|\s+[-–—]\s+/);
    if (parts.length < 2) return null;
    const sub = parts.slice(1).join(' ').trim();
    const nt = nameTokens(sub);
    if (nt.length < 2 || !nt.some(t => t.length >= 4)) return null;
    if (/^(season|part|serie|series|rada|cast|the movie|movie|film)\b/i.test(normalize(sub))) return null;
    return sub;
}

const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
// Značka pokračování hned za názvem ("Capu2", "II", "2nd season", "S2", "Název 2 - 05") → číslo sezóny
function sequelSeason(rest) {
    const a = rest && rest[0], b = rest && rest[1];
    if (!a) return null;
    if (ROMAN[a]) return ROMAN[a];
    let m = a.match(/^s(\d)$/) || a.match(/^(\d)(?:st|nd|rd|th)$/) || a.match(/^[a-z]{2,}([2-9])$/);
    if (m) return +m[1];
    if (/^[2-9]$/.test(a) && b && /^\d{1,4}$/.test(b)) return +a;
    return null;
}

// "Haikyuu 1 - 02", "Dobrodruzi z vesmíru 10 - 50": A - BB hned za názvem (A 1–2 číslice bez nuly, BB 2–3 číslice,
// mezi nimi pomlčka) = sezóna A, díl BB jako "AxBB"; 2–9 i bez pomlčky řeší sequelSeason, "01 - 12" (rozsah) a roky ne.
// hit = výsledek afterName (rest bez členů, endAll = konec názvu ve všech tokenech)
function dashSeason(fileName, hit) {
    const a = hit && hit.rest[0], b = hit && hit.rest[1];
    if (!/^[1-9]\d?$/.test(a || '') || !/^\d{2,3}$/.test(b || '')) return null;
    const x = stripLeadingGroups(fileName), all = tokens(x), seps = tokenSeps(x);
    const ia = all.indexOf(a, hit.endAll + 1);
    if (ia < 0 || all[ia + 1] !== b) return null;
    return /[-–—]/.test(seps[ia + 1] || '') ? +a : null;
}

// Zkrácený název ("Druhá světová válka" z "Druhá světová válka: Cena říše") je šum,
// když v souboru nezačíná (do 2. slova) nebo za ním stojí jiný podtitul ("… v barvách", "… Na frontě").
// Jedno slovo před ním projde jen jako číslo / značka dílu, poznámka uploadera nebo slovo z plného názvu
// (i slepené: "Sum1" z "S.U.M.1"; "Terminátor Den zúčtování") – jinak je to cizí titul, který náš zkrácený
// název jen končí ("Celebrity Crime Scene", "Apokalypsa 2. světová válka", "Otrava - Příběh lásky")
function shortNameIsNoise(fileName, shortName, fullName, allow) {
    const hit = afterName(fileName, shortName);
    if (!hit || hit.start > 1) return true;
    const full = new Set(nameTokens(fullName));
    if (hit.start === 1) {
        const prev = fileTokens(fileName).filter(t => !STOPWORDS.has(t))[0];
        if (!prevWordOk(prev, full, tokens(fullName || ''))) return true;
    }
    const hq = afterName(stopAtParen(fileName), shortName);
    if (hq && numberThenTitle(hq.rest, allow || full)) return true;
    // trojmístné číslo hned za názvem a hned za ním značka dílu = název jiného titulu ("Apocalypse 101 S01E02"
    // × Apokalypsa: Stalin); ne když je číslo v našich názvech ("Mob Psycho 100")
    if (hq && /^[1-9]\d{2}$/.test(hq.rest[0] || '') && !(allow || full).has(hq.rest[0])
        && /^(s\d{1,2}e\d{1,4}|\d{1,2}x\d{1,4})$/.test(hq.rest[1] || '')) return true;
    if (hq && numberTwoWords(stopAtParen(fileName), hq.rest, allow || full)) return true;
    if (initialsOther(hit.rest, shortName, fullName)) return true;
    const next = hit.rest.find(t => !(t.length < 2 && /^[a-z]$/.test(t)));
    if (!next) return false;
    if (!/^[a-z]+$/.test(next)) return false;          // číslo, S02E05, 1080p, 2nd …
    if (full.has(next) || TECH_WORDS.has(next) || ROMAN[next]) return false;
    return true;
}

// Otevírací závorka → značka 'qqstopqq' (konec názvu pro kontroly za názvem)
function stopAtParen(fileName) {
    return stripLeadingGroups(fileName).replace(/[([{]/g, ' qqstopqq ');
}

// Číslo (1–2 číslice) hned za názvem, za ním slovo a do 4 slov za číslem značka dílu = číslo patří k názvu
// jiného dílu série, ne číslo dílu ("Apokalypsa 2. světová válka S01E01" × Apokalypsa: Den D) – ne když je číslo
// v našich názvech (allow). Zůstává "Gantz - 09 - Kill It" (bez značky), "Simpsonovi 6 řada S06E07" (slovo řady),
// "… - 01 (S01E01)" (závorka). rest = tokeny za názvem (závorka = 'qqstopqq')
const SEASON_WORD = /^(seria|serii|sezony|serie|rady|dilu|dily|chapter|kapitola|vol|staffel|temporada|stagione|seizoen|saison|disk|disc|cd)$/;
function numberThenTitle(rest, allow) {
    const num = rest[0];
    if (!/^\d{1,2}$/.test(num || '') || (allow && (allow.has(num) || allow.has(String(+num))))) return false;
    const w = rest[1];
    if (!/^[a-z]{2,}$/.test(w || '') || w === 'qqstopqq' || TECH_WORDS.has(w) || DESC_WORDS.has(w) || SEASON_WORD.test(w) || ROMAN[w]) return false;
    for (let i = 2; i <= 4 && i < rest.length; i++) {
        if (rest[i] === 'qqstopqq') return false;
        if (/^(s\d{1,2}e\d{1,4}|\d{1,2}x\d{1,4})$/.test(rest[i])) return true;
    }
    return false;
}

// Číslo 1–99 bez úvodní nuly za zkráceným názvem a za ním bez pomlčky dvě cizí slova (3+ písmena, ne technická,
// řada, naše názvy) = podtitul jiného dílu série i bez značky dílu ("Apokalypsa - 2. světová válka (3-6) …",
// "Apokalypsa_2.svetova_valka_cz_6…" × Apokalypsa: Stalin); "Cena Říše 07 - Bod zvratu" zůstává.
// x = název souboru se značkou závorky (stopAtParen), rest = tokeny za názvem
function numberTwoWords(x, rest, allow) {
    const num = rest[0];
    if (!/^[1-9]\d?$/.test(num || '') || (allow && allow.has(num))) return false;
    const ws = rest.slice(1, 3);
    if (ws.length < 2 || !ws.every(w => /^[a-z]{3,}$/.test(w) && w !== 'qqstopqq' && !STOPWORDS.has(w) && !TECH_WORDS.has(w)
        && !DESC_WORDS.has(w) && !SEASON_WORD.test(w) && !ROMAN[w] && !(allow && allow.has(w)))) return false;
    const seps = tokenSeps(x), i = seps.length - rest.length;
    return [1, 2].every(k => !/[-–—]/.test(seps[i + k] || ''));
}

// 3 a víc jednopísmenných slov hned za zkráceným názvem = zkratka jiného podtitulu ("Apokalypsa- H.m.n.v S01E01"
// = Hitler míří na východ), pokud to nejsou počáteční písmena zbytku našeho plného názvu
function initialsOther(rest, shortName, fullName) {
    let k = 0;
    while (k < rest.length && /^[a-z]$/.test(rest[k])) k++;
    if (k < 3) return false;
    const fr = fullName ? afterName(fullName, shortName) : null;
    const ini = fr ? fr.rest.map(t => t[0]).join('') : '';
    return !ini.startsWith(rest.slice(0, k).join(''));
}

// Dlouhý název (6+ významných slov) na začátku souboru s právě jedním jiným slovem (4+ písmena, ne číslo, i v našem
// názvu) → náš název s tím slovem, jinak null ("Nejdůležitější události 2. světové války v barvě E01 …"
// × Nejdůležitější okamžiky 2. světové války v barvě)
function oneWordOff(fileName, name) {
    const nt = tokens(name).filter(t => !STOPWORDS.has(t));
    if (nt.length < 6) return null;
    const ft = fileTokens(fileName).filter(t => !STOPWORDS.has(t));
    if (ft.length < nt.length) return null;
    let diff = -1;
    for (let i = 0; i < nt.length; i++) {
        if (ft[i] === nt[i]) continue;
        if (diff !== -1 || !/^[a-z]{4,}$/.test(ft[i]) || !/^[a-z]{4,}$/.test(nt[i])) return null;
        diff = i;
    }
    if (diff === -1) return null;
    return tokens(name).map(t => (t === nt[diff] ? ft[diff] : t)).join(' ');
}

// Slovo před „of (the) <název>“ ("The Trial of the Incredible Hulk" → 'trial'); prochází všechny výskyty názvu
function wordBeforeOf(fileName, name) {
    const all = fileTokens(fileName), nAll = tokens(name);
    if (!nAll.length) return null;
    for (let i = 1; i + nAll.length <= all.length; i++) {
        if (!nAll.every((t, j) => all[i + j] === t)) continue;
        let k = i - 1;
        if (['the', 'a', 'an'].includes(all[k])) k--;
        if (k >= 1 && all[k] === 'of') return all[k - 1];
    }
    return null;
}

function prevWordOk(w, full, fullAll) {
    if (!w) return true;
    if (PREFIX_OK.test(w) || PREFIX_NOISE.has(w) || full.has(w) || ROMAN_ANY.test(w)) return true;
    if (TECH_WORDS.has(w) || DESC_WORDS.has(w) || /^\d{3,4}p$/.test(w)) return true;   // "1080p", "Krimi", "CZ"…
    // slepená slova plného názvu ("S.U.M.1" → "sum1")
    for (let i = 0; i < fullAll.length; i++) {
        let acc = '';
        for (let j = i; j < Math.min(fullAll.length, i + 6); j++) {
            acc += fullAll[j];
            if (j > i && acc === w) return true;
            if (acc.length >= w.length) break;
        }
    }
    return false;
}

// Soubory, které nejdou přehrát: archivy, titulky, obrázky, hudba, dokumenty…
// nedokončená stahování (.part, .crdownload, .partial) jsou useknutá – „Sousou no Frieren - 01 CZ(1).WYZ4XIML.mkv.part“
const NON_VIDEO = /\.(part|crdownload|partial|zip|rar|7z|tar|gz|tgz|bz2|xz|iso|img|r\d{2}|\d{3}|srt|ass|ssa|sub|idx|vtt|sup|smi|nfo|txt|doc|docx|pdf|jpg|jpeg|png|gif|webp|bmp|exe|apk|msi|torrent|mp3|flac|m4a|m4b|mka|aax|aac|ogg|opus|wav|wma)$/i;
function isNonVideo(fileName) {
    return NON_VIDEO.test(String(fileName || '').trim());
}

// Slova, kterými v názvu souboru začíná popis, ne název (žánry, poznámky uploaderů)
const DESC_WORDS = new Set(('akcni akcia akcny krimi drama thriller scifi sci fi fantasy horor horror komedie komedia ' +
    'rodinny animovany animak anim animace dobrodruzny valecny western dokument dokumentarni romanticky mysteriozni zivotopisny sportovni ' +
    'hudebni historicky psychologicky ' +
    // tvary přídavných jmen a zkratky žánrů ("válečné drama", "romant.komedie", "histor.drama", "animovaná pohádka")
    'valecne romanticke romanticka romant historicke historicka histor rodinne rodinna animovane animovana ' +
    'dobrodruzne psychologicke psychologicka kriminalni zivotopisne ' +
    'erotic novinky novinka novinkа kino kinorip kinoverze csfd imdb hodnoceni by from ' +
    'upload uploaded rip tvrip hdrip dvdscr screener dvbt dvb koukatelne verze verzia rezie usa uk cr sr').split(' '));

// Jiný podtitul za názvem = jiné dílo ("Batman se vrací", "Temný rytíř povstal", "House of the Dragon").
// Za názvem smí být jen: slova z našich názvů (allow), čísla, technické údaje, žánry/popisy, římská čísla.
// Otevírací závorka = konec názvu (dál bývají herci, žánry, rok: "(Christian Bale, …)", "-(akcni)-", "(S03E05)").
// Kontrola končí u roku, technického údaje, popisu nebo značky dílu (S01E01, E05, 1x05).
// mode 'series': číslo (díl) kontrolu ukončí a slova do 2 znaků se přeskakují ("House MD", "Gantz - 09 - Kill It")
function subtitleNoise(fileName, name, allow, mode) {
    const cleaned = stripLeadingGroups(fileName).replace(/[([{]/g, ' qqstopqq ');
    const hit = afterName(cleaned, name);
    if (!hit) return false;
    const series = mode === 'series';
    // "S01E02 Chainsaw Man - Arrival in Tokyo" / "1x01 Sousedské noční můry - Můj soused psychopat":
    // značka dílu před víceslovným názvem → zbytek je název dílu
    if (series && hit.start === 1 && nameTokens(name).length >= 2) {
        const first = fileTokens(cleaned).filter(t => !STOPWORDS.has(t))[0];
        if (/^(s\d{1,2}e\d{1,4}|\d{1,2}x\d{1,4})$/.test(first || '')) return false;
    }
    const rest6 = hit.rest.slice(0, 6);
    for (let i = 0; i < rest6.length; i++) {
        const t = rest6[i];
        if (t === 'qqstopqq' || /^(19|20)\d{2}$/.test(t)) return false;              // závorka / rok
        if (t === 'full' && /^(hd|fhd|uhd|bd|hdrip|\d{3,4}p)$/.test(rest6[i + 1] || '')) return false;   // "Full HD" (ne "Full Gate!")
        if (TECH_WORDS.has(t) || DESC_WORDS.has(t) || /^\d{3,4}[pi]$/.test(t) || /^[xh]26[45]$/.test(t)) return false;
        if (/^(cz|cze|sk|en|eng)+(dab|dabing|tit|titulky|sub|subs|audio)?$/.test(t)) return false;  // "CZdab", "CZEN", "CZSKEN"
        if (/^s\d{1,2}(e\d{1,4})?$/.test(t) || /^e\d{1,4}$/.test(t) || /^\d{1,2}x\d{1,4}$/.test(t) || /^ep\d*$/.test(t)) return false;
        // seriál: číslo = díl, kontrola končí – kromě čísla jiného dílu série ("Apokalypsa 2. světová válka S01E01")
        if (/^\d+$/.test(t)) { if (series) return numberThenTitle(hit.rest.slice(i), allow); continue; }   // film: "Pán prstenů 1 …"
        if (t === 'aka') continue;                                                     // "Crá AKA Boglands S02E01"
        // "Vykoupení z věznice Shawshank - The Shawshank Redemption více (1994)" – odkaz "více" ze stránky uploadera
        if (t === 'vice' && (rest6[i + 1] === 'qqstopqq' || /^(19|20)\d{2}$/.test(rest6[i + 1] || ''))) continue;
        if (t.length < 2 || (series && t.length <= 2)) continue;
        if (ROMAN[t] || (allow && allow.has(t))) continue;
        if (!/^[a-z]+$/.test(t)) return false;                                         // 1080p, 05v2 …
        return true;                                                                   // cizí slovo → jiné dílo
    }
    return false;
}

// Zkratka spin-offu hned za názvem = jiný titul ("NCIS LA", "CSI NY", "Law & Order SVU");
// jen známé zkratky – obecná pravidla by brala i "House MD" apod.
const SPINOFF_ABBR = new Set(['la', 'ny', 'nola', 'svu', 'ci', 'dc', 'miami', 'cyber', 'vegas']);
function spinoffAbbrev(fileName, name, allow) {
    const clean = stripLeadingGroups(fileName);
    const hit = afterName(clean, name);
    if (!hit) return false;
    const raw = rawTokens(clean);
    const t = raw[hit.endAll + 1];
    if (!t) return false;
    const l = t.toLowerCase();
    if (!SPINOFF_ABBR.has(l) || (allow && allow.has(l))) return false;
    // dvoupísmenné jen velkými písmeny ("NCIS LA", ne "la" jako člen)
    return l.length > 2 ? true : /^[A-Z]+$/.test(t);
}

// Číslo dílu filmové série hned u názvu: "Rambo 2", "RAMBO-3", "Rambo III", "Rambo IV", "4.Rambo.Do.pekla" → číslo;
// "Rambo 5.1 CZ" (zvuk), rok, rozlišení se neberou
const PART_ROMAN = { iv: 4, vi: 6, vii: 7, viii: 8, ix: 9 };
const PART_WORDS = new Set(['part', 'cast', 'dil', 'chapter', 'kapitola']);
const PART_WORD_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };   // ii/iii převádí tokens() na 2/3; samotné v/x ne (předložka, „Malcolm X“)
function partNumber(fileName, name) {
    const r = partNumberInfo(fileName, name);
    return r ? r.n : null;
}
// totéž + kde číslo stojí: { n, before } (before = číslo před názvem, "4.Rambo…")
function partNumberInfo(fileName, name) {
    const hit = afterName(fileName, name);
    if (!hit) return null;
    const raw = stripLeadingGroups(fileName);
    const num = (t, nxt) => {
        if (!t) return null;
        if (/^\d{1,2}$/.test(t) && +t >= 1 && +t <= 20) {
            if (nxt && /^\d$/.test(nxt) && new RegExp(`(?:^|[^0-9])${t}[.,]${nxt}(?![0-9])`).test(raw)) return null;   // 5.1
            return +t;
        }
        return PART_ROMAN[t] || null;
    };
    let after = num(hit.rest[0], hit.rest[1]);
    // "Fear Street Part 2 1978", "Ulice strachu část 3", "Part Three" – číslo až za slovem part / část / díl / chapter
    if (after === null && PART_WORDS.has(hit.rest[0])) after = num(hit.rest[1], hit.rest[2]) || PART_WORD_NUM[hit.rest[1]] || null;
    if (after !== null) return { n: after, before: false };
    if (hit.start > 0) {
        const all = fileTokens(fileName).filter(t => !STOPWORDS.has(t));
        const before = all[hit.start - 1];
        if (hit.start === 1 && /^\d{1,2}$/.test(before) && +before >= 1 && +before <= 20) return { n: +before, before: true };   // "4.Rambo…"
    }
    return null;
}
// Čísla dílu v našem názvu ("Police Academy 1: What an Institution" → [1], "Star Wars: Epizoda IV" → [4])
function nameNumbers(name) {
    return tokens(name).map(t => (/^\d{1,2}$/.test(t) && +t >= 1 && +t <= 20) ? +t : (PART_ROMAN[t] || null)).filter(x => x !== null);
}
// Obsahuje náš název číslo / římskou číslici (pak se pořadí v sérii nekontroluje – "Star Wars: Epizoda IV")
function hasPartNumber(name) {
    return tokens(name).some(t => (/^\d{1,2}$/.test(t)) || PART_ROMAN[t]);
}

// Roky v názvu dílu: za značkou dílu (S10E1 / 10x01) a hned za slovem z našeho názvu
// ("Archer - S10E1 Archer 1999: Bort the Garj" → 1999); "Most S01E02 HD 2011" se nepočítá (před rokem "hd")
function episodeTitleYears(fileName, nameWords) {
    const ft = normalize(stripLeadingGroups(fileName)).split(' ').filter(Boolean);
    const mk = ft.findIndex(t => /^s\d{1,2}e\d{1,4}$/.test(t) || /^\d{1,2}x\d{1,4}$/.test(t));
    if (mk < 0) return [];
    const out = [];
    for (let i = mk + 2; i < ft.length; i++) {
        if (/^(19|20)\d{2}$/.test(ft[i]) && nameWords.has(ft[i - 1])) out.push(+ft[i]);
    }
    return out;
}

// Zkomolený název proti mazání ("The Simps.ons S35E03", "Simpsnovi S35E03", "M.o.b.land S01E02",
// "1Země gangů_S01E01"): u seriálu se přesnou značkou hledaného dílu porovná text před značkou
// bez mezer/teček s názvem. Shoda = rozdělené slovo; u názvů od 9 znaků i jedno písmeno navíc/chybí/jiné
// (stejné začátek a číslice). Vrací { name, text } – opravený název souboru pro běžné posouzení – nebo null.
function levOne(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
// slova spojená bez mezer, samostatné "wo" jako "o" (japonská částice を v přepisu)
const woJoin = ts => ts.map(t => (t === 'wo' ? 'o' : t)).join('');

function repairName(fileName, names, season, episode, { anime = false, alEpisode = null } = {}) {
    const raw = stripLeadingGroups(fileName);
    const ft = normalize(raw).split(' ').filter(Boolean);
    let mk = -1, mkLen = 1;
    for (let i = 0; i < ft.length && mk < 0; i++) {
        let m = ft[i].match(/^s(\d{1,2})e(\d{1,3})$/) || ft[i].match(/^(\d{1,2})x(\d{1,3})$/);
        let len = 1;
        if (!m && /^s\d{1,2}$/.test(ft[i]) && /^e\d{1,3}$/.test(ft[i + 1] || '')) {
            m = [null, ft[i].slice(1), ft[i + 1].slice(1)]; len = 2;
        }
        if (m && +m[1] === season && +m[2] === episode) { mk = i; mkLen = len; }
    }
    if (mk < 0 && anime) return repairAbsolute(raw, names, [episode, alEpisode]);
    // anime mívají dlouhé názvy ("Mikata ga Yowasugite Hojo Maho ni Tesshite ita Kyutei Mahoshi 2025 S01E01")
    if (mk < 1 || mk > (anime ? 14 : 8)) return null;
    const head = ft.slice(0, mk);
    const years = [];
    while (head.length > 1 && /^(19|20)\d{2}$/.test(head[head.length - 1])) years.unshift(head.pop());
    // číslo dílu přilepené před názvem ("1Země gangů")
    const g = head[0].match(/^0*(\d{1,3})([a-z].*)$/);
    if (g && +g[1] === episode) head[0] = g[2];
    const compact = head.join('');
    const digits = s => s.replace(/[^0-9]/g, '');
    for (const name of names) {
        // tokeny názvu stejně jako u souboru (normalize) – tokens() by "Ii" převedl na "2" a shoda by nenastala
        const nt = normalize(name).split(' ').filter(Boolean);
        const nc = nt.join('');
        if (nc.length < 4) continue;
        const same = compact === nc;
        // jednoslovný název: jiné poslední písmeno není překlep, ale jiný tvar slova nebo přilepené písmeno
        // ("Nezvěstná" × Nezvestní, "Oddělení Q" × Oddelenie, "Dinosauři" × Dinosaurs); záměna i↔y ano
        // ("Nezvestný S01E01" = Nezvestní) – report 2026-12-30
        const lastOnly = nt.length === 1 && compact.length === nc.length && compact.slice(0, -1) === nc.slice(0, -1) &&
            !/^[iy]{2}$/.test(compact.slice(-1) + nc.slice(-1));
        const near = !same && !lastOnly && nc.length >= 9 && compact.slice(0, 3) === nc.slice(0, 3) &&
            digits(compact) === digits(nc) && levOne(compact, nc);
        // jediná záměna c↔k nebo w↔v i u kratších názvů ("Cobra 11" = "Kobra 11")
        const ck = t => t.replace(/c/g, 'k').replace(/w/g, 'v');
        const swap = !same && !near && nc.length >= 5 && compact.length === nc.length &&
            compact !== nc && ck(compact) === ck(nc) && levOne(compact, nc);
        // anime: jiný přepis japonštiny bez dlouhých samohlásek ("Kyutei Mahoshi" = "Kyuutei Mahoushi")
        // nebo částice "wo" jako "o" ("Koi o Suru" = "Koi wo Suru"), dlouhé názvy
        const lv = t => t.replace(/ou/g, 'o').replace(/uu/g, 'u').replace(/oo/g, 'o');
        const romaji = !same && !near && !swap && anime && nc.length >= 15 &&
            (lv(compact) === lv(nc) || lv(woJoin(head)) === lv(woJoin(nt)));
        if (!same && !near && !swap && !romaji) continue;
        const text = [name, ...years, ...ft.slice(mk)].join(' ');
        return { name, text, how: same ? 'spojený' : romaji ? 'přepis' : 'překlep' };
    }
    return null;
}

// Anime s absolutním číslem ("[YE] … Uchuusen-mochi datta node, Ikkodate … - 02 (BS11 …)"): text před " - 02"
// bez mezer/pomlček musí přesně odpovídat některému názvu (aspoň 15 písmen); zkrácené názvy neprojdou
function repairAbsolute(raw, names, eps) {
    const re = /\s[-–]\s*0*(\d{1,4})(?:v\d)?(?=[\s\[\(._]|$)/g;
    let m;
    while ((m = re.exec(raw))) {
        const ep = +m[1];
        if (!eps.includes(ep)) continue;
        const pt = tokens(raw.slice(0, m.index));
        const compact = pt.join('');
        for (const name of names) {
            const nt = tokens(name);
            const nc = nt.join('');
            if (nc.length < 15) continue;
            const same = compact === nc;
            // částice "wo" jako "o" ("Maou no Ore ga Dorei Elf o Yome ni …" = "… Elf wo Yome ni …")
            if (!same && woJoin(pt) !== woJoin(nt)) continue;
            return { name, text: `${name} - ${m[1]}${raw.slice(m.index + m[0].length)}`, how: same ? 'spojený' : 'přepis' };
        }
    }
    return null;
}

module.exports = {
    repairName, episodeTitleYears, partNumber, partNumberInfo, nameNumbers, hasPartNumber,
    spinoffAbbrev, rawTokens, wordBeforeOf, tokenSeps, unescapePct, oneWordOff, dashSeason,
    stripLeadingGroups, subtitleNoise,
    isNonVideo, afterName, sequelSeason, shortNameIsNoise, subTitle,
    normalize, tokens, nameTokens, queryText, isLatin, shortTitle,
    titleMatches, fileYears, parseEpisode, episodeRange, looksLikeEpisode,
    detectLang, langScore, detectQuality
};
