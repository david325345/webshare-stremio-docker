// Přidá/obnoví tituly v test/cases.json ze záznamů archivu:
//   node tools/addcases.js <adresář addonu> tt123:1:2,tt456 archiv.jsonl[.gz] …   (pak: node test/regrese.js --update)
const fs=require('fs'),path=require('path'),zlib=require('zlib');const M=require(path.resolve(process.argv[2],'matcher.js'));
const E=(()=>{try{process.env.ARCHIVE='0';require(path.resolve(process.argv[2],'test/stub-deps'));return require(path.resolve(process.argv[2],'lib/engine.js'));}catch(e){return null;}})();
const cf=path.resolve(process.argv[2],'test/cases.json');const cases=JSON.parse(fs.readFileSync(cf,'utf8'));
const recs=process.argv.slice(4).flatMap(f=>(f.endsWith('.gz')?zlib.gunzipSync(fs.readFileSync(f)):fs.readFileSync(f)).toString('utf8').trim().split('\n').filter(Boolean).map(JSON.parse)).filter(r=>r.kind==='stream'&&r.files&&r.names);
for(const id of process.argv[3].split(',')){
  const r=recs.filter(x=>x.id===id).pop(); if(!r){console.log('chybí',id);continue;}
  const names=r.names.map(n=>({...n}));
  for(const n of names) if(n.short){const nt=M.nameTokens(n.text);const full=names.find(x=>!x.short&&x.kind===n.kind&&nt.every(t=>M.nameTokens(x.text).includes(t)));n.full=full?full.text:n.text;}
  // základní anime názvy bez značky sezóny jako v buildPlan (starší záznamy je nemají celé)
  if(r.anime&&r.type==='series'&&E&&E.seasonBaseNames) names.push(...E.seasonBaseNames(names.filter(n=>!n.seasonOnly)).filter(b=>!names.some(n=>M.nameTokens(n.text).join(' ')===M.nameTokens(b.text).join(' '))));
  const allow=[...new Set(names.flatMap(n=>M.nameTokens(n.full||n.text)))];
  // SH='naruto,pokemon' – zkrácené názvy, kterými se jmenuje jiný seriál (pro záznamy bez pole shadowed)
  const SH=new Set((process.env.SH||'').split(',').map(t=>M.nameTokens(t).join(' ')).filter(Boolean));
  const shadowed=r.shadowed||(r.type==='series'?names.filter(n=>n.short).map(n=>M.nameTokens(n.text).join(' ')).filter(k=>SH.has(k)):[]);
  const plan={sameName:r.sameName||null,coll:r.coll||null,...(r.alW?{alW:r.alW}:{}),...(shadowed.length?{shadowed}:{}),type:r.type,id:r.id,isAnime:!!r.anime,names,allow,year:r.year,season:r.season,episode:r.episode,alEpisode:r.alEpisode,alSeason:r.alSeason,runtime:r.runtime||null,epRuntime:r.epRuntime||null};
  const seen=new Set();const key=f=>f.n+'|'+(f.src||'');const files=r.files.filter(f=>!seen.has(key(f))&&seen.add(key(f))).map(f=>({n:f.n,...(f.src&&f.src!=='ws'?{src:f.src}:{}),...(f.len?{len:f.len}:{}),ok:false}));
  const c={plan,files,...(r.t?{at:r.t}:{})};   // at = datum hledání (pravidlo „nový film“ závisí na roce)
  const i=cases.findIndex(c=>c.plan.id===id); if(i>=0) cases[i]=c; else cases.push(c);
  console.log('přidáno',id,files.length);
}
fs.writeFileSync(cf,JSON.stringify(cases,null,1));
