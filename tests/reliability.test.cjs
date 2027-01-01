// Run from the repository root with node --test tests/reliability.test.cjs
// Exercise the shipped inline script with fresh storage, without opening a user's save.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const html = read('index.html');
const app = new vm.Script(html.split('<script>')[1].split('</script>')[0], {filename:'index.html'});

function element(){
  const classes = new Set();
  return {
    classList:{ add:s=>classes.add(s), remove:s=>classes.delete(s), contains:s=>classes.has(s), toggle(){} },
    style:{setProperty(){},removeProperty(){}}, querySelectorAll:()=>[], querySelector:()=>null,
    addEventListener(event,fn){this[event]=fn}, appendChild(b){this.last=b},
    focus(){},setAttribute(){},scrollTo(){},scrollIntoView(){this.scrolled=true}
  };
}
function boot(memory=new Map(),session=null){
  const el = new Map();
  const get = id => {
    if(!el.has(id)) el.set(id,element());
    return el.get(id);
  };
  const document = {...element(),getElementById:get,createElement:element,createTextNode:t=>t,
    documentElement:element(),body:element()};
  const storage = memory => ({
    getItem:k=>memory.get(k)??null,
    setItem:(k,v)=>memory.set(k,v),
    removeItem:k=>memory.delete(k)
  });
  const localStorage=storage(memory), sessionStorage=storage(session||new Map());
  const click = (selector,dataset) => document.body.click({
    target:{closest:s=>s===selector?{dataset}:null},stopPropagation(){}
  });
  const choose = (id,value)=>get(id).onchange({target:{value:String(value)}});
  const context = vm.createContext({assert,get,memory,document,localStorage,sessionStorage,click,choose,
    URLSearchParams,location:{search:session?'?test=1':''},
    window:element(),navigator:{},addEventListener(){},setInterval(){},setTimeout(){},clearTimeout(){},
    alert(){},confirm:()=>true});
  app.runInContext(context);
  return fn=>vm.runInContext('('+fn.toString()+')()',context);
}

test('A-LTs go to MO-TRO before SKM-MR in cycle 6, including when only the later recipe is searched',()=>boot()(()=>{
  cycle=6;level=40;
  stash={'A-LT':{stellar:2},ECG:{stellar:1},'SNOW MOUSE':{stellar:1}};
  let p=fusionPlans(),early=p.get('MO-TRO'),later=p.get('SKM-MR');
  assert.ok(readyForTarget(early));assert.equal(early.due.lvl,41);
  assert.equal(later.due.lvl,45);assert.ok(!readyForTarget(later));
  assert.match(later.alerts.join(' '),/A-LT for MO-TRO at RB 41/);
  assert.deepEqual(later.parts.missing,['A-LT','A-LT']);
  assert.equal(buildAction(droidInfo('MO-TRO'),early),'fuse');
  assert.equal(buildAction(droidInfo('SKM-MR'),later),'buy');
  viewStash();assert.match(get('v-fuse').innerHTML,/Fuse MO-TRO first/);
  fuseQ='SKM-MR';viewStash();
  assert.match(get('v-fuse').innerHTML,/Save A-LT for MO-TRO/);
  assert.doesNotMatch(get('v-fuse').innerHTML,/Fuse SKM-MR first/);
  stash['A-LT'].galactic=2;p=fusionPlans();
  assert.equal(p.get('MO-TRO').p.q,'galactic');assert.equal(p.get('SKM-MR').p.q,'stellar');
  assert.ok(readyForTarget(p.get('SKM-MR')));
  assert.equal(p.get('SKM-MR').alerts.length,0);
  assert.equal(stTot('A-LT'),4);
  owned['MO-TRO']='stellar';delete stash['A-LT'].galactic;
  assert.ok(readyForTarget(fusionPlans().get('SKM-MR')));
}));

test('The stash and cycle never double count one copy. Upgrade advice includes both copies and known prices only',()=>boot()(()=>{
  level=40; owned={'A-LT':'galactic','SNOW MOUSE':'stellar'};
  stash={'A-LT':{galactic:1},'SNOW MOUSE':{stellar:1}};
  let a=fusionPlans().get('SKM-MR');assert.deepEqual(a.expected.missing,['A-LT']);
  assert.equal(a.p,null);assert.equal(buildAction(droidInfo(a.f.out),a),'buy');
  stash['A-LT'].galactic++;a=fusionPlans().get('SKM-MR');
  assert.equal(a.parts.low.length,2);assert.equal(buildAction(droidInfo(a.f.out),a),'upgrade');
  const cost=chipCost('A-LT',ingRar('A-LT'),'galactic','stellar').chips;
  assert.ok(planAdvice(a).includes(fmtChips(2*cost)+' chips'));
  assert.match(planAdvice(a),/unknown/);
  assert.ok(!readyForTarget(a));
  stash={};a=fusionPlans().get('SKM-MR');
  assert.equal(a.expected.missing.length,1);
  assert.equal(a.parts.missing.length,3);
}));

test('All six cycles show a consistent action on Build and agree with Sell for held droids',()=>boot()(()=>{
  view='build';
  for(cycle of CYCLES)for(level of [0,30,40,44,50,55]){
    owned={};autofill(level);const plans=fusionPlans();
    for(const n of Object.keys(owned)){
      const action=buildAction(droidInfo(n),plans.get(n));
      assert.equal(action==='sell',usesAfter(n).length===0,n);
    }
    for(buildFilter of Object.keys(buildLabels)){
      viewBuild();
      const s=get('v-build').innerHTML;
      assert.ok(s.includes('<option value="'+buildFilter+'" selected>'));
      assert.doesNotMatch(s,/undefined|NaN|\[object Object\]/);
      const rows=buildRows(plans),named=[...s.matchAll(/class="bName"[^>]*>\s*<strong>([^<]*)</g)].map(m=>m[1]);
      if(buildFilter!=='all'){
        assert.equal(named.length,rows.filter(x=>x.action===buildFilter).length);
        for(const name of named)assert.equal(rows.find(x=>x.n===name).action,buildFilter,name);
      }
      for(const x of rows)if(x.action==='sell')assert.equal(usesAfter(x.n).length,0,x.n);
    }
  }
}));

test('Build lists every chart droid and fusion ingredient once, soonest need first, with class and rarity',()=>boot()(()=>{
  for(cycle of CYCLES)for(level of [0,20,41,47,lastRb(cycle)]){
    owned={};stash={};
    const plans=fusionPlans(),rows=buildRows(plans),open=rows.filter(x=>x.first);
    assert.equal(new Set(rows.map(x=>x.n)).size,rows.length);
    const want=new Set();
    for(const rb of rbs())if(rb.level>level)for(const [n] of rb.reqs){
      want.add(n);(fusionOf(n)?.ins||[]).forEach(i=>want.add(i));
    }
    assert.deepEqual(open.map(x=>x.n).sort(),[...want].sort());
    for(const x of open){
      assert.ok(RARORDER.includes(x.rar),x.n);assert.ok(CLS_LABEL[DCLASS[x.n]],x.n);
      assert.ok(x.first.lvl>level);assert.equal(x.action,'buy');
      const wants=[...futureNeeds(x.n).map(u=>[u.lvl,u.tier]),...x.parts.map(p=>[p.lvl,p.t])];
      const most=Math.max(...wants.map(([,t])=>TIERS.indexOf(t)));
      assert.equal(TIERS.indexOf((x.top||x.first).t),most,x.n);
      if(x.top)assert.ok(wants.some(([l,t])=>l===x.top.lvl&&t===x.top.t),x.n);
      for(const p of x.parts)assert.ok(futureNeeds(p.out).some(u=>u.lvl===p.lvl&&u.tier===p.t));
    }
    for(let i=1;i<open.length;i++)assert.ok(open[i-1].first.lvl<=open[i].first.lvl);
  }
}));

test('Cycle 6 at RB 0: ingredient totals, the earlier fusion need and the highest grade with its rebirth',()=>boot()(()=>{
  cycle=6;level=0;owned={};stash={};
  const at=n=>buildRows().find(x=>x.n===n);
  assert.equal(buildRows().filter(x=>x.first).length,81);
  assert.equal(at('A-LT').parts.reduce((t,p)=>t+p.k,0),4);
  assert.match(partLines(at('A-LT')),/4 copies for 2 fusions/);
  assert.equal(at('B2 HEAVY').first.lvl,48);assert.equal(at('B2 HEAVY').first.t,'kblue');
  assert.deepEqual([at('B2 HEAVY').top.t,at('B2 HEAVY').top.lvl],['kyellow',49]);
  assert.deepEqual([at('GROUNDMECH').top.t,at('GROUNDMECH').top.lvl],['kyellow',53]);
  assert.deepEqual([at('EG-58').first.lvl,at('EG-58').top.t,at('EG-58').top.lvl],[2,'kyber',36]);
  assert.deepEqual([at('R9').first.t,at('R9').top.t,at('R9').top.lvl],['gold','diamond',7]);
}));

test('A count still needed only appears once the stash holds a copy. One cycle copy is never proof of two',()=>boot()(()=>{
  cycle=6;level=40;owned={'A-LT':'stellar'};stash={};
  const row=()=>buildRows().find(x=>x.n==='A-LT');
  assert.doesNotMatch(partLines(row()),/more needed/);
  assert.equal(row().action,'buy');assert.match(buildRow(row()),/check copies/);
  stash={'A-LT':{stellar:1}};assert.match(partLines(row()),/3 more needed/);
  stash={'A-LT':{stellar:4}};assert.match(partLines(row()),/in stash/);
  assert.equal(row().first,null);assert.equal(row().action,'keep');
  stash={'A-LT':{galactic:4}};assert.match(partLines(row()),/2 to upgrade/);
}));

test('Build shows the soonest rarity, remembers your pick, and a search or filter shows every match',()=>boot()(()=>{
  cycle=6;level=0;owned={};view='build';
  const rows=()=>(get('v-build').innerHTML.match(/class="bRow/g)||[]).length;
  viewBuild();assert.equal(rows(),8);
  click('[data-bjump]',{bjump:'epic'});assert.equal(rows(),25);
  click('[data-bjump]',{bjump:'epic'});assert.equal(rows(),25);
  assert.equal(memory.get('dt_build_open'),'["epic"]');
  /* An older save can list several groups, none, or one with nothing left. */
  buildOpen=['iconic','epic','common'];viewBuild();assert.equal(rows(),25);
  buildOpen=[];viewBuild();assert.equal(rows(),8);
  /* On a computer or iPad several stay open, a second tap closes one, and the last one stays. */
  const phone=window.matchMedia;window.matchMedia=()=>({matches:true,addEventListener(){}});
  buildOpen=['epic'];viewBuild();click('[data-bjump]',{bjump:'legendary'});assert.ok(rows()>25);
  assert.equal(memory.get('dt_build_open'),'["epic","legendary"]');
  click('[data-bjump]',{bjump:'legendary'});assert.equal(rows(),25);
  click('[data-bjump]',{bjump:'epic'});assert.equal(rows(),25);
  window.matchMedia=phone;
  buildOpen=['epic'];viewBuild();
  searchQ='A-LT';viewBuild();
  for(const n of ['A-LT','MO-TRO','SKM-MR'])assert.ok(get('v-build').innerHTML.includes('aria-label="'+n+' · '));
  searchQ='';buildFilter='buy';viewBuild();assert.equal(rows(),81);
}));

test('The Fusions view in Build lists this cycle\'s recipes by rarity and links to the Fusion tab',()=>boot()(()=>{
  cycle=6;level=0;owned={};stash={};view='build';
  click('[data-bfuse]',{bfuse:'SKM-MR'});
  assert.equal(buildMode,'fusions');assert.ok(get('bf-SKM-MR').scrolled);
  const s=get('v-build').innerHTML,lv=[...s.matchAll(/Needed at RB (\d+)"/g)].map(m=>+m[1]);
  assert.deepEqual(lv,[44,48,53,46,47,49,50,54,55,41,42,43,45,51,52]);
  assert.match(s,/2 × A-LT<\/b><span class="">4 for all fusions/);
  click('[data-recipe]',{recipe:'SKM-MR'});assert.equal(view,'fuse');assert.equal(fuseQ,'SKM-MR');
  openSummary('build');assert.equal(buildMode,'droids');
}));

test('Losing higher-grade ingredient coverage is flagged, while equal fusion coverage is safe',()=>boot()(()=>{
  level=39;owned={'SNOW MOUSE':'kyber'};stash={'A-LT':{stellar:2},'SNOW MOUSE':{kyber:1}};
  let a=fusionPlans().get('SKM-MR');
  assert.match(a.alerts.join(' '),/SNOW MOUSE coverage at RB 40/);
  assert.equal(readyForTarget(a),false);
  stash['A-LT']={kyber:2};a=fusionPlans().get('SKM-MR');
  assert.equal(a.alerts.length,0);
  assert.ok(readyForTarget(a));
}));

test('Every recipe can be recorded and undone, without touching the Index unless selected',()=>boot()(()=>{
  for(const f of FUSIONS)for(const link of [false,true])for(const add of [false,true]){
    owned={};crafted=new Set(['PIT|default']);stash={};
    for(const n of f.ins){owned[n]='stellar';stAdd(n,'stellar',1)}
    const before=exportDataState(),a=fusionPlans().get(f.out);
    assert.ok(recordFusion(a,link,add?'stellar':null));
    assert.equal(Object.keys(stash).length,0);
    assert.equal(owned[f.out],link?'stellar':undefined);
    for(const name of f.ins)assert.equal(owned[name],link?undefined:'stellar');
    assert.equal(craftedHas(f.out,'stellar'),add);
    assert.ok(craftedHas('PIT','default'));
    get('toast').last.onclick();
    assert.equal(exportDataState(),before);
  }
}));

test('Fusion review starts with Droidex off every time and Cancel leaves every save alone',()=>boot()(()=>{
  stash={'A-LT':{stellar:2},'SNOW MOUSE':{stellar:1}};
  const modal=get('fusionReview'),widgets={};
  modal.showModal=()=>modal.open=true;
  modal.close=()=>modal.open=false;
  modal.querySelector=id=>widgets[id]??={};
  const a=fusionPlans().get('SKM-MR'),before=exportDataState();
  reviewFusion(a);assert.equal(widgets['#linkIndex'].checked,false);
  widgets['#linkIndex'].checked=true;widgets['#cancelFusion'].onclick();
  assert.equal(exportDataState(),before);
  reviewFusion(a);assert.equal(widgets['#linkIndex'].checked,false);
  widgets['#linkCycle'].checked=true;widgets.form.onsubmit({preventDefault(){}});
  assert.equal(owned['SKM-MR'],'stellar');assert.equal(crafted.size,0);
}));

test('Higher results and unmatched or spare ingredients survive. Exact Kyber colours are opt-in',()=>boot()(()=>{
  level=40;owned={'SKM-MR':'kyellow','A-LT':'kyber','SNOW MOUSE':'kblue'};
  stash={'A-LT':{kyber:2,gold:1},'SNOW MOUSE':{kyber:1}};
  const a=fusionPlans().get('SKM-MR'),before=exportDataState();
  assert.equal(recordFusion(a,true,'kyber'),false);assert.equal(exportDataState(),before);
  assert.ok(recordFusion(a,true,'kgreen'));
  assert.equal(owned['SKM-MR'],'kyellow');assert.equal(owned['A-LT'],'kyber');
  assert.equal(owned['SNOW MOUSE'],'kblue');assert.equal(stTot('A-LT'),1);
  assert.ok(craftedHas('SKM-MR','kgreen'));assert.equal(crafted.size,1);
  get('toast').last.onclick();assert.equal(exportDataState(),before);
}));

test('A failed Index write rolls back stash and inventory. Switching cycles expires fusion Undo',()=>boot()(()=>{
  choose('cycleSel',1);
  stAdd('A-LT','stellar',2);stAdd('SNOW MOUSE','stellar',1);
  const a=fusionPlans().get('SKM-MR'),before=exportDataState();
  const prior=new Map(memory),write=localStorage.setItem;
  localStorage.setItem=(k,v)=>{if(k==='dt_crafted')throw Error('quota');write(k,v)};
  assert.equal(recordFusion(a,true,'stellar'),false);
  assert.deepEqual(new Map(memory),prior);assert.equal(exportDataState(),before);
  localStorage.setItem=write;
  assert.ok(recordFusion(a,true,'stellar'));
  const undo=get('toast').last.onclick;
  choose('cycleSel',2);undo();assert.equal(owned['SKM-MR'],undefined);
  choose('cycleSel',1);assert.equal(owned['SKM-MR'],'stellar');
  assert.equal(stTot('A-LT'),0);assert.ok(craftedHas('SKM-MR','stellar'));
}));

test('The v93 backup name rule and ability to recover future names are preserved',()=>boot()(()=>{
  owned={'K-2SO (NEW)/V2':'gold'};assert.ok(checkpoint('testing'));
  for(const n of ['Not|valid','Not<valid','Not&valid','Not"valid','Not`valid']){
    owned={[n]:'gold'};assert.throws(()=>readBackup(exportData()));
  }
}));

test('All 990 requirements, next-use links and index counts are consistent',()=>boot()(()=>{
  assert.equal(CYCLES.length,6);
  for(cycle of CYCLES){
    assert.equal(rbs().length,55);
    rbs().forEach((rb,i)=>{
      assert.equal(rb.level,i+1);
      assert.equal(rb.reqs.length,3);
      for(const [name,t,rar,next] of rb.reqs){
        assert.ok(DCLASS[name]&&TIERS.includes(t)&&CHIP[rar]);
        const future=rbs().slice(i+1).find(r=>r.reqs.some(x=>x[0]===name));
        assert.equal(next,future?.level??null);
      }
    });
    for(view of ['all','build','sell','fuse','index'])render();
  }
  assert.equal(indexEntries().length,1327);
  assert.equal(new Set(indexEntries().map(d=>key(d.n,d.q))).size,1327);
  assert.equal(idxDroids().length,115);
  assert.ok(satisfies('scourge','kblue')&&!satisfies('scourge','kpurple'));
  assert.ok(satisfies('kred','kyellow')&&!satisfies('kyellow','kred')&&!satisfies('scourge','kred'));
}));

test('All 451 last-use badges agree with Sell, including later fusion inputs and every fusion holding a later ingredient',()=>boot()(()=>{
  let total=0,protectedCount=0;
  for(cycle of CYCLES)for(const rb of rbs())for(const [name,t,,next] of rb.reqs){
    if(next)continue;
    level=rb.level;
    owned={[name]:t};
    const row=gameCard(rb,'').split('data-k="'+key(name,t)+'"')[1].split('class="mapReq')[0];
    /* A fusion on its own last rebirth can still stand in for an ingredient asked for later, upgraded if need be. */
    const later=rbs().filter(r=>r.level>level).flatMap(r=>r.reqs);
    const required=later.some(([fo])=>fusionOf(fo)?.ins.includes(name))||
      later.some(([n])=>fusionOf(name)?.ins.includes(n));
    viewSell();
    assert.equal(row.includes('rbPair'),required,name);
    assert.equal(row.includes('Sell now'),!required,name);
    const sellPage=get('v-sell').innerHTML;
    assert.equal(sellPage.includes('aria-label="Keep '+name),required,name);
    assert.equal(sellPage.includes('data-sell="'+name+'"'),!required,name);
    total++;
    if(required)protectedCount++;
  }
  assert.equal(total,451);
  assert.equal(protectedCount,142);
}));

test('A fusion holds its ingredients only until it is covered, and shows its own RB',()=>boot()(()=>{
  level=40;
  owned={'SNOW MOUSE':'kyber','SKM-MR':'gold'};
  assert.match(gameCard(rbs()[39],''),/For SKM-MR at RB 41/);
  viewSell();
  assert.match(get('v-sell').innerHTML,/pass rebirth 41/);
  openSheet('SKM-MR');
  assert.match(get('sheet').innerHTML,/needed at RB 41/);
  setOwned('SKM-MR','stellar');
  assert.equal(usesAfter('SNOW MOUSE').length,0);
  assert.doesNotMatch(gameCard(rbs()[39],''),/For SKM-MR at RB 41/);
  level=41;
  setOwned('SKM-MR',null);
  assert.equal(usesAfter('SNOW MOUSE').length,0);
}));

test('Build picks the earliest unmet level at every position, with and without autofill',()=>boot()(()=>{
  for(cycle of CYCLES){
    const names=new Set(rbs().flatMap(r=>r.reqs.map(([n])=>n)));
    for(level=0;level<=lastRb(cycle);level++)for(const fill of [false,true]){
      owned={};
      if(fill)autofill(level);
      const expected=new Map();
      for(const rb of rbs())if(rb.level>level)for(const [n,t] of rb.reqs){
        if(!has(n,t)&&!expected.has(n))expected.set(n,{lvl:rb.level,t});
      }
      for(const n of names){
        const next=droidInfo(n).nextNeed;
        assert.equal(next?.lvl,expected.get(n)?.lvl,n);
        assert.equal(next?.t,expected.get(n)?.t,n);
      }
    }
  }
  cycle=1;level=30;owned={};
  assert.equal(droidInfo('SEN-TRI').nextNeed.lvl,31);
  assert.equal(droidInfo('SEN-TRI').nextNeed.t,'stellar');
}));

test('All 28 fusion recipes count copies. Only stash can confirm the 20 duplicates',()=>boot()(()=>{
  assert.equal(FUSIONS.length,28);
  let duplicates=0;
  for(const f of FUSIONS){
    owned={};stash={};
    for(const n of f.ins){owned[n]='gold';stAdd(n,'gold',1)}
    assert.equal(planFuse(f,stash).q,'gold');
    assert.equal(timesFuse(f),1);
    const duplicate=f.ins.find((n,i)=>f.ins.indexOf(n)!==i);
    assert.equal(canMake(f),!duplicate);
    if(duplicate){
      duplicates++;
      stAdd(duplicate,'gold',-1);
      assert.equal(planFuse(f,stash),null);
      assert.equal(confirmedSlots(f),2);
      fuseSrc='cycle';fuseQ=f.out;viewFuse();
      assert.match(get('v-fuse').innerHTML,/Check copies/);
    }
  }
  assert.equal(duplicates,20);
}));

test('Coloured Kyber keeps known steps. No fabricated prices for colours or fusions',()=>boot()(()=>{
  level=42;owned={ECG:'stellar'};
  for(const colour of KCOL){
    const cost=chipCost('ECG','mythic','stellar',colour);
    assert.equal(cost.chips,110000);assert.ok(cost.partial);
  }
  const finish=chipBudget([droidInfo('ECG')],50);
  assert.equal(finish.chips,110000);assert.ok(finish.partial);
  viewBuild();
  assert.match(get('v-build').innerHTML,/at least 110K/);
  assert.equal(chipCost('ECG','mythic','kyber','kblue').chips,0);
  assert.equal(chipCost('ECG','mythic','stellar','kyber').partial,false);
  assert.equal(chipCost('CB','common','default','kyber').chips,695);
  assert.ok(chipCost('SKM-MR','mythic','default','stellar').partial);
  assert.equal(chipCost('SKM-MR','mythic','default','stellar').chips,0);
}));

test('Generic Kyber never guesses a colour. Legacy entries can be resolved in Index',()=>{
  const old=new Map([['dt_crafted','["BDX EXPLORER|kyber"]']]);
  boot(old)(()=>{
    viewIndex();
    assert.match(get('v-index').innerHTML,/Kyber colour unconfirmed for BDX EXPLORER/);
    click('[data-x]',{x:'BDX EXPLORER|kgreen'});
    assert.ok(craftedHas('BDX EXPLORER','kgreen'));
    assert.ok(!craftedHas('BDX EXPLORER','kyber'));
    click('.req',{k:'2BB|kyber'});
    assert.equal(owned['2BB'],'kyber');
    assert.equal(crafted.size,1);
    setOwned('2BB','kblue');
    assert.ok(craftedHas('2BB','kblue'));
    assert.ok(!craftedHas('2BB','kgreen'));
    click('.req',{k:'2BB|kyber'});
    assert.ok(!craftedHas('2BB','stellar'));
    assert.equal(crafted.size,2);
  });
});

test('Confirmation and Undo cannot cross cycles or overwrite newer edits',()=>boot()(()=>{
  view='all';
  document.querySelector=s=>s==='#v-all [data-sellall]'?get('sellAll'):null;
  choose('cycleSel',2);setOwned('R2','diamond');
  choose('cycleSel',1);setOwned('PIT','stellar');render();
  get('sellAll').onclick();
  choose('cycleSel',2);
  assert.equal(pending,null);
  get('sellAll').onclick();
  assert.equal(owned.R2,'diamond');
  choose('cycleSel',1);
  get('sellAll').onclick();get('sellAll').onclick();
  const stale=get('toast').last;
  choose('cycleSel',2);stale.onclick();
  assert.ok(!get('toast').classList.contains('on'));
  assert.equal(owned.R2,'diamond');
  assert.equal(Object.keys(loadOwnership(1)).length,0);
  sellAllOwned();get('toast').last.onclick();
  assert.equal(owned.R2,'diamond');
  sellAllOwned();const beforeEdit=get('toast').last;
  setOwned('R7','gold');beforeEdit.onclick();
  assert.equal(owned.R7,'gold');assert.equal(owned.R2,undefined);
}));

test('Recovery survives restart, including the stash, index and per-cycle progress',()=>{
  const memory=new Map();
  boot(memory)(()=>{
    setOwned('PIT','stellar');toggleFlaw('PIT');stAdd('R2','gold',2);
    choose('cycleSel',2);setOwned('R2','kblue');choose('lvlSel',32);
    sellAllOwned();
  });
  boot(memory)(()=>{
    assert.equal(owned.R2,undefined);
    settingsOpen=true;renderSettings();get('recoverBtn').onclick();
    assert.equal(level,32);assert.equal(owned.R2,'kblue');
    assert.equal(loadOwnership(1).PIT,'stellar');
    assert.equal(stN('R2','gold'),2);assert.ok(isFlaw('PIT'));
    assert.ok(craftedHas('R2','kblue'));
    const before=JSON.parse(exportData());
    resetDroidex();assert.equal(crafted.size,0);
    assert.ok(applyBackup(store.get('dt_recovery').backup));
    const after=JSON.parse(exportData());
    delete before.exported;delete after.exported;
    assert.deepEqual(before,after);
  });
});

test('Old v1 to v5 backups missing cycle 6 or stash remain readable',()=>boot()(()=>{
  const levels={1:0,2:8,3:0,4:0,5:0};
  const cycles=Object.fromEntries(Object.keys(levels).map(c=>[c,{level:levels[c],made:[]}]));
  cycles[2].made=['PIT|stellar','PIT|gold'];
  stAdd('R2','gold',2);
  for(let v=1;v<=5;v++){
    const file={v,cycle:2,app:'droid-tycoon-tracker'};
    if(v===1)file.cycles=cycles;
    else {
      file.levels=levels;
      if(v===5)file.ownedByCycle={1:{},2:{PIT:'stellar'},3:{},4:{},5:{}};
      else file.owned={PIT:'stellar'};
    }
    if(v>=3)file.crafted=['PIT|stellar'];
    if(v>=4)file.flawless=['PIT'];
    assert.ok(applyBackup(JSON.stringify(file)));
    assert.equal(owned.PIT,'stellar');assert.equal(level,8);
    assert.equal(savedLevel(6),0);assert.equal(stN('R2','gold'),2);
  }
}));

test('Incomplete backups, cancellations and failed writes preserve previous progress',()=>boot()(()=>{
  setOwned('PIT','gold');
  const saved=JSON.parse(exportData());
  for(const delta of [{cycle:9},{levels:{}},{ownedByCycle:{}},{stash:{R2:{gold:-1}}},{v:6},{crafted:42}]){
    assert.equal(applyBackup(JSON.stringify({...saved,...delta})),false);
    assert.equal(owned.PIT,'gold');
    assert.ok(!memory.has('dt_recovery'));
  }
  const replacement=JSON.stringify({...saved,cycle:2,crafted:[]});
  confirm=()=>false;
  assert.equal(applyBackup(replacement),false);
  assert.ok(!memory.has('dt_recovery'));
  confirm=()=>true;
  const write=localStorage.setItem;
  localStorage.setItem=(k,v)=>{if(k==='dt_level_3')throw Error('quota');write(k,v)};
  assert.equal(applyBackup(replacement),false);
  assert.equal(store.get('dt_cycle'),1);
  assert.deepEqual(store.get('dt_crafted'),['PIT|gold']);
  localStorage.setItem=()=>{throw Error('quota')};
  sellAllOwned();assert.equal(owned.PIT,'gold');
  setOwned('PIT','stellar');
  choose('cycleSel',2);choose('cycleSel',1);
  assert.equal(owned.PIT,'stellar');
  assert.equal(JSON.parse(exportData()).ownedByCycle[1].PIT,'stellar');
}));

test('Undo from the quality picker restores exactly the previous index and inventory',()=>boot()(()=>{
  const choice={dataset:{qt:'kblue'}};
  get('sheet').querySelectorAll=()=>[choice];
  owned={PIT:'kyber'};
  crafted=new Set(['PIT|kyber','PIT|gold']);
  openSheet('PIT');choice.onclick();
  assert.equal(owned.PIT,'kblue');assert.ok(craftedHas('PIT','kblue'));
  get('toast').last.onclick();
  assert.equal(owned.PIT,'kyber');
  assert.deepEqual(crafted,new Set(['PIT|kyber','PIT|gold']));
  choice.dataset.qt='gold';
  openSheet('PIT');choice.onclick();get('toast').last.onclick();
  assert.ok(craftedHas('PIT','gold'));
  openSheet('PIT');choice.onclick();
  const expired=get('toast').last;
  choose('lvlSel',1);
  expired.onclick();
  assert.equal(owned.PIT,'gold');
}));

test('Stash clear, manual fill and a backup import each keep one recovery copy',()=>boot()(()=>{
  view='fuse';stAdd('R2','gold',2);render();
  get('v-fuse').onclick({target:{closest:()=>({dataset:{stclear:''}})}});
  assert.equal(stN('R2','gold'),0);
  const recover=()=>JSON.parse(store.get('dt_recovery').backup);
  assert.equal(recover().stash.R2.gold,2);
  get('toast').last.onclick();
  assert.equal(stN('R2','gold'),2);
  setOwned('PIT','gold');choose('lvlSel',4);
  settingsOpen=true;renderSettings();get('fillBtn').onclick();
  assert.deepEqual(recover().ownedByCycle[1],{PIT:'gold'});
  assert.equal(owned.CB,'default');
  get('recoverBtn').onclick();
  assert.deepEqual(owned,{PIT:'gold'});
  assert.equal(recover().ownedByCycle[1].CB,'default');
}));

test('Home follows every rebirth without changing progress, including the end of each cycle',()=>boot()(()=>{
  assert.equal(view,'home');
  for(cycle of CYCLES){
    owned={};
    for(level=0;level<=lastRb(cycle);level++){
      autofill(level);
      const before=exportDataState(),stored=JSON.stringify([...memory]);
      viewHome();
      const home=get('v-home').innerHTML, next=rbs().find(r=>r.level===level+1);
      assert.equal(before,exportDataState());
      assert.equal(stored,JSON.stringify([...memory]));
      assert.doesNotMatch(home,/undefined|NaN/);
      assert.equal((home.match(/class="aheadcard"/g)||[]).length,Math.max(0,Math.min(3,lastRb(cycle)-level-1)));
      if(next){
        assert.ok(home.includes('<h1>Rebirth '+next.level+'</h1>'));
        assert.ok(home.includes('Cost '+next.cost+'"'));
        assert.ok(home.includes(coveredCount(next)+' / '+next.reqs.length+' covered'));
        for(const [n] of next.reqs)assert.ok(home.includes('data-q="'+n+'"'));
      }else{
        assert.ok(home.includes('Cycle '+cycle+' complete'));
        assert.doesNotMatch(home,/class="needrow"|RB 51|Cycle 7/);
      }
    }
  }
}));

test('Home cards match the Build filters and the Sell, Fusion and Droidex records',()=>boot()(()=>{
  cycle=6;level=40;autofill(level);
  stash={'A-LT':{stellar:2},ECG:{stellar:1},'SNOW MOUSE':{stellar:1}};
  crafted=new Set(['CB|default','R7|kyber','Unknown|gold']);
  viewHome();const home=get('v-home').innerHTML;
  const count=target=>Number(home.split('data-open="'+target+'"')[1].split('<strong>')[1].split('<')[0]);
  viewBuild();assert.ok(get('v-build').innerHTML.includes('>All · '+count('build')+'</option>'));
  assert.equal(count('sell'),Object.keys(owned).filter(n=>usesAfter(n).length===0).length);
  assert.equal(count('fuse'),FUSIONS.filter(f=>planFuse(f,stash)).length);
  assert.equal(count('index'),1);
  assert.ok(home.includes('data-recipe="MO-TRO"'));
  click('[data-recipe]',{recipe:'MO-TRO'});assert.equal(view,'fuse');assert.equal(fuseQ,'MO-TRO');
  assert.ok(get('v-fuse').innerHTML.includes('data-fused="MO-TRO"'));
  navigate('home');click('[data-q]',{q:'BB'});assert.equal(qOpen,'BB');
  closeSheet();setOwned('BB','stellar');render();
  assert.match(get('v-home').innerHTML,/BB · [^"]+ · Covered/);
}));

test('Home shortcuts clear stale searches and jump to the chosen rebirth without advancing it',()=>boot()(()=>{
  choose('lvlSel',30);const before=exportDataState();
  roadQ=searchQ=fuseQ=idxQ='unmatched';idxHideDone=true;idxCls='battle';buildFilter='keep';fuseSrc='cycle';
  click('[data-rb]',{rb:'33'});
  assert.equal(view,'all');assert.equal(roadQ,'');assert.ok(get('rb-33').scrolled);
  assert.ok(get('v-all').innerHTML.includes('Go to RB 31'));
  for(const target of ['build','fuse','sell','index']){
    navigate('home');click('[data-open]',{open:target});
    assert.equal(view,target);assert.equal(before,exportDataState());
  }
  assert.equal(searchQ+idxQ+fuseQ,'');assert.equal(buildFilter,'all');
  assert.equal(idxCls,'all');assert.equal(idxHideDone,false);assert.equal(fuseSrc,'stash');
}));

test('The Index stays on the same quality column after a tick',()=>boot()(()=>{
  let row={scrollLeft:294};
  document.querySelector=s=>s==='#v-index .xscroll'?row:null;
  Object.defineProperty(get('v-index'),'innerHTML',{set(){row={scrollLeft:0}}});
  click('[data-x]',{x:'CB|kblue'});
  assert.equal(row.scrollLeft,294);assert.ok(crafted.has('CB|kblue'));
}));

test('Build groups every recipe a cycle needs by rarity, soonest first in each group',()=>boot()(()=>{
  view='build';buildMode='fusions';level=0;owned={};
  for(cycle of CYCLES){
    const due=[...fusionPlans().values()].filter(a=>a.due);viewBuild();
    const groups=get('v-build').innerHTML.split('<section class="bGroup"').slice(1);let shown=0;
    for(const g of groups){
      const names=[...g.matchAll(/aria-label="([^"]+) recipe"/g)].map(m=>due.find(a=>a.f.out===m[1]));
      assert.equal(new Set(names.map(a=>a.f.rar)).size,1);
      assert.deepEqual(names.map(a=>a.due.lvl),names.map(a=>a.due.lvl).sort((a,b)=>a-b));shown+=names.length;
    }
    assert.equal(shown,due.length,'cycle '+cycle);
  }
}));

test('The Roadmap marks a droid held at too low a grade, and stops once the grade is met',()=>boot()(()=>{
  cycle=6;level=14;const row=()=>gameCard(rbs().find(r=>r.level===15),'').split('<div class="mapReq ').find(x=>x.includes('data-k="KT|'));
  owned={};assert.doesNotMatch(row(),/^\s*low|lowUp/);
  owned={KT:'gold'};assert.match(row(),/^\s*low /);assert.match(row(),/you hold Gold, upgrade needed/);
  owned={KT:'diamond'};assert.match(row(),/^have /);assert.doesNotMatch(row(),/lowUp/);
  owned={KT:'gold'};level=15;assert.doesNotMatch(row(),/lowUp/);
}));

test('Generated screens have balanced markup and defined styles across all cycles',()=>{
  const css=html.split('<style>')[1].split('</style>')[0];
  const samples=boot()(()=>{
    const pages=[];
    for(cycle of CYCLES){
      owned={};level=40;autofill(level);settingsOpen=true;showOwned=true;
      checkpoint('testing');
      for(view of ['home','all','build','index','sell','fuse']){
        for(fuseSrc of (view==='fuse'?['cycle','stash']:['stash']))for(buildMode of (view==='build'?['fusions','droids']:['droids'])){
          buildOpen=['mythic'];render();pages.push(get('v-'+view).innerHTML);
        }
      }
      openSheet('SKM-MR');
      pages.push(get('sheet').innerHTML,get('settings').innerHTML);
    }
    return pages;
  });
  const classes=new Set();
  for(const page of samples){
    assert.ok(page.length>0);
    const stack=[];
    for(const [,closing,name,attrs] of page.matchAll(/<(\/?)(\w+)([^>]*)>/g)){
      if(closing)assert.equal(stack.pop(),name);
      else if(!attrs.endsWith('/')&&!['input','img','br','hr'].includes(name))stack.push(name);
    }
    assert.equal(stack.length,0);
    for(const [,list] of page.matchAll(/class="([^"]+)"/g)){
      for(const c of list.split(/\s+/))if(c)classes.add(c);
    }
  }
  for(const cls of classes)assert.ok(css.includes('.'+cls),cls);
});

test('Version, styles and offline files are consistent. Keep other apps’ caches',async()=>{
  const css=html.split('<style>')[1].split('</style>')[0];
  assert.equal(css.split('{').length,css.split('}').length);
  for(const cls of ['mapPlan','planSub','chipline','fhave','mt14'])assert.ok(css.includes('.'+cls));
  const handlers={},deleted=[];
  const env=vm.createContext({
    self:{addEventListener:(e,h)=>handlers[e]=h,clients:{claim(){}}},
    caches:{keys:async()=>['other-app','droid-tracker-v90',previous,version],
      delete:async k=>deleted.push(k)}
  });
  vm.runInContext(read('sw.js'),env);
  const version=vm.runInContext('CACHE',env);
  assert.match(version,/^droid-tracker-v\d+$/);
  const previous='droid-tracker-v'+(+version.match(/\d+$/)[0]-1);
  assert.ok(html.includes('Settings${appVersion'));
  assert.ok(!html.includes('Settings &middot; v'));
  for(const asset of vm.runInContext('ASSETS',env))if(asset!=='./')assert.ok(read(asset).length);
  let done;
  handlers.activate({waitUntil:p=>done=p});
  await done;
  assert.deepEqual(deleted,['droid-tracker-v90',previous]);
});

test('Recovery confirms once and announces success without another dialog',()=>boot()(()=>{
  choose('cycleSel',2);
  choose('lvlSel',1);
  const count=Object.keys(owned).length;
  assert.ok(count>0);
  sellAllOwned();
  assert.equal(Object.keys(owned).length,0);
  let prompts=0;
  confirm=()=>{prompts++;return true};
  alert=()=>assert.fail('Unexpected blocking alert after restoring');
  settingsOpen=true;
  renderSettings();
  get('recoverBtn').onclick();
  assert.equal(prompts,1);
  assert.equal(Object.keys(owned).length,count);
  assert.equal(get('toast').last,'Progress restored. Cycle 2 is open at RB 1.');
  assert.ok(get('toast').classList.contains('on'));
}));

test('Live test mode isolates all progress, including undo and recovery after reload',()=>{
  const regular=new Map([['dt_cycle','2'],['dt_owned_2','{"PIT":"kyellow"}'],['dt_crafted','["PIT|kyellow"]']]);
  const previous=new Map(regular), session=new Map();
  boot(regular,session)(()=>{
    assert.equal(cycle,1);
    assert.equal(crafted.size,0);
    choose('cycleSel',2);assert.equal(owned.PIT,undefined);
    setOwned('R2','stellar');stAdd('R2','gold',2);sellAllOwned();
    get('toast').last.onclick();assert.equal(owned.R2,'stellar');
    sellAllOwned();
  });
  boot(regular,session)(()=>{
    assert.equal(cycle,2);
    assert.ok(applyBackup(store.get('dt_recovery').backup));
    assert.equal(owned.R2,'stellar');assert.equal(stN('R2','gold'),2);
    assert.ok(craftedHas('R2','stellar'));
  });
  assert.deepEqual(regular,previous);
  boot(regular)(()=>{assert.equal(owned.PIT,'kyellow');assert.equal(owned.R2,undefined)});
});

// v95 shipped once without its Settings container: render() threw on start-up, which stopped
// the timers, the Settings panel and the service worker. The vm DOM above makes any element on
// demand, so check the real markup: every element the script looks up must exist in the page
// or be written by one of its templates.
test('Every element the script looks up exists in the page or a template',()=>{
  const body=html.split('<body')[1];
  const script=body.split('<script>')[1].split('</script>')[0];
  const markup=body.replace(/<script>[\s\S]*?<\/script>/g,'');
  const made=new Set([...markup.matchAll(/id="([\w-]+)"/g),...script.matchAll(/id="([\w-]+)"/g)].map(m=>m[1]));
  const wanted=new Set([...script.matchAll(/getElementById\(["']([\w-]+)["']\)/g)].map(m=>m[1]));
  const missing=[...wanted].filter(id=>!made.has(id));
  assert.deepEqual(missing,[]);
  assert.ok(markup.includes('<div id="settings"'));
});

test('The Roadmap shows the highest grade still ahead, counting fusions, and agrees with Build',()=>boot()(()=>{
  cycle=6;level=0;owned={};stash={};
  assert.match(planButton('GONK',1,'default'),/<\/svg>5<\/em><em class="rbTag rbHigh kyb"[^>]*>.*<\/svg>53<\/em>/);
  assert.match(planButton('GROUNDMECH',10,'default'),/<\/svg>53<\/em>/);
  assert.match(planButton('GROUNDMECH',10,'default'),/Highest grade Kyber yellow\+ at RB 53\. Last use at RB 53/);
  assert.doesNotMatch(planButton('R4',3,'default'),/rbHigh/);
  assert.doesNotMatch(planButton('BB',41,'stellar'),/rbHigh/);
  for(cycle of CYCLES)for(const x of buildRows()){
    if(!x.first)continue;
    const high=highestUse(usesAfter(x.n).filter(u=>!u.up));
    assert.equal((x.top||x.first).t,high.tier,x.n);
  }
}));

test('No fusion is ever offered for sale while an ingredient inside it is asked for later, at any grade',()=>boot()(()=>{
  /* Mark, 1 Jan 2027: cycle 3 said sell STRD-3 at RB 42, with MPH due at RB 44. Cards read straight from the chart. */
  const found=[];
  for(cycle of CYCLES){
    const later=(names,lvl)=>rbs().filter(r=>r.level>lvl).flatMap(r=>r.reqs).some(([n])=>names.includes(n));
    for(const f of FUSIONS)for(level=0;level<lastRb(cycle);level++)for(const t of ['default','stellar','kyellow','scourge']){
      owned={[f.out]:t};
      if(later(f.ins,level))assert.ok(usesAfter(f.out).length,`c${cycle} RB ${level} ${f.out} ${t}`);
    }
    level=0;owned={};
    for(const rb of rbs())for(const [n,t] of rb.reqs){
      const f=fusionOf(n);if(!f||later([n],rb.level)||!later(f.ins,rb.level))continue;
      assert.doesNotMatch(planButton(n,rb.level,t),/Last use</);found.push(cycle+':'+rb.level+' '+n);
    }
  }
  assert.equal(found.length,30);assert.ok(found.includes('3:42 STRD-3'));
  cycle=3;level=42;owned={'STRD-3':'stellar'};
  assert.match(planButton('STRD-3',42,'stellar'),/Can cover MPH at RB 44/);
  viewSell();assert.doesNotMatch(get('v-sell').innerHTML,/data-sell="STRD-3"/);
  owned={'STRD-3':'stellar',MPH:'kblue'};assert.equal(usesAfter('STRD-3').length,0);
  owned={'STRD-3':'stellar','AX-L':'kblue'};assert.ok(!usesAfter('STRD-3').some(u=>u.n==='MPH'));
  owned={};assert.match(planButton('STRD-3',42,'stellar'),/No more uses/);
}));

test('A row covered by a held fusion that is needed later says keep the fusion, never sell, in every cycle',()=>boot()(()=>{
  /* Mark, 2 Jan 2027: cycle 3 GUNRUNNER at RB 45 said then sell, with N-UL covering it and due at RB 52. */
  const dialog=get('routeDetail');dialog.showModal=()=>{};dialog.close=()=>{};dialog.querySelector=()=>({});
  let kept=0;
  for(cycle of CYCLES)for(const rb of rbs())for(const [n,t] of rb.reqs)for(const f of FUSE_OF[n]||[]){
    const names=[f,...fusionOf(f).ins];
    const later=rbs().filter(r=>r.level>rb.level).flatMap(r=>r.reqs).some(([x])=>names.includes(x));
    if(!later)continue;
    for(const lower of [null,TIERS[TIERS.indexOf(t)-1]])for(level of [rb.level-1,rb.level]){
      owned={[f]:t};if(lower)owned[n]=lower;
      const html=planButton(n,rb.level,t);
      assert.doesNotMatch(html,/then sell|Sell now|No more uses/,`c${cycle} RB ${rb.level} ${n} via ${f}`);
      if(html.includes('Keep '+f)){kept++;openRoute(n,rb.level);assert.match(dialog.innerHTML,new RegExp('<strong>Keep '+f+' until'))}
    }
  }
  assert.ok(kept>200,String(kept));
  cycle=3;level=43;owned={'N-UL':'kyellow',GUNRUNNER:'beskar','ORB-XL':'kyber','QIK-BIT':'kyellow',GROUNDMECH:'gold',BB:'gold'};
  assert.match(planButton('GUNRUNNER',45,'kpurple'),/Keep N-UL<.*until RB 52/s);
  assert.match(planButton('BB',50,'kyellow'),/Keep N-UL<.*until RB 52/s);
  assert.match(planButton('GROUNDMECH',54,'kyellow'),/Keep QIK-BIT<.*until RB 55/s);
  owned={'STRD-3':'stellar'};
  assert.match(planButton('STRD-3',42,'stellar'),/class="asIn">MPH<\/span>44</);
}));

test('A droid opened from its own upcoming card is never called safe to sell',()=>boot()(()=>{
  const dialog=get('routeDetail');dialog.showModal=()=>{};dialog.close=()=>{};dialog.querySelector=()=>({});
  for(cycle of CYCLES)for(const rb of rbs())for(const [n] of rb.reqs){
    level=rb.level-1;owned={[n]:'rainbow'};openRoute(n,rb.level);
    assert.doesNotMatch(dialog.innerHTML,/Safe to sell now/,n);
  }
}));

test('A droid on its last rebirth reads Last use, never Sell after its own card',()=>boot()(()=>{
  let finals=0;
  for(cycle of CYCLES){
    level=0; owned={};
    for(const rb of rbs()){
      const card=gameCard(rb,'');
      assert.ok(!card.includes('Sell<span class="sellAfter"> after <span>RB </span>'+rb.level+'<'),'RB '+rb.level);
      finals+=(card.match(/>Last use</g)||[]).length;
    }
  }
  assert.ok(finals>300,String(finals));
}));

test('Tapping a kept droid opens its uses and never sells it. Sell it anyway sells and Undo restores',()=>boot()(()=>{
  cycle=6;level=14;autofill(16);
  const dialog=get('routeDetail'),widgets={};
  dialog.showModal=()=>dialog.open=true;dialog.close=()=>dialog.open=false;
  dialog.querySelector=id=>widgets[id]??={};
  const kept=Object.keys(owned).filter(n=>usesAfter(n).length),before=JSON.stringify(owned);
  assert.ok(kept.length>5);
  viewSell();
  for(const n of kept){
    click('[data-uses]',{uses:n});
    assert.equal(JSON.stringify(owned),before,n);
    assert.ok(dialog.open);
    assert.ok(dialog.innerHTML.indexOf('Keep it')<dialog.innerHTML.indexOf('Sell it anyway'));
  }
  const n=kept.at(-1);
  click('[data-sell]',{sell:n});
  assert.equal(owned[n],undefined);assert.ok(!dialog.open);
  get('toast').last.onclick();
  assert.equal(JSON.stringify(owned),JSON.stringify(JSON.parse(before)));
}));

test('Safe droids that stash recipes use are marked, with the recipe names, and selling leaves the stash alone',()=>boot()(()=>{
  cycle=6;level=14;owned={MOUSE:'default',R4:'default'};stash={MOUSE:{default:2}};
  viewSell();
  const row=n=>get('v-sell').innerHTML.split('data-uses="'+n+'"')[1].split('</button>')[0];
  assert.match(row('MOUSE'),/Used in stash recipes/);
  assert.equal(/Used in stash recipes/.test(row('R4')),!!FUSE_OF.R4);
  const dialog=get('routeDetail');dialog.showModal=()=>{};dialog.querySelector=()=>({});
  openRoute('MOUSE','sell');
  for(const f of FUSE_OF.MOUSE)assert.ok(dialog.innerHTML.includes(f),f);
  assert.doesNotMatch(dialog.innerHTML,/Sell it anyway/);
  openRoute('MOUSE',3);assert.doesNotMatch(dialog.innerHTML,/Used in stash recipes/);
  click('[data-sell]',{sell:'MOUSE'});
  assert.equal(stTot('MOUSE'),2);
}));

test('A fusion that costs a later one is amber, names each droid once, and is never called safe',()=>boot()(()=>{
  cycle=6;level=14;autofill(16);
  stash={MOUSE:{default:2,gold:1},ID10:{gold:2,diamond:1},'2BB':{diamond:1},ARG:{gold:1},KX:{beskar:1},R7:{gold:1},
    'BDX EXPLORER':{diamond:1},RIC:{rainbow:1},'A-LT':{gold:2}};
  viewStash();
  const cards=get('v-fuse').innerHTML.split('<div class="rCard ').slice(1);
  assert.equal(cards.length,4);
  let risky=0;
  for(const c of cards){
    const card=c.split('Fused it</button>')[0],warned=card.includes('planwarn');
    assert.equal(card.startsWith('risky'),warned);
    assert.equal(card.includes('Needed later'),warned);
    assert.equal(card.includes('Can fuse'),!warned);
    if(warned)risky++;
  }
  assert.equal(risky,2);
  const axi=fusionPlans().get('AXI-POD').alerts;
  assert.deepEqual(axi,['Save RIC for RIV-3T at RB 43','Save R7 for FUS-3 at RB 50']);
}));

test('The stash shows only qualities held, and names an exact colour without a plus',()=>boot()(()=>{
  stash={'A-LT':{gold:2,kblue:1}};stashHave=true;viewStash();
  const s=get('v-fuse').innerHTML;
  assert.equal((s.match(/class="kCount"/g)||[]).length,2);
  assert.match(s,/GOLD<b>2<\/b>/);assert.match(s,/KY-B<b>1<\/b>/);
  const dialog=get('routeDetail');dialog.showModal=()=>{};dialog.querySelector=()=>({});
  openPicker('A-LT');
  assert.match(dialog.innerHTML,/>Kyber blue</);assert.doesNotMatch(dialog.innerHTML,/Kyber \w+\+/);
  assert.equal((dialog.innerHTML.match(/data-pick=/g)||[]).length,STASH_Q.length);
}));

const tapReq=()=>{
  globalThis.tap=(n,t)=>document.body.click({target:{closest:s=>s==='.req'?{dataset:{k:n+'|'+t}}:null},stopPropagation(){}});
};
test('A second tap on a Roadmap name, or Undo, restores the grade and the Droidex exactly',()=>{
  const run=boot();run(tapReq);
  run(()=>{
    cycle=6;level=0;
    for(const undo of [()=>tap('GROUNDMECH','default'),()=>get('toast').last.onclick()]){
      owned={GROUNDMECH:'kyellow'};crafted=new Set(['GROUNDMECH|kyellow']);
      tap('GROUNDMECH','default');assert.equal(owned.GROUNDMECH,undefined);undo();
      assert.equal(owned.GROUNDMECH,'kyellow');assert.deepEqual([...crafted],['GROUNDMECH|kyellow']);
    }
    owned={GROUNDMECH:'gold'};crafted=new Set(['GROUNDMECH|gold']);
    tap('GROUNDMECH','beskar');assert.ok(craftedHas('GROUNDMECH','beskar'));
    tap('GROUNDMECH','beskar');
    assert.equal(owned.GROUNDMECH,'gold');assert.deepEqual([...crafted],['GROUNDMECH|gold']);
    crafted=new Set(['GROUNDMECH|gold','GROUNDMECH|beskar']);
    tap('GROUNDMECH','beskar');tap('GROUNDMECH','beskar');
    assert.ok(craftedHas('GROUNDMECH','beskar'));
    // Another edit, a different message or the Undo expiring ends it, and the normal rule returns.
    for(const end of [()=>setOwned('PIT','gold'),()=>toast('Other'),hideToast]){
      owned={GROUNDMECH:'gold'};tap('GROUNDMECH','beskar');end();tap('GROUNDMECH','beskar');
      assert.equal(owned.GROUNDMECH,'rainbow');hideToast();
    }
  });
});

test('The chip total covers fusion needs for a held copy, and never prices a copy you do not hold',()=>boot()(()=>{
  cycle=6;level=22;stash={};owned={GROUNDMECH:'beskar'};
  const total=()=>chipBudget(buildRows(),50);
  assert.equal(total().chips,chipCost('GROUNDMECH','epic','beskar','kpurple').chips);
  assert.ok(total().partial);
  const one=total().chips;
  stash={GROUNDMECH:{beskar:1}};assert.equal(total().chips,one);
  stash={GROUNDMECH:{stellar:2}};assert.ok(total().chips<=one);
  stash={};owned={};assert.equal(total().chips,0);
}));

test('An update waits for unsaved edits, and Try again saves them',()=>boot()(()=>{
  const real=localStorage.setItem;let resumed=0;
  localStorage.setItem=()=>{throw Error('quota')};
  setOwned('PIT','gold');assert.ok(store.unsaved.size);
  store.onSaved=()=>resumed++;
  assert.equal(store.retry(),false);assert.equal(resumed,0);
  assert.ok(!get('saveWarning').classList.contains('hide'));
  localStorage.setItem=real;get('saveRetry').onclick();
  assert.equal(store.unsaved.size,0);assert.equal(resumed,1);
  assert.ok(get('saveWarning').classList.contains('hide'));
  assert.equal(JSON.parse(memory.get(ownedKey(cycle))).PIT,'gold');
}));

test('Rebirths 51 to 55 ask for four red Kyber droids on every path, one or two at a time from RB 53',()=>boot()(()=>{
  for(cycle of CYCLES){
    const red=rbs().map(rb=>rb.reqs.filter(r=>r[1]==='kred').length);
    assert.deepEqual(red.slice(50),[0,0,1,1,2]);
    assert.equal(red.slice(0,50).reduce((a,b)=>a+b,0),0);
    assert.deepEqual(rbs().slice(50).map(rb=>rb.cost),['3.5Qi','5.8Qi','9.5Qi','15.5Qi','26Qi']);
  }
}));

test('A save from before red Kyber keeps every droid, and a droid sold as finished at RB 50 is wanted again',()=>{
  const memory=new Map([['dt_cycle','1'],['dt_level_1','50'],
    ['dt_owned_1','{"KX":"kyellow","AX-L":"kyellow","R4":"scourge"}'],['dt_crafted','["KX|kyellow","R4|scourge"]']]);
  boot(memory)(()=>{
    level=50;
    assert.equal(owned.KX,'kyellow');assert.equal(owned.R4,'scourge');
    assert.ok(craftedHas('KX','kyellow')&&craftedHas('R4','scourge')&&!craftedHas('KX','kred'));
    assert.ok(usesAfter('KX').some(u=>u.lvl===55&&u.tier==='kred'));
    assert.ok(!has('KX','kred'));
    setOwned('KX','kred');assert.ok(has('KX','kred')&&has('KX','kyellow'));
    const saved=exportData();assert.equal(readBackup(saved)!=null,true);
    assert.match(saved,/kred/);
  });
});

test('Rebirths 51 to 55 match the chart on every path',()=>boot()(()=>{
  /* Droidex v1.43 guide and SRB Control, which agree on all 90. In the game: RB 52 cycle 5 (Mark), RB 53 to 55 cycle 5 (a player). P, Y and R are minimum colours. */
  const chart={
    1:'Y KL-NK,P KT,Y OPTI-POD/Y RIV-3T,Y ORB-WALKER,Y LO/Y LUG-G,Y AMP WALKER,R LOADLIFTER/Y X-ONK,Y MO-TRAK,R OPTI-STRK/Y AX-L,R RIC,R KX',
    2:'Y SCRP-R,P R6,Y AMP WALKER/Y ARM-CORE,Y SNOW MOUSE,Y GUNRUNNER/Y ORB-XL,Y DRFT-R,R MONO-WLKR/Y FUS-3,Y STRIKE-ORB,R R2/Y RIV-3T,R PZ,R TRI-TEK',
    3:'Y KL-NK,P SEN-TRI,Y CYCLO-GRAV/Y N-UL,Y RIC,Y LEP/Y OPT-AR,Y B2 HEAVY,R TRAK-R/Y RO-TOR,Y GROUNDMECH,R B2 SUPER/Y QIK-BIT,R LOADLIFTER,R DRFT-R',
    4:'Y LOW-MO,P LEP,Y B2 HEAVY/Y AX-L,Y TRI-TEK,Y MO-TRAK/Y HV-EE,Y IG,R MONO-WLKR/Y STRD-3,Y TRAK-R,R B2 SUPER/Y N-UL,R PZ,R RIC-1200',
    5:'Y SRV-O,P HAUL-R,Y CYCLENS/Y X-ONK,Y STRIKE-ORB,Y TRI-TEK/Y BI-BIT,Y UTIL-TEC,R B2 HEAVY/Y MO-TRO,Y MO-TRAK,R IG/Y SKM-MR,R TDA,R PROTO-ROLLER',
    6:'Y LUG-G,P BB,Y AMP WALKER/Y AXI-POD,Y STRIKE-ORB,Y MO-TRAK/Y SCRP-R,Y CYCLENS,R MECHA-DROID/Y ORB-XL,Y TRAK-R,R IG/Y RO-TOR,R PZ,R MONO-WLKR'};
  const colour={kpurple:'P',kyellow:'Y',kred:'R'};
  for(const c of CYCLES)assert.equal(DATA[c].rebirths.slice(50)
    .map(rb=>rb.reqs.map(([n,t])=>colour[t]+' '+n).join(',')).join('/'),chart[c],'cycle '+c);
}));

test('Rebirths 51 to 55 carry no provisional marks',()=>{
  assert.doesNotMatch(html,/provisional|pre-release/i);
  boot()(()=>{
  cycle=5;owned={};level=51;
  viewHome();viewAll();view='build';viewBuild();buildLvlSel();
  for(const id of ['v-home','v-all','v-build','lvlSel'])assert.doesNotMatch(get(id).innerHTML,/5[1-5]\?/,id);
  assert.match(gameCard(rbs()[51],''),/> Next<|Next<\/span>/);
  });
});

test('A red fusion covers its red ingredient, while yellow or Scourge does not',()=>boot()(()=>{
  cycle=5;level=53;
  for(const [q,covers] of [['kred',true],['kyellow',false],['scourge',false]]){
    owned={'RIV-3T':q};
    assert.equal(has('IG','kred'),covers,q);
    /* Short of red it is still kept, because it can become red. */
    assert.equal(!usesAfter('RIV-3T').find(u=>u.n==='IG'&&u.lvl===54).up,covers,q);
  }
  owned={IG:'scourge'};assert.ok(!has('IG','kred')&&!has('IG','kyellow'));
  owned={IG:'kred'};for(const t of ['kyber','kblue','kpurple','kyellow'])assert.ok(has('IG',t));
  /* A red step has no known price, so the total says at least and never invents one. */
  owned={IG:'stellar'};assert.ok(chipBudget(buildRows(),55).partial);
  assert.equal(chipBudget(buildRows(),55).chips,CHIP.mythic[6]);
}));
