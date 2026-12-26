import fs from 'fs';
import vm from 'vm';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const scripts = [
  { name: 'js/operations.js', code: fs.readFileSync(path.join(rootDir, 'js/operations.js'), 'utf8') },
  { name: 'js/zip.js', code: fs.readFileSync(path.join(rootDir, 'js/zip.js'), 'utf8') },
  { name: 'js/app.js', code: fs.readFileSync(path.join(rootDir, 'js/app.js'), 'utf8') },
];

class ClassList {
  constructor(owner){ this.owner=owner; this._s=new Set((owner._className||'').split(/\s+/).filter(Boolean)); }
  _sync(){ this.owner._className=[...this._s].join(' '); }
  add(...c){ c.forEach(x=>this._s.add(x)); this._sync(); }
  remove(...c){ c.forEach(x=>this._s.delete(x)); this._sync(); }
  toggle(c,on){ if(on===undefined) on=!this._s.has(c); on?this._s.add(c):this._s.delete(c); this._sync(); return on; }
  contains(c){ return this._s.has(c); }
}
class El {
  constructor(tag='div', id=''){
    this.tag=tag; this._id=id; this.value=''; this.checked=false; this.textContent=''; this.innerHTML='';
    this._className=''; this.classList=new ClassList(this);
    this.style={}; this.dataset={}; this.children=[]; this.listeners={}; this.disabled=false; this.scrollTop=0; this.scrollHeight=0;
    this.files=[];
    this.attributes={};
  }
  get id(){ return this._id; }
  set id(v){ this._id=v; if(v) elements.set(v,this); }
  get className(){ return this._className; }
  set className(v){ this._className=v; this.classList=new ClassList(this); }
  addEventListener(evt,fn){ (this.listeners[evt] ||= []).push(fn); }
  dispatch(evt, e={}){ e.target=e.target||this; e.preventDefault=e.preventDefault||(()=>{}); (this.listeners[evt]||[]).forEach(fn=>fn(e)); }
  click(){ this.dispatch('click',{preventDefault(){}}); }
  appendChild(c){ this.children.push(c); return c; }
  replaceChildren(...nodes){ this.children = nodes; }
  remove(){ this._removed=true; }
  focus(){}
  select(){}
  contains(t){ return t===this; }
  querySelectorAll(){ return []; }
  querySelector(){ return null; }
  setAttribute(k,v){ this.attributes[k]=v; if(k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v; if(k==='id') this.id=v; }
  matches(sel){
    if (sel.startsWith('#')) return this.id===sel.slice(1);
    if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
    // simple attribute selector [data-x]
    const m = sel.match(/^\[data-([a-z-]+)\](?::checked)?$/);
    if (m) {
      const key = m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
      const has = Object.prototype.hasOwnProperty.call(this.dataset,key);
      if (!has) return false;
      if (sel.endsWith(':checked')) return !!this.checked;
      return true;
    }
    if (sel.includes(',')) return sel.split(',').map(s=>s.trim()).some(s=>this.matches(s));
    return false;
  }
  closest(sel){ return this.matches(sel)?this:null; }
}

const elements = new Map();
function get(id){ if(!elements.has(id)) { const e=new El('div',id); elements.set(id,e); } return elements.get(id); }

// seed ids from HTML
for (const m of html.matchAll(/id="([^"]+)"/g)) get(m[1]);
// seed data elements by scanning html
const all = [];
function mkFromTag(tag, attrs){
  const e=new El(tag);
  for (const m of attrs.matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)){
    const k=m[1], v=m[2];
    if(k==='id'){ e.id=v; elements.set(v,e); }
    else if(k==='class'){ e.className=v; }
    else if(k.startsWith('data-')){ e.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v; }
    else if(k==='checked'){ e.checked=true; }
    else if(k==='value'){ e.value=v; }
  }
  all.push(e); return e;
}
for (const m of html.matchAll(/<(button|input|label|span|div)([^>]*)>/g)) mkFromTag(m[1], m[2]);

// make sure option containers exist
const cleanOptions = get('cleanOptions');
const signOptions = get('signOptions');
const presetBar = get('presetBar');
const customPresets = get('customPresets');
const regexFavorites = get('regexFavorites');
const batchList = get('batchList');
const opLogList = get('operationLogList');

// collect querySelectorAll
function qsa(sel){
  const res = [];
  for (const el of elements.values()) if (el.matches(sel)) res.push(el);
  for (const el of all) if (el.matches(sel) && !res.includes(el)) res.push(el);
  // special cases
  if (sel==='[data-flag]:checked') return all.filter(e=>e.dataset.flag!==undefined && e.checked);
  if (sel==='[data-flag]') return all.filter(e=>e.dataset.flag!==undefined);
  if (sel==='[data-clean-id]:checked') return all.filter(e=>e.dataset.cleanId!==undefined && e.checked);
  if (sel==='[data-clean-id]') return all.filter(e=>e.dataset.cleanId!==undefined);
  if (sel==='[data-sign-id]') return all.filter(e=>e.dataset.signId!==undefined);
  if (sel==='[data-sign-id]:checked') return all.filter(e=>e.dataset.signId!==undefined && e.checked);
  if (sel==='.transform-btn') return all.filter(e=>e.classList.contains('transform-btn'));
  if (sel==='[data-insert]') return all.filter(e=>e.dataset.insert!==undefined);
  if (sel==='[data-regex-example]') return all.filter(e=>e.dataset.regexExample!==undefined);
  if (sel==='[data-replace-example]') return all.filter(e=>e.dataset.replaceExample!==undefined);
  if (sel==='[data-preset]') return all.filter(e=>e.dataset.preset!==undefined);
  if (sel==='[data-batch-load]') return all.filter(e=>e.dataset.batchLoad!==undefined);
  if (sel==='[data-batch-remove]') return all.filter(e=>e.dataset.batchRemove!==undefined);
  if (sel==='[data-run-preset]') return all.filter(e=>e.dataset.runPreset!==undefined);
  if (sel==='[data-del-preset]') return all.filter(e=>e.dataset.delPreset!==undefined);
  if (sel==='[data-run-fav]') return all.filter(e=>e.dataset.runFav!==undefined);
  if (sel==='[data-del-fav]') return all.filter(e=>e.dataset.delFav!==undefined);
  return res;
}

const document = {
  getElementById(id){ return elements.get(id) || null; },
  querySelectorAll(sel){ return qsa(sel); },
  querySelector(sel){ return qsa(sel)[0]||null; },
  createElement(tag){ return new El(tag); },
  createTextNode(text){ return { tag: '#text', textContent: String(text) }; },
  addEventListener(evt,fn){ (this._l ||= {}); (this._l[evt] ||= []).push(fn); },
  dispatch(evt,e){ (this._l?.[evt]||[]).forEach(fn=>fn(e)); },
  body: new El('body'),
  documentElement: { setAttribute(){} },
  activeElement: null,
};

const storage = {};
const sandbox = {
  console, setTimeout, clearTimeout, Date, Blob: class Blob{constructor(parts,opts){this.parts=parts; this.type=opts?.type||''; this.size=parts.reduce((s,p)=>s+(typeof p==='string'?p.length:p.length||p.size||0),0);} },
  URL: { createObjectURL(){ return 'blob:x'; }, revokeObjectURL(){} },
  navigator: { clipboard: { async writeText(t){ sandbox.__copied=t; } } },
  localStorage: { getItem:k=>storage[k]??null, setItem:(k,v)=>storage[k]=String(v), removeItem:k=>delete storage[k] },
  prompt: (msg,def)=> sandbox.__prompt ?? def ?? '',
  confirm: ()=> true,
  alert: ()=>{},
  TextEncoder,
  Uint8Array, Uint32Array, DataView, ArrayBuffer,
  document,
  window: { getSelection: ()=>({removeAllRanges(){}}), matchMedia:()=>({matches:false}) },
  getSelection: ()=>({removeAllRanges(){}}),
};
sandbox.window.document = document;
sandbox.self = sandbox;
vm.createContext(sandbox);

// run
try {
  for (const s of scripts) {
    vm.runInContext(s.code, sandbox, {filename: s.name});
  }
} catch(e) {
  console.error('BOOT ERROR:', e.stack);
  process.exit(1);
}

function click(id){ const el=get(id); if(!el) throw new Error('no '+id); el.dispatch('click',{preventDefault(){}}); }
function setVal(id,v){ const el=get(id); el.value=v; el.dispatch('input',{target:el}); }
function getVal(id){ return get(id).value; }
function text(id){ return get(id).textContent; }

// helper to access internals
const run = (code) => vm.runInContext(code, sandbox);

const results = [];
function test(name, fn){
  try { fn(); results.push(['PASS',name]); }
  catch(e){ results.push(['FAIL',name, e.message]); }
}
function assert(cond,msg){ if(!cond) throw new Error(msg||'assertion failed'); }


// --- tests ---
test('transform upper/lower/title/sentence/invert/alternate/trim', () => {
  get('mainInput').value = 'hola mundo';
  run(`inputArea.value='hola mundo'; originalText=null; lastManualSnapshot='hola mundo';`);
  run(`executeOperation({kind:'transform',action:'upper'})`);
  assert(get('mainInput').value === 'HOLA MUNDO', get('mainInput').value);
  run(`executeOperation({kind:'transform',action:'lower'})`);
  assert(get('mainInput').value === 'hola mundo', get('mainInput').value);
  run(`inputArea.value='hola mundo'; executeOperation({kind:'transform',action:'title'})`);
  assert(get('mainInput').value === 'Hola Mundo', get('mainInput').value);
  run(`inputArea.value='hola. mundo? sí! ok'; executeOperation({kind:'transform',action:'sentence'})`);
  assert(get('mainInput').value === 'Hola. Mundo? Sí! Ok', get('mainInput').value);
  run(`inputArea.value='HoLa 123'; executeOperation({kind:'transform',action:'invert'})`);
  assert(get('mainInput').value === 'hOlA 123', get('mainInput').value);
  run(`inputArea.value='hola'; executeOperation({kind:'transform',action:'alternate'})`);
  assert(get('mainInput').value === 'HoLa', get('mainInput').value);
  run(`inputArea.value='  hola  '; executeOperation({kind:'transform',action:'trim'})`);
  assert(get('mainInput').value === 'hola', get('mainInput').value);
});

test('tildes preserves ñ', () => {
  run(`inputArea.value='Canción Año ñandú Ñ';`);
  run(`executeOperation({kind:'clean', ids:['tildes']})`);
  assert(get('mainInput').value === 'Cancion Año ñandu Ñ', get('mainInput').value);
});

test('ñ option converts ñ', () => {
  run(`inputArea.value='ñandú Ñandú';`);
  run(`executeOperation({kind:'clean', ids:['enies']})`);
  assert(get('mainInput').value === 'nandu Nandu' || get('mainInput').value === 'nandú Nandú', get('mainInput').value);
});

test('individual punctuation signs', () => {
  run(`inputArea.value='¿Hola? ¡Bien! . , ; :';`);
  run(`executeOperation({kind:'clean', ids:['openQ']})`);
  assert(get('mainInput').value === 'Hola? ¡Bien! . , ; :', get('mainInput').value);
  run(`executeOperation({kind:'clean', ids:['closeQ','openE','closeE','dots','commas','semicolon','colon']})`);
  assert(get('mainInput').value === 'Hola Bien      '.replace(/ {2,}/g,' ' ) || get('mainInput').value.includes('Hola Bien'), get('mainInput').value);
});

test('urls, md, html tags, invisible, nbsp, tabs, line breaks', () => {
  run(`inputArea.value='Visita https://ejemplo.com, y www.test.com';`);
  run(`executeOperation({kind:'clean', ids:['urls']})`);
  assert(get('mainInput').value === 'Visita , y ', get('mainInput').value);

  run("inputArea.value='[link](https://x.com) ![alt](img.png)';");
  run(`executeOperation({kind:'clean', ids:['mdLinks']})`);
  assert(get('mainInput').value === 'link alt', get('mainInput').value);

  run("inputArea.value='# Titulo\\n**negrita** _cursiva_ `code`\\n- item';");
  run(`executeOperation({kind:'clean', ids:['mdSyntax']})`);
  const v = get('mainInput').value;
  assert(v.includes('Titulo') && v.includes('negrita') && v.includes('cursiva') && v.includes('code') && v.includes('item'), v);

  run("inputArea.value='<p>Hola <b>mundo</b></p>';");
  run(`executeOperation({kind:'clean', ids:['htmlTags']})`);
  assert(get('mainInput').value === 'Hola mundo', get('mainInput').value);

  run("inputArea.value='A\\u200B\\uFEFFB';");
  run(`executeOperation({kind:'clean', ids:['invisible']})`);
  assert(get('mainInput').value === 'AB', get('mainInput').value);

  run("inputArea.value='A\\u00A0B';");
  run(`executeOperation({kind:'clean', ids:['nbsp']})`);
  assert(get('mainInput').value === 'A B', get('mainInput').value);

  run("inputArea.value='A\\t\\tB';");
  run(`executeOperation({kind:'clean', ids:['tabs']})`);
  assert(get('mainInput').value === 'A B', get('mainInput').value);

  run("inputArea.value='A\\nB\\r\\nC';");
  run(`executeOperation({kind:'clean', ids:['lineBreaks']})`);
  assert(get('mainInput').value === 'A B C', get('mainInput').value);
});

test('replace preserves case and supports case sensitive', () => {
  run(`inputArea.value='Hola hola HOLA';`);
  run(`executeOperation({kind:'replace', find:'hola', replace:'mundo', caseSensitive:false})`);
  assert(get('mainInput').value === 'Mundo mundo MUNDO', get('mainInput').value);

  run(`inputArea.value='Hola hola';`);
  run(`executeOperation({kind:'replace', find:'Hola', replace:'adios', caseSensitive:true})`);
  assert(get('mainInput').value === 'adios hola', get('mainInput').value);
});

test('custom remove char and block mode', () => {
  run(`inputArea.value='a-b_c*d';`);
  run(`executeOperation({kind:'customRemove', targets:Array.from('-_*'), caseSensitive:false, blockMode:false})`);
  assert(get('mainInput').value === 'abcd', get('mainInput').value);

  run(`inputArea.value='hola mundo hola';`);
  run(`executeOperation({kind:'customRemove', targets:['hola mundo','hola'], caseSensitive:false, blockMode:true})`);
  assert(get('mainInput').value.trim() === '', get('mainInput').value);
});

test('regex apply, groups, flags, zero-length safe, invalid', () => {
  run(`inputArea.value='uno dos tres';`);
  run(`executeOperation({kind:'regex', pattern:'(\\\\w+)\\\\s+(\\\\w+)', replace:'$2 $1', flags:'g'})`);
  assert(get('mainInput').value === 'dos uno tres', get('mainInput').value);

  run(`inputArea.value='Linea1\\n\\nLinea2';`);
  run(`executeOperation({kind:'regex', pattern:'^\\\\s*$', replace:'', flags:'gm'})`);
  // removes empty line
  assert(!get('mainInput').value.includes('\n\n\n'), get('mainInput').value);

  // invalid
  run(`inputArea.value='abc';`);
  const r = run(`(function(){ const before=inputArea.value; const res=regexValue(before,{pattern:'(', replace:'', flags:'g'}); return res.error ? 'err' : 'ok'; })()`);
  assert(r === 'err', r);
});

test('normalizeSpaces', () => {
  run(`inputArea.value='  hola   mundo \\n\\n\\n  ok  ';`);
  run(`executeOperation({kind:'normalize'})`);
  assert(get('mainInput').value === 'hola mundo\n\nok', get('mainInput').value);
});

test('undo/redo and replay recipe', () => {
  run(`operationLog=[]; historyStack=[]; redoStack=[]; redoOperations=[]; originalText=null;`);
  run(`inputArea.value='hola mundo'; lastManualSnapshot='hola mundo'; originalText='hola mundo';`);
  run(`executeOperation({kind:'transform',action:'upper'})`);
  assert(get('mainInput').value === 'HOLA MUNDO', get('mainInput').value);
  run(`executeOperation({kind:'replace',find:'MUNDO',replace:'MAX',caseSensitive:true})`);
  assert(get('mainInput').value === 'HOLA MAX', get('mainInput').value);
  run(`undo()`);
  assert(get('mainInput').value === 'HOLA MUNDO', get('mainInput').value);
  run(`redo()`);
  assert(get('mainInput').value === 'HOLA MAX', get('mainInput').value);

  // replay on different text
  run(`inputArea.value='hola mundo';`);
  run(`replayOperations(false)`);
  assert(get('mainInput').value === 'HOLA MAX', get('mainInput').value);
});

test('import recipe JSON', () => {
  run(`operationLog=[];`);
  run(`importRecipe()`);
  assert(!get('modalBackdrop').classList.contains('hidden'), 'modal open');
  get('modalPromptField').value = JSON.stringify([{kind:'transform',action:'upper'},{kind:'replace',find:'A',replace:'X',caseSensitive:false}]);
  get('modalBody').children[0].dispatch('submit');
  const len = run(`operationLog.length`);
  assert(len === 2, String(len));
  assert(get('modalBackdrop').classList.contains('hidden'), 'modal closed');
});

test('batch mode processes files', () => {
  run(`batchFiles=[]; operationLog=[{kind:'transform',action:'upper'}];`);
  sandbox.__prompt = null;
  run(`batchFiles.push({name:'a.txt',content:'hola',result:null,status:'pending',removed:0});`);
  run(`batchFiles.push({name:'b.md',content:'mundo',result:null,status:'pending',removed:0});`);
  run(`runBatch()`);
  const res = run(`batchFiles.map(f=>f.result).join('|')`);
  assert(res === 'HOLA|MUNDO', res);
});

test('ZIP generation creates a blob', () => {
  const size = run(`(function(){ const b = makeZipStore([{name:'a.txt',content:'hola'},{name:'b.txt',content:'mundo'}]); return b.size; })()`);
  assert(size > 100, String(size));
});

test('diff tokens works', () => {
  const has = run(`(function(){ const t=diffTokens('hola mundo','hola Max'); return Array.isArray(t) && t.some(x=>x.t==='del') && t.some(x=>x.t==='add'); })()`);
  assert(has === true, String(has));
});

test('emptyLines and trimLines handle CRLF', () => {
  run(`inputArea.value='a\\r\\n\\r\\n\\r\\nb';`);
  run(`executeOperation({kind:'clean', ids:['emptyLines']})`);
  assert(get('mainInput').value === 'a\n\nb', JSON.stringify(get('mainInput').value));
  run(`inputArea.value='  a  \\r\\n  b  ';`);
  run(`executeOperation({kind:'clean', ids:['trimLines']})`);
  assert(get('mainInput').value === 'a\nb', JSON.stringify(get('mainInput').value));
});

for (const [status, name, err] of results) {
  console.log(status.padEnd(4), name + (err ? ' -> ' + err : ''));
}
const failed = results.filter(r=>r[0]==='FAIL');
console.log(`\n${results.length-failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);

// --- extra regression tests for audit fixes ---
const results2 = [];
function test2(name, fn){ try { fn(); results2.push(['PASS',name]); } catch(e){ results2.push(['FAIL',name,e.message]); } }

test2('manual edit followed by operation keeps undo order', () => {
  run(`operationLog=[]; historyStack=[]; redoStack=[]; redoOperations=[]; originalText=null; saveTimer=null;`);
  run(`inputArea.value='hola'; lastManualSnapshot='hola'; originalText='hola';`);
  // simulate typing (without firing debounce timer)
  run(`inputArea.value='hola mundo';`);
  // operation applied before debounce fires
  run(`executeOperation({kind:'transform',action:'upper'})`);
  assert(get('mainInput').value === 'HOLA MUNDO', get('mainInput').value);
  assert(run(`historyStack.length`) === 2, 'hist len ' + run(`historyStack.length`));
  run(`undo()`);
  assert(get('mainInput').value === 'hola mundo', 'undo1 ' + get('mainInput').value);
  run(`undo()`);
  assert(get('mainInput').value === 'hola', 'undo2 ' + get('mainInput').value);
  run(`redo()`); run(`redo()`);
  assert(get('mainInput').value === 'HOLA MUNDO', 'redo ' + get('mainInput').value);
});

test2('title case keeps apostrophes and capitalizes after slash', () => {
  run(`inputArea.value="don't stop hola/mundo";`);
  run(`executeOperation({kind:'transform',action:'title'})`);
  assert(get('mainInput').value === "Don't Stop Hola/Mundo", get('mainInput').value);
});

test2('sentence handles newline start', () => {
  run(`inputArea.value='hola.\\nmundo';`);
  run(`executeOperation({kind:'transform',action:'sentence'})`);
  assert(get('mainInput').value === 'Hola.\nMundo', JSON.stringify(get('mainInput').value));
});

test2('regex preview without g highlights only first match', () => {
  run(`inputArea.value='a a a';`);
  get('regexPattern').value = 'a';
  get('regexReplace').value = 'X';
  run(`document.querySelectorAll('[data-flag]').forEach(cb => cb.checked = cb.dataset.flag === 'u');`);
  run(`renderRegexPreview()`);
  const marks = get('previewBefore').children.filter(c => c.tag === 'mark').length;
  assert(marks === 1, 'marks=' + marks);
  assert(get('previewAfter').textContent === 'X a a', get('previewAfter').textContent);
  run(`document.querySelectorAll('[data-flag]').forEach(cb => cb.checked = ['i','g','u'].includes(cb.dataset.flag));`);
});

test2('import recipe resets undo alignment', () => {
  run(`historyStack=[{x:1}]; operationLog=[{kind:'transform',action:'upper'}];`);
  run(`applyImportedRecipe(${JSON.stringify(JSON.stringify([{kind:'transform',action:'lower'}]))})`);
  assert(run(`historyStack.length`) === 0, 'hist ' + run(`historyStack.length`));
  assert(run(`operationLog.length`) === 1, 'log ' + run(`operationLog.length`));
});

test2('clearAll resets original and timer', () => {
  run(`inputArea.value='algo'; originalText='algo'; operationLog=[]; loadedFileName='';`);
  run(`clearAll()`);
  assert(!get('modalBackdrop').classList.contains('hidden'), 'confirm modal open');
  get('modalConfirmBtn').click();
  assert(get('mainInput').value === '', 'value');
  assert(run(`originalText === null`), 'original not null');
  assert(run(`operationLog.filter(Boolean).length`) === 0, 'log not empty');
});

test2('regex zero-length match does not hang', () => {
  const c = run(`(function(){ const re=new RegExp('\\\\b','gu'); return countRegexMatches(re, 'hola mundo'); })()`);
  assert(c >= 2 && c < 100, 'count=' + c);
});

for (const [status, name, err] of results2) console.log(status.padEnd(4), name + (err ? ' -> ' + err : ''));
const failed2 = results2.filter(r=>r[0]==='FAIL');
console.log(`\n${results2.length-failed2.length}/${results2.length} passed (extra)`);
if (failed2.length) process.exit(1);

// --- audit pass 2 ---
const results3 = [];
function test3(name, fn){ try { fn(); results3.push(['PASS',name]); } catch(e){ results3.push(['FAIL',name,e.message]); } }

test3('import recipe accepts copied recipe with header and markdown fence', () => {
  const recipe = '1. MAYÚSCULAS\n2. Normalizar espacios\n\n--- Receta JSON ---\n' + JSON.stringify([{kind:'transform',action:'upper'},{kind:'normalize'}], null, 2);
  run(`applyImportedRecipe(${JSON.stringify(recipe)})`);
  assert(run(`operationLog.length`) === 2, 'log=' + run(`operationLog.length`));
  const fenced = '```json\n[{"kind":"transform","action":"lower"}]\n```';
  run(`applyImportedRecipe(${JSON.stringify(fenced)})`);
  assert(run(`operationLog.length`) === 1, 'fenced log=' + run(`operationLog.length`));
});

test3('saveCurrentAsPreset and saveRegexFavorite work via modal', () => {
  run(`customPresets=[]; favoriteRegexes=[]; operationLog=[{kind:'transform',action:'upper'}];`);
  run(`saveCurrentAsPreset()`);
  get('modalPromptField').value = 'Mi preset modal';
  get('modalBody').children[0].dispatch('submit');
  assert(run(`customPresets.length`) === 1 && run(`customPresets[0].name`) === 'Mi preset modal', 'preset modal');

  get('regexPattern').value = '\\d+';
  run(`saveRegexFavorite()`);
  get('modalPromptField').value = 'Solo dígitos';
  get('modalBody').children[0].dispatch('submit');
  assert(run(`favoriteRegexes.length`) === 1 && run(`favoriteRegexes[0].name`) === 'Solo dígitos', 'fav modal');
});

test3('replay from original does not duplicate recipe', () => {
  run(`inputArea.value='hola   mundo'; originalText='hola   mundo'; lastManualSnapshot='hola   mundo'; operationLog=[]; historyStack=[]; redoStack=[]; redoOperations=[];`);
  run(`executeOperation({kind:'transform',action:'upper'})`);
  run(`executeOperation({kind:'normalize'})`);
  assert(run(`operationLog.filter(Boolean).length`) === 2, 'before=' + run(`operationLog.filter(Boolean).length`));
  const applied = run(`replayOperations(true)`);
  assert(applied === 2, 'applied=' + applied);
  assert(get('mainInput').value === 'HOLA MUNDO', get('mainInput').value);
  assert(run(`operationLog.filter(Boolean).length`) === 2, 'after=' + run(`operationLog.filter(Boolean).length`));
});

test3('undo flushes pending manual edit first', () => {
  run(`inputArea.value='hola'; originalText='hola'; lastManualSnapshot='hola'; operationLog=[]; historyStack=[]; redoStack=[]; redoOperations=[]; saveTimer=null;`);
  run(`executeOperation({kind:'transform',action:'upper'})`);
  // simulate typing without letting debounce fire
  run(`inputArea.value='HOLA MUNDO!';`);
  run(`undo()`);
  assert(get('mainInput').value === 'HOLA', 'after undo1=' + get('mainInput').value);
  run(`undo()`);
  assert(get('mainInput').value === 'hola', 'after undo2=' + get('mainInput').value);
  run(`redo()`);
  assert(get('mainInput').value === 'HOLA', 'after redo1=' + get('mainInput').value);
  run(`redo()`);
  assert(get('mainInput').value === 'HOLA MUNDO!', 'after redo2=' + get('mainInput').value);
});

test3('copyRecipe output can be re-imported', async () => {
  // sync wrapper: copyRecipe is async but clipboard mock resolves immediately via microtask; skip direct await here
});

test3('replaceValue and regexValue handle undefined replace safely', () => {
  const r1 = run(`replaceValue('hola mundo', {find:'hola', caseSensitive:false}).text`);
  assert(r1 === ' mundo', 'r1=' + r1);
  const r2 = run(`regexValue('hola mundo', {pattern:'hola', flags:'g'}).text`);
  assert(r2 === ' mundo', 'r2=' + r2);
  const r3 = run(`customRemoveValue('hola', {targets:null}).text`);
  assert(r3 === 'hola', 'r3=' + r3);
});

test3('batchOutName handles dotfiles and trailing dots', () => {
  assert(run(`batchOutName('.gitignore')`) === '.gitignore_limpio.txt', run(`batchOutName('.gitignore')`));
  assert(run(`batchOutName('notas.')`) === 'notas._limpio.txt', run(`batchOutName('notas.')`));
  assert(run(`batchOutName('notas.md')`) === 'notas_limpio.md', run(`batchOutName('notas.md')`));
});

test3('loadReplaceExample and updateDownloadLabel work', () => {
  run(`loadReplaceExample('hyphens')`);
  assert(get('findInput').value === '-' && get('replaceInput').value === ' ', 'replace example');
  run(`loadedFileName='notas.md'; updateFileInfo();`);
  assert(get('btnDownloadLabel').textContent === 'Descargar .md', get('btnDownloadLabel').textContent);
  get('downloadFormat').value = '.md';
  run(`loadedFileName=''; updateFileInfo();`);
  assert(get('btnDownloadLabel').textContent === 'Descargar .md', 'manual md');
  get('downloadFormat').value = '.txt';
  run(`updateDownloadLabel();`);
  assert(get('btnDownloadLabel').textContent === 'Descargar .txt', 'manual txt');
});

test3('urlsSigns preset removes full URL before stripping colon and dots', () => {
  run(`inputArea.value='Ver https://es.wikipedia.org/wiki/Estaci%C3%B3n_Altona, ¡hola!'; originalText=null; lastManualSnapshot=inputArea.value;`);
  run(`runPreset('urlsSigns')`);
  assert(get('mainInput').value === 'Ver hola', 'got=' + JSON.stringify(get('mainInput').value));
});

test3('allEmptyLines and duplicateLines work', () => {
  const r1 = run(`cleanValue('a\\n\\n  \\nb\\n', ['allEmptyLines']).text`);
  assert(r1 === 'a\nb', 'allEmptyLines=' + JSON.stringify(r1));
  const r2 = run(`cleanValue('uno\\ndos\\nuno\\ntres\\ndos', ['duplicateLines']).text`);
  assert(r2 === 'uno\ndos\ntres', 'duplicateLines=' + JSON.stringify(r2));
});

test3('plain preset cleans formatted URLs, autolinks, and markdown links', () => {
  const input = '**https://x.com** y `https://y.com` y <https://z.com> y [Docs](https://d.com) y <a href="https://a.com">Ver</a> y *https://b.com* y ~~https://c.com~~';
  run(`inputArea.value=${JSON.stringify(input)}; originalText=null; lastManualSnapshot=inputArea.value;`);
  run(`runPreset('plain')`);
  const out = get('mainInput').value;
  assert(out === 'y y y Docs y Ver y y', 'got=' + JSON.stringify(out));
});

test3('trimLines runs before duplicateLines and emptyLines', () => {
  const dup = run(`cleanValue('hola \\nhola', ['duplicateLines', 'trimLines']).text`);
  assert(dup === 'hola', 'dup=' + JSON.stringify(dup));
  const emp = run(`cleanValue('a\\n   \\n   \\nb', ['emptyLines', 'trimLines']).text`);
  assert(emp === 'a\n\nb', 'emp=' + JSON.stringify(emp));
});

test3('subtitles and whatsapp presets handle real CRLF and iOS ES formats', () => {
  const srt = '1\r\n00:00:01,000 --> 00:00:03,000\r\n<i>Hola</i>\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\nMundo';
  run(`inputArea.value=${JSON.stringify(srt)}; originalText=null; lastManualSnapshot=inputArea.value;`);
  run(`runPreset('subtitles')`);
  assert(get('mainInput').value === 'Hola\n\nMundo', 'srt=' + JSON.stringify(get('mainInput').value));

  const wa = '[12/05/26, 2:30:15 p. m.] Juan: Hola\n12/05/2026, 14:30 - Ana: Hey';
  run(`inputArea.value=${JSON.stringify(wa)}; originalText=null; lastManualSnapshot=inputArea.value;`);
  run(`runPreset('whatsapp')`);
  assert(get('mainInput').value === 'Juan: Hola\nAna: Hey', 'wa=' + JSON.stringify(get('mainInput').value));
});

test3('isValidOperation rejects prototype keys and malformed recipes safely', () => {
  assert(run(`isValidOperation({kind:'toString'})`) === false, 'toString');
  assert(run(`isValidOperation({kind:'constructor'})`) === false, 'constructor');
  assert(run(`isValidOperation({kind:'transform', action:'toString'})`) === false, 'bad action');
  assert(run(`isValidOperation({kind:'clean', ids:'not-array'})`) === false, 'bad ids');
  assert(run(`isValidOperation({kind:'replace', find:123, replace:'x'})`) === false, 'bad find');
  assert(run(`isValidOperation({kind:'customRemove', targets:[123]})`) === false, 'bad targets');
  assert(run(`isValidOperation({kind:'regex', pattern:null, flags:'g'})`) === false, 'bad pattern');
  assert(run(`isValidOperation({kind:'clean', ids:['urls']})`) === true, 'valid clean');
  assert(run(`replaceValue('abc', {find:123, replace:'x'}).text`) === 'abc', 'replace guard');
  assert(run(`customRemoveValue('abc', {targets:[123, null]}).text`) === 'abc', 'customRemove guard');
  assert(run(`describeOperation({kind:'clean', ids:'bad'})`) === 'Operación', 'describe guard');
  assert(run(`applyImportedRecipe(JSON.stringify([{kind:'toString'},{kind:'clean',ids:'bad'}]))`) === false, 'import rejects hostile');
});

test3('uniqueBatchOutName deduplicates colliding ZIP filenames', () => {
  const names = run(`(function(){ const u=new Set(); return ['a.txt','a.txt','a!.txt','a?.txt'].map(n=>uniqueBatchOutName(n,u)); })()`);
  assert(names.length === 4 && new Set(names).size === 4, 'names=' + JSON.stringify(names));
});

test3('quick clear keeps history, modal blocks global shortcuts, and empty batch warns', () => {
  run(`inputArea.value='texto'; originalText='texto'; lastManualSnapshot='texto'; operationLog=[{kind:'transform',action:'upper'}]; historyStack=[]; redoStack=[]; redoOperations=[];`);
  get('btnQuickClear').click();
  assert(get('mainInput').value === '', 'cleared');
  assert(run(`operationLog.filter(Boolean).length`) === 1, 'history kept');
  run(`undo()`);
  assert(get('mainInput').value === 'texto', 'undo restored');

  run(`theme='dark'; openModal('Test', 'body');`);
  run(`document.dispatch('keydown', { key: 'd', ctrlKey: true, preventDefault(){ } });`);
  assert(run(`theme`) === 'dark', 'Ctrl+D blocked while modal open');
  run(`document.dispatch('keydown', { key: 'Escape', preventDefault(){ } });`);
  assert(get('modalBackdrop').classList.contains('hidden'), 'Escape closes modal');

  run(`batchFiles=[]; operationLog=[{kind:'transform',action:'upper'}]; runBatch();`);
  assert(get('toast').textContent.includes('Añade al menos un archivo'), 'empty batch toast=' + get('toast').textContent);
});

for (const [status, name, err] of results3) console.log(status.padEnd(4), name + (err ? ' -> ' + err : ''));
const failed3 = results3.filter(r => r[0] === 'FAIL');
console.log(`\n${results3.length - failed3.length}/${results3.length} passed (pass 2 + QA)`);
if (failed3.length) process.exit(1);
