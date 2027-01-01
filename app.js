'use strict';
const $=i=>document.getElementById(i);
const DECKS=[{k:'블루',a:1,z:182,c:'#2f6fdb',t:'#fff'},{k:'그린',a:183,z:330,c:'#14804a',t:'#fff'},{k:'라임',a:331,z:406,c:'#a8d63f',t:'#2b2459'},{k:'옐로',a:407,z:999,c:'#ffcf33',t:'#2b2459'}];
const deckOf=n=>DECKS.find(d=>n>=d.a&&n<=d.z);
/* 엄마 테스트 모드: 학습 기록은 임시로만 두고, 끄거나 앱을 다시 켜면 버려요 */
let trial=null;const KEEP=['check','flags'];
const save=(k,v)=>{const s=JSON.stringify(v);if(trial&&!KEEP.includes(k))trial.set(k,s);else localStorage.setItem('cardplay.'+k,s)};
const load=(k,d)=>{try{const v=JSON.parse(trial&&trial.has(k)?trial.get(k):localStorage.getItem('cardplay.'+k));return v===null?d:v}catch{return d}};
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const dayKey=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')};

/* ---- 저장소 ---- */
let db,meta=new Map();
const openDb=()=>new Promise((ok,no)=>{const r=indexedDB.open('uri-cardplay',1);r.onupgradeneeded=()=>{r.result.createObjectStore('meta',{keyPath:'n'});r.result.createObjectStore('data',{keyPath:'n'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const ask=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const done=t=>new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onabort=t.onerror=()=>no(t.error||new Error('저장 실패'))});
const getData=n=>ask(db.transaction('data').objectStore('data').get(n));
async function loadMeta(){meta=new Map((await ask(db.transaction('meta').objectStore('meta').getAll())).map(m=>[m.n,m]))}

async function addPack(file,tick){
  const h=await file.slice(0,12).arrayBuffer();
  if(h.byteLength<12||new TextDecoder().decode(h.slice(0,8))!=='CARDPK01')throw new Error('카드 묶음 파일이 아니에요');
  const len=new DataView(h).getUint32(8,true),base=12+len;
  const {cards}=JSON.parse(await file.slice(12,base).text());
  const last=cards[cards.length-1],end=last.s.length?last.s[last.s.length-1]:last.i;
  if(file.size<base+end[0]+end[1])throw new Error('파일이 끝까지 복사되지 않았어요');
  for(let i=0;i<cards.length;i+=8){
    const g=cards.slice(i,i+8),e=g[g.length-1],le=e.s.length?e.s[e.s.length-1]:e.i,o=g[0].i[0];
    const buf=await file.slice(base+o,base+le[0]+le[1]).arrayBuffer();
    const cut=([a,l])=>buf.slice(a-o,a-o+l);
    const t=db.transaction(['meta','data'],'readwrite'),w=done(t);
    for(const c of g){t.objectStore('meta').put({n:c.n,l:c.l,w:c.w,b:c.b,c:c.s.length,v:c.v||0});t.objectStore('data').put({n:c.n,i:cut(c.i),s:c.s.map(cut)})}
    await w;tick(Math.min(i+8,cards.length),cards.length);
  }
  return cards.length;
}

/* ---- 소리 ---- */
const au=new Audio();let auUrl='',seq=0,stopWait=null;
function hush(){seq++;au.pause();if(stopWait){stopWait();stopWait=null}}
function play(src){
  hush();const my=seq;
  if(auUrl)URL.revokeObjectURL(auUrl);
  auUrl=URL.createObjectURL(src instanceof Blob?src:new Blob([src],{type:'audio/mpeg'}));
  au.src=auUrl;
  return new Promise(ok=>{const f=()=>{au.onended=au.onerror=null;if(stopWait===f)stopWait=null;ok(my===seq)};stopWait=f;au.onended=au.onerror=f;const p=au.play();if(p)p.catch(f)});
}

/* ---- 학습 이력: 이 기기 안에만 남아요 ---- */
function note(kind,n){
  const g=load('log',{}),k=dayKey(),d=g[k]||(g[k]={v:[],r:0,ok:0,no:0,q:0});
  if(kind==='v'){if(!d.v.includes(n))d.v.push(n)}else d[kind]=(d[kind]||0)+1;
  save('log',g);
  if(kind==='xo'||kind==='xn')kind=kind==='xo'?'ok':'no';
  if(n&&['v','r','ok','no'].includes(kind)){const s=load('stat',{}),c=s[n]||(s[n]={v:0,r:0,ok:0,no:0});c[kind]++;save('stat',s)}
}
function history(){
  const g=load('log',{}),s=load('stat',{}),met=new Set(load('met',[])),st=load('stamps',[]),box=$('hist');box.innerHTML='';
  const days=[...new Set([...Object.keys(g),...st])].sort((a,b)=>new Date(b.replace(/-/g,'/'))-new Date(a.replace(/-/g,'/')));
  const sum=k=>Object.values(g).reduce((a,d)=>a+(d[k]||0),0),ok=sum('ok'),all=ok+sum('no'),xo=sum('xo'),xa=xo+sum('xn');
  box.append(el('div','nums',[['만난 카드',`${[...met].filter(n=>meta.has(n)).length} / ${meta.size}장`],['듣고 찾기',all?`${ok} / ${all}문제`:'아직 없어요'],['맞아! 아니야!',xa?`${xo} / ${xa}문제`:'아직 없어요'],['퀴즈쇼 대답',sum('s')+'번'],['따라 말하기',sum('r')+'번'],['모은 도장',st.length+'개']].map(([a,b])=>`<div>${a}<b>${b}</b></div>`).join('')));
  box.append(el('h4','','날짜별'));
  if(!days.length)box.append(el('p','','아직 기록이 없어요.'));
  else{const w=el('div','scroll'),t=el('table');t.innerHTML='<tr><th>날짜</th><th>본 카드</th><th>오늘의 카드</th><th>듣고 찾기</th><th>맞아! 아니야!</th><th>퀴즈쇼</th><th>따라 말하기</th></tr>'+days.slice(0,30).map(k=>{const d=g[k]||{v:[],r:0,ok:0,no:0,q:0},[,m,x]=k.split('-');return `<tr><td>${m}월 ${x}일</td><td>${g[k]?d.v.length+'장':'-'}</td><td>${st.includes(k)?'다 했어요':'-'}</td><td>${d.ok+d.no?`${d.ok} / ${d.ok+d.no}`:'-'}</td><td>${(d.xo||0)+(d.xn||0)?`${d.xo||0} / ${(d.xo||0)+(d.xn||0)}`:'-'}</td><td>${d.s?d.s+'번':'-'}</td><td>${d.r?d.r+'번':'-'}</td></tr>`}).join('');w.append(t);box.append(w)}
  box.append(el('h4','','다시 보면 좋은 카드'));
  const hard=Object.entries(s).filter(([n,c])=>c.no&&meta.has(+n)).sort((a,b)=>b[1].no-a[1].no||a[1].ok-b[1].ok).slice(0,12);
  if(!hard.length)box.append(el('p','','놀이에서 틀린 카드가 여기에 모여요.'));
  else{const w=el('div','hard');for(const [n,c] of hard){const b=el('div');b.textContent=`${n}번 ${meta.get(+n).w}`;b.append(el('small','',`틀림 ${c.no}번, 맞힘 ${c.ok}번`));w.append(b)}box.append(w)}
  box.append(el('h4','','단계별로 만난 카드'));
  const by={};for(const m of meta.values()){const x=by[m.l]||(by[m.l]={a:0,m:0,c:deckOf(m.n)});x.a++;if(met.has(m.n))x.m++}
  const w=el('div','bars');for(const l of Object.keys(by).map(Number).sort((a,b)=>a-b)){const x=by[l],r=el('div','',`<span>${x.c.k} ${l>12?'졸업':l+'단계'}</span><i><u style="width:${x.m/x.a*100}%;background:${x.c.c}"></u></i><span>${x.m} / ${x.a}</span>`);w.append(r)}box.append(w);
}

/* ---- 처음 화면 ---- */
let page='home',deck=null;
function el(tag,cls,html){const e=document.createElement(tag);if(cls)e.className=cls;if(html!==undefined)e.innerHTML=html;return e}
function todayState(){
  let t=load('today',null);
  if(!t||t.d!==dayKey()||t.list.some(n=>!meta.has(n))||!t.list.length){
    const met=new Set(load('met',[])),all=[...meta.keys()].sort((a,b)=>a-b);
    let list=all.filter(n=>!met.has(n)).slice(0,10);
    if(list.length<10)list=list.concat(shuffle(all.filter(n=>!list.includes(n))).slice(0,10-list.length));
    t={d:dayKey(),list,seen:[],ok:false};save('today',t);
  }
  return t;
}
function home(){
  page='home';deck=null;$('back').hidden=true;$('title').textContent='우리집 카드놀이';
  const m=$('main');m.innerHTML='';
  if(!meta.size){m.append(el('div','note','아직 담긴 카드가 없어요.<br>오른쪽 위 <b>부모</b> 버튼을 꾹 눌러 카드를 담아 주세요.'));return}
  const t=todayState(),b=el('button','today',`<span style="flex:1"><b>${t.ok?'오늘 카드를 다 봤어요!':'오늘의 카드 '+t.list.length+'장'}</b><span class="beads">${t.list.map(n=>`<i class="${t.seen.includes(n)?'on':''}"></i>`).join('')}</span></span>`);
  const s=$('pop').querySelector('svg').cloneNode(true);if(!t.ok)s.style.opacity=.3;b.append(s);
  b.onclick=()=>{const i=t.list.findIndex(n=>!t.seen.includes(n));startCards(t.list,Math.max(i,0),true)};m.append(b);
  const g=el('div','decks');
  for(const d of DECKS){const c=[...meta.keys()].filter(n=>deckOf(n)===d).length,x=el('button','deck',`${d.k}<small>${c?c+'장':'아직 없어요'}</small>`);x.style.setProperty('--c',d.c);x.style.setProperty('--t',d.t);x.disabled=!c;x.onclick=()=>levels(d);g.append(x)}
  m.append(g);
}
const quizable=m=>m.b.length&&m.c&&m.w&&m.b.every(b=>b[3]<=48);
function levels(d){
  page='levels';deck=d;$('back').hidden=false;$('title').textContent=d.k+' 카드';
  const m=$('main');m.innerHTML='';const g=el('div','lvs'),by=new Map(),ox=el('button','today','<span style="flex:1"><b>맞아! 아니야!</b>질문을 듣고 O나 X를 눌러요</span><i class="o">O</i><i class="x">X</i>');
  ox.disabled=!oxList(d).length;ox.onclick=()=>startOx(d);m.append(ox);
  for(const c of [...meta.values()].filter(c=>deckOf(c.n)===d).sort((a,b)=>a.n-b.n)){if(!by.has(c.l))by.set(c.l,[]);by.get(c.l).push(c)}
  for(const [l,cs] of by){
    const x=el('div','lvb',`<h2>${l>12?'졸업 카드':l+'단계'}</h2><p>${cs.length}장</p>`),w=el('div','two');
    const a=el('button','lv','카드 보기'),q=el('button','lv q','듣고 찾기');a.style.setProperty('--c',d.c);a.style.setProperty('--t',d.t);
    a.onclick=()=>startCards(cs.map(c=>c.n),load('at',{})[l]||0,false,l);
    q.disabled=cs.filter(quizable).length<4;q.onclick=()=>startQuiz(cs.filter(quizable));
    const z=el('button','lv s','퀴즈쇼'),zs=showList(cs);z.disabled=!zs.length;z.onclick=()=>startShow(zs);w.append(a,q,z);x.append(w);g.append(x);
  }
  m.append(g);window.scrollTo(0,0);
}
$('back').onclick=home;

/* ---- 카드 보기 ---- */
let mode='view',list=[],at=0,isToday=false,level=null,cur=null,si=0,heard=0,picUrl='',busy=0;
function openStage(md){mode=md;$('stage').classList.add('on');$('view').style.display=md==='view'?'contents':'none';$('quiz').hidden=md!=='quiz';$('talk').hidden=md!=='talk';$('flag').hidden=md!=='view'||!load('check',false)}
function startCards(l,i,today,lv){list=l;isToday=today;level=lv||null;openStage('view');show(Math.min(i,l.length-1))}
async function show(i){
  stopRec(true);hush();$('again').hidden=true;$('msg').textContent='';mine=null;
  at=i;const n=list[i],my=++busy,d=await getData(n);if(my!==busy||!d)return;
  cur=d;si=0;heard=0;$('stage').style.setProperty('--deck',isToday?'#5b45c9':deckOf(n).c);
  if(picUrl)URL.revokeObjectURL(picUrl);picUrl=URL.createObjectURL(new Blob([d.i],{type:'image/jpeg'}));
  $('pic').src=picUrl;$('pic').alt=meta.get(n).w||'이야기 카드';
  $('pos').textContent=`${isToday?'오늘의 카드':deckOf(n).k+' '+(meta.get(n).l>12?'졸업 카드':meta.get(n).l+'단계')}  ${i+1} / ${list.length}`;$('prev').disabled=i===0;$('next').disabled=i===list.length-1&&!isToday;
  $('dots').innerHTML=d.s.map(()=>'<i></i>').join('');flagLook();
  if(level){const a=load('at',{});a[level]=i;save('at',a)}
  if(isToday){const t=todayState();if(!t.seen.includes(n)){t.seen.push(n);save('today',t)}}
  const met=load('met',[]);if(!met.includes(n)){met.push(n);save('met',met)}
  note('v',n);
  sound();
}
async function sound(){
  if(!cur||!cur.s.length||recorder)return;
  const k=si;heard=k;si=(si+1)%cur.s.length;[...$('dots').children].forEach((x,j)=>x.classList.toggle('on',j===k));
  $('card').classList.add('say');const p=play(cur.s[k]),my=seq;await p;if(my===seq)$('card').classList.remove('say');
}
function step(d){
  const i=at+d;if(i<0)return;
  if(i>=list.length){if(isToday)finishToday();return}
  show(i);
}
function finishToday(){
  hush();const t=todayState();
  if(t.list.every(n=>t.seen.includes(n))&&!t.ok){t.ok=true;save('today',t);const s=load('stamps',[]);if(!s.includes(t.d)){s.push(t.d);save('stamps',s)}}
  pop(`오늘 카드 끝! 도장 ${load('stamps',[]).length}개 모았어요`,quit);
}
let swiped=false,sx=null;
$('stage').addEventListener('pointerdown',e=>{sx=mode==='view'&&!e.target.closest('.foot,header,.arr')?e.clientX:null;swiped=false});
$('stage').addEventListener('pointerup',e=>{if(sx===null)return;const d=e.clientX-sx;sx=null;if(Math.abs(d)>60){swiped=true;setTimeout(()=>swiped=false,60);step(d<0?1:-1)}});
$('card').style.touchAction='pan-y';
$('card').onclick=()=>{if(!swiped)sound()};
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
/* 화면이 바뀐 직후의 연속 터치가 뒤 화면 버튼을 누르지 않게 */
let calm=0;$('main').addEventListener('click',e=>{if(Date.now()<calm){e.stopPropagation();e.preventDefault()}},true);
function quit(){calm=Date.now()+700;busy++;stopRec(true);hush();cur=null;quizOn=0;$('stage').classList.remove('on');deck?levels(deck):home()}
/* 오늘의 카드는 실수로 닫히지 않게 두 번 눌러야 끝나요 */
let quitT=0;
const quitLook=on=>{clearTimeout(quitT);quitT=0;$('quit').textContent=on?'한 번 더 누르면 끝나요':'← 그만하기'};
$('quit').onclick=()=>{if(isToday&&mode==='view'&&!quitT){quitLook(true);quitT=setTimeout(()=>quitLook(false),3000);return}quitLook(false);quit()};
let popThen=null;
function pop(t,f){$('popt').textContent=t;popThen=f;$('pop').classList.add('on')}
$('popb').onclick=()=>{$('pop').classList.remove('on');const f=popThen;popThen=null;if(f)f()};

/* ---- 따라 말하기: 녹음은 메모리에만 두고 카드를 넘기면 버려요 ---- */
let recorder=null,stream=null,mine=null,recT=0,asking=false;
/* 녹음 시간: 카드 소리(192kbps)의 2배 + 8초, 최소 15초, 최대 60초 */
const recSec=b=>Math.min(60,Math.max(15,Math.round((b?b.byteLength/24000:0)*2+8)));
function micLook(on){$('mic').classList.toggle('rec',on);$('mict').textContent=on?'다 말했어요':'따라 말하기'}
function stopRec(drop){if(recorder){recorder.drop=drop;clearTimeout(recT);if(recorder.state!=='inactive')recorder.stop()}}
$('mic').onclick=async()=>{
  if(recorder){stopRec(false);return}
  if(asking||!cur)return;
  hush();$('card').classList.remove('say');$('again').hidden=true;const card=cur;
  if(!navigator.mediaDevices||!window.MediaRecorder){$('msg').textContent='이 기기에서는 녹음이 안 돼요';return}
  asking=true;let s;
  try{s=await navigator.mediaDevices.getUserMedia({audio:true})}catch{$('msg').textContent='마이크를 허용해 주세요';return}finally{asking=false}
  if(cur!==card){s.getTracks().forEach(t=>t.stop());return}
  stream=s;const type=['audio/mp4','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t)),r=new MediaRecorder(s,type?{mimeType:type}:undefined),parts=[];
  recorder=r;r.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
  r.onstop=async()=>{
    s.getTracks().forEach(t=>t.stop());recorder=null;micLook(false);
    if(r.drop||cur!==card)return;
    if(!parts.length){$('msg').textContent='다시 한번 말해 볼까요?';return}
    mine=new Blob(parts,{type:r.mimeType||type||'audio/mp4'});$('again').hidden=false;note('r',card.n);compare(card);
  };
  r.start();micLook(true);$('msg').textContent='말해 보세요!';recT=setTimeout(()=>stopRec(false),recSec(card.s[heard])*1000);
};
async function compare(card){
  const b=mine;if(!b)return;
  if(card.s.length){$('msg').textContent='카드 소리';if(!await play(card.s[heard])||cur!==card)return}
  $('msg').textContent='내 목소리';if(!await play(b)||cur!==card)return;
  $('msg').textContent='⭐ 잘 말했어요!';
}
$('again').onclick=()=>{if(cur&&!recorder)compare(cur)};

/* ---- 듣고 찾기 ---- */
let first=0,tried=false,quizOn=0,qs=[],qi=0,ans=null,ansData=null,locked=false,pool=[];
function startQuiz(cs){pool=cs;qs=shuffle(cs).slice(0,8);qi=0;first=0;quizOn=Date.now();openStage('quiz');$('stage').style.setProperty('--deck',deck.c);nextQ()}
const tok=m=>m.w.split(' ').map(w=>w.replace(/(ies|es|s)$/,''));
async function drawCard(cv,m,d,hide){
  const im=new Image(),u=URL.createObjectURL(new Blob([d.i],{type:'image/jpeg'}));im.src=u;await im.decode();
  cv.width=im.naturalWidth;cv.height=im.naturalHeight;const x=cv.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);URL.revokeObjectURL(u);
  if(hide){const p=x.getImageData(20,8,1,1).data;x.fillStyle=`rgb(${p[0]},${p[1]},${p[2]})`;for(const b of m.b)x.fillRect(b[0]-7,b[1]-9,b[2]+14,b[3]+20)}
}
async function nextQ(){
  const my=quizOn;if(!my)return;
  if(qi>=qs.length){hush();note('q');const right=first;pop(`${qs.length}개를 모두 찾았어요! 한 번에 맞힌 건 ${right}개`,quit);return}
  tried=false;ans=qs[qi];const used=new Set(tok(ans)),o=[ans];
  for(const c of shuffle(pool)){if(o.length>3)break;if(tok(c).some(w=>used.has(w)))continue;tok(c).forEach(w=>used.add(w));o.push(c)}
  $('pos').textContent=`${qi+1} / ${qs.length}`;const box=$('opts');box.innerHTML='';locked=true;
  const mix=shuffle(o),ds=await Promise.all(mix.map(c=>getData(c.n)));if(my!==quizOn)return;
  for(let i=0;i<mix.length;i++){
    const m=mix[i],d=ds[i],b=el('button','opt'),cv=document.createElement('canvas');b.append(cv);b.setAttribute('aria-label',(i+1)+'번 그림');b.dataset.n=m.n;
    await drawCard(cv,m,d,true);if(my!==quizOn)return;box.append(b);if(m===ans)ansData=d;
    b.onclick=async()=>{
      if(locked)return;
      if(!tried){tried=true;note(m===ans?'ok':'no',ans.n);if(m===ans)first++}
      if(m===ans){locked=true;b.classList.add('yes');await drawCard(cv,m,d,false);await play(d.s[0]);if(my!==quizOn)return;await new Promise(r=>setTimeout(r,500));if(my!==quizOn)return;qi++;nextQ()}
      else{b.classList.add('no');b.disabled=true;await drawCard(cv,m,d,false);if(await play(d.s[0])&&my===quizOn&&!locked)play(ansData.s[0])}
    };
  }
  locked=false;play(ansData.s[0]);
}
$('hear').onclick=()=>{if(ansData&&!locked)play(ansData.s[0])};

/* ---- 질문 놀이: 질문 뒤에서 소리를 멈추고, 대답한 다음 이어서 들려줘요 ---- */
const asks=(cs,f)=>cs.flatMap(m=>((m.v&&QN[m.n])||QA[m.n]||[]).filter(a=>a[0]<m.c&&f(a)).map(a=>({m,a})));
const onePer=(l,n,used=new Set())=>{const o=[];for(const x of shuffle(l)){if(o.length>=n)break;if(used.has(x.m.n))continue;used.add(x.m.n);o.push(x)}return o};
const showList=cs=>asks(cs,()=>true);
const oxList=d=>asks([...meta.values()].filter(m=>deckOf(m.n)===d),a=>a[3]);
let tq=[],ti=0,isOx=false,tcur=null,tdata=null,tst='',tright=0;
function startTalk(l,ox){tq=l;ti=0;tright=0;isOx=ox;isToday=false;quizOn=Date.now()+Math.random();openStage('talk');$('stage').style.setProperty('--deck',deck.c);$('stars').innerHTML=l.map(()=>'<i></i>').join('');nextTalk()}
const startShow=zs=>startTalk(onePer(zs,8),false);
/* O와 X가 반반 나오게: 모자라면 다른 색 카드에서 빌려와요 */
function startOx(d){
  const mineL=oxList(d),rest=asks([...meta.values()].filter(m=>deckOf(m.n)!==d),a=>a[3]),used=new Set(),o=[];
  for(const k of [1,2]){const a=onePer(mineL.filter(x=>x.a[3]===k),4,used);o.push(...a,...onePer(rest.filter(x=>x.a[3]===k),4-a.length,used))}
  startTalk(shuffle(o),true);
}
async function playTo(src,end){
  const p=play(src),my=seq;let id;
  const hit=new Promise(ok=>{id=setInterval(()=>{if(my!==seq)ok(false);else if(au.currentTime>=end){au.pause();ok(true)}},25)});
  const r=await Promise.race([p,hit]);clearInterval(id);return r&&my===seq;
}
function playFrom(t){
  hush();const my=seq;au.currentTime=t;
  return new Promise(ok=>{const f=()=>{au.onended=au.onerror=null;if(stopWait===f)stopWait=null;ok(my===seq)};stopWait=f;au.onended=au.onerror=f;const p=au.play();if(p)p.catch(f)});
}
function talkLook(s){
  tst=s;$('ox').hidden=!isOx;$('tell').hidden=isOx||s==='done';$('tnext').hidden=s!=='done';
  $('tell').disabled=s!=='wait';for(const b of [$('oyes'),$('ono')])b.disabled=s!=='wait';
  $('trep').disabled=s==='tell';
}
async function nextTalk(){
  const my=quizOn;if(!my)return;
  if(ti>=tq.length){hush();pop(isOx?`${tq.length}문제 끝! ${tright}개를 맞혔어요`:`퀴즈쇼 끝! 별 ${tright}개를 모았어요`,quit);return}
  tcur=tq[ti];tdata=null;talkLook('ask');$('oyes').className=$('ono').className='';$('tmsg').textContent='잘 들어 보세요';
  $('pos').textContent=`${isOx?'맞아! 아니야!':'퀴즈쇼'}  ${ti+1} / ${tq.length}`;
  const d=await getData(tcur.m.n);if(my!==quizOn||!d)return;
  await drawCard($('tcv'),tcur.m,d,true);if(my!==quizOn)return;
  tdata=d;note('v',tcur.m.n);askIt();
}
async function askIt(){
  if(!tdata||tst==='tell')return;const my=quizOn,q=tcur,again=tst==='done';
  if(!again){talkLook('ask');$('tmsg').textContent='잘 들어 보세요'}
  await playTo(tdata.s[q.a[0]],q.a[1]);
  if(my!==quizOn||q!==tcur||again||tst!=='ask')return;
  talkLook('wait');$('tmsg').textContent=isOx?'맞을까요, 아닐까요?':'말로 대답해 보세요!';
}
async function tellIt(pick){
  if(tst!=='wait'||!tdata)return;const my=quizOn,q=tcur;talkLook('tell');
  const good=!isOx||pick===q.a[3];
  if(isOx){note(good?'xo':'xn',q.m.n);$(q.a[3]===1?'oyes':'ono').className='yes';if(!good)$(pick===1?'oyes':'ono').className='no'}else note('s',q.m.n);
  if(good){tright++;$('stars').children[ti].className='on'}
  $('tmsg').textContent=isOx?(good?'⭐ 맞았어요!':'대답을 들어 볼까요?'):'카드의 대답이에요';
  const p=playFrom(q.a[2]);await drawCard($('tcv'),q.m,tdata,false);await p;
  if(my!==quizOn||q!==tcur)return;
  talkLook('done');if(!isOx)$('tmsg').textContent='⭐ 잘 대답했어요!';
}
$('tell').onclick=$('tcard').onclick=()=>{if(isOx||tst==='done'){if(tst!=='tell'&&tst!=='ask')askIt();return}tellIt(0)};
$('oyes').onclick=()=>tellIt(1);$('ono').onclick=()=>tellIt(2);
$('trep').onclick=()=>{if(tst!=='ask')askIt()};
$('tnext').onclick=()=>{if(tst!=='done')return;tst='';ti++;nextTalk()};

/* ---- 부모 ---- */
let gt=0,gate=null;
const hold=$('hold');
hold.addEventListener('pointerdown',()=>{hold.classList.add('go');gt=setTimeout(()=>{hold.classList.remove('go');openGate()},1500)});
for(const e of ['pointerup','pointerleave','pointercancel'])hold.addEventListener(e,()=>{clearTimeout(gt);hold.classList.remove('go')});
hold.addEventListener('contextmenu',e=>e.preventDefault());
function openGate(){const a=3+Math.random()*7|0,b=3+Math.random()*7|0;gate={a,b,v:''};gateLook();$('gate').classList.add('on')}
const gateLook=()=>$('q').textContent=`${gate.a} × ${gate.b} = ${gate.v||'?'}`;
for(const k of ['1','2','3','4','5','6','7','8','9','지움','0','확인']){const b=el('button',k==='확인'?'ok':'',k);b.onclick=()=>{
  if(k==='지움')gate.v='';else if(k==='확인'){if(+gate.v===gate.a*gate.b){$('gate').classList.remove('on');sheet();return}openGate();return}else if(gate.v.length<3)gate.v+=k;gateLook()};$('keys').append(b)}
$('gout').onclick=()=>$('gate').classList.remove('on');
async function sheet(){
  $('sheet').classList.add('on');
  let t=DECKS.map(d=>`${d.k} ${[...meta.keys()].filter(n=>deckOf(n)===d).length}장`).join(' · ');
  if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();t+=`<br>쓰는 공간 약 ${Math.round((e.usage||0)/1048576)}MB`}
  $('info').innerHTML=t;$('wipe').hidden=!meta.size;$('wipe').textContent='카드 모두 지우기';wipeSure=false;
  $('chk').textContent=load('check',false)?'켜짐 (누르면 꺼요)':'꺼짐 (누르면 켜요)';
  $('try').textContent=trial?'켜짐 (누르면 꺼요)':'꺼짐 (누르면 켜요)';
  history();
  const f=load('flags',[]).sort((a,b)=>a-b);$('flags').textContent=f.length?'표시한 카드: '+f.map(n=>n+'번').join(', '):'표시한 카드가 없어요.';$('fclr').hidden=!f.length;
}
$('shut').onclick=()=>{if(adding)return;$('sheet').classList.remove('on');deck?levels(deck):home()};
$('chk').onclick=()=>{save('check',!load('check',false));sheet()};
$('try').onclick=()=>{trial=trial?null:new Map();$('trial').hidden=!trial;sheet()};
$('fclr').onclick=()=>{save('flags',[]);sheet()};
let wipeSure=false,adding=false;
$('wipe').onclick=async()=>{
  if(adding)return;
  if(!wipeSure){wipeSure=true;$('wipe').textContent='정말 지울까요? 한 번 더 누르면 지워져요';return}
  const t=db.transaction(['meta','data'],'readwrite'),w=done(t);t.objectStore('meta').clear();t.objectStore('data').clear();await w;await loadMeta();deck=null;sheet();
};
function flagLook(){const on=load('flags',[]).includes(list[at]);$('flag').textContent=on?'표시했어요 ✓':'소리가 이상해요'}
$('flag').onclick=()=>{const f=load('flags',[]),n=list[at],i=f.indexOf(n);i<0?f.push(n):f.splice(i,1);save('flags',f);flagLook()};
$('add').onclick=()=>{if(!adding)$('file').click()};
$('file').onchange=async()=>{
  const fs=[...$('file').files];$('file').value='';if(!fs.length)return;
  adding=true;const p=$('prog');let sum=0;const err=[];
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  for(let i=0;i<fs.length;i++){
    p.innerHTML='<p></p><progress max="100" value="0"></progress>';p.firstChild.textContent=`${i+1} / ${fs.length} 파일 담는 중`;
    try{sum+=await addPack(fs[i],(a,b)=>p.lastChild.value=a/b*100)}catch(e){err.push(`${fs[i].name}: ${e.name==='QuotaExceededError'?'저장 공간이 부족해요':e.message}`)}
  }
  adding=false;await loadMeta();p.innerHTML='<p></p>';p.firstChild.textContent=(sum?`${sum}장을 담았어요. `:'')+err.join(' / ');sheet();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopRec(true);hush()}});
(async()=>{try{db=await openDb();await loadMeta();home()}catch{$('main').innerHTML='<div class="note">저장소를 열 수 없어요. 사파리의 개인정보 보호 모드를 꺼 주세요.</div>'}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{})})();
