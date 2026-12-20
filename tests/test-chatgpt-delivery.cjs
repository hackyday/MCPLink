// SPDX-License-Identifier: GPL-3.0-or-later
// node tests/test-chatgpt-delivery.cjs  (set CHROMIUM to a local Chrome/Edge binary if needed).
// Real extension scripts + Start action on a loopback fixture. No user profile, real bridge or AI.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process'), http = require('node:http');
const root = path.resolve(__dirname, '..', 'zeroscript-extension');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const entries = manifest.content_scripts.filter(e => e.matches.includes('https://chatgpt.com/*'));
const files = new Set(entries.flatMap(e => [...e.js, ...(e.css || [])]));
const css = entries.flatMap(e => e.css || []).map(f => '<link rel=stylesheet href="/'+f+'">').join('');
const js = entries.flatMap(e => e.js).map(f => '<script src="/'+f+'"></script>').join('');
const browser = process.env.CHROMIUM || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const cases = ['normal','slow','square','draft','clear','remount','busy','disabled','unrelated','partial','control','long','hydrating','textinput','pending','attachment','delayedControl','routeChange','nested','sendIcon','cancel','oversize','newThread','foldedFull','dataRole','decorated','collapsed','partialTurn','collapsedNoReply','separateLines','renderedMarkdown','middleOmitted','splitMarkers','assistantOnly','buttonCopy','forgedTail','splitPair','wrongOrder','stalePair','normalTool','receiptProbe','routeRemount','richCatalog','richSpace','richMiddle','richTruncated','richWrongHref','richUserEdit','catalogFold','catalogMeta','catalogGeneric','catalogForged','catalogWrongUser','catalogAnotherUser','catalogAssistantOnly','catalogBadTail','catalogDualRole','catalogRemoved','catalogMissing','catalogReordered','catalogCanonical','catalogTwinID','catalogOtherID','catalogReplaced','catalogNoEcho','catalogVisibleOther','catalogVisibleGeneric'];
if(process.argv.length>2){const subset=process.argv.slice(2);if(subset.some(c=>!cases.includes(c)))throw Error('Unknown case');cases.splice(0,cases.length,...subset);}
function setup(kind) {
  const root = document.querySelector('form');
  const q = sel => document.querySelector(sel);
  let input = q('#prompt-textarea');
  if (kind==='textinput') {
    const next=document.createElement('textarea');
    next.id='prompt-textarea'; input.replaceWith(next);input=next;
  }
  const submit = q('#composer-submit-button');
  const state = window.result = {kind, submits:0, wrong:0, ack:0, replies:0, changes:0, errors:[]};
  addEventListener('error', e => state.errors.push(e.message));
  addEventListener('unhandledrejection', e => state.errors.push(String(e.reason?.message || e.reason)));
  const api = {ok:true,connected:true,studio:true,mcpAlive:true,tools:1,servers:[{id:'roblox',alive:true,tools:1}]};
  const isCatalog=kind.startsWith('catalog');
  const tools = (kind==='long'||kind.startsWith('rich')||isCatalog) ? Array.from({length:45},(_,i)=>({
    name:'fixture_tool_'+i,server:'roblox',description:'Mock read-only tool for testing composer delivery. '.repeat(isCatalog?16:10)+(kind.startsWith('rich')&&i===3?'{"https://example.test/3":"read-only"}':'') ,
    inputSchema:{properties:{selection:{type:'string',description:'Description of a user-provided selection in the fixture. '.repeat(6)}}}
  })): [{name:'get_studio_state',description:'Test read-only tool',server:'roblox'}];
  if(kind==='oversize') api.globalPrompt='mock\n'.repeat(620);
  const storage = {get: (k,cb) => {cb?.({});return Promise.resolve({})},set: (_,cb) => cb?.(), remove: (_,cb)=>cb?.()};
  window.chrome ??= {};
  Object.assign(window.chrome, {runtime:{
    getManifest:()=>({version:'1.9.5'}), getURL:f=>'/'+f, onMessage:{addListener(){}},
    sendMessage:(req,cb) => {
      const res = req.type==='status' ? api :req.type==='list_tools'?
       {ok:true,tools} : {ok:false};
      queueMicrotask(()=>cb?.(res)); return Promise.resolve(res);
    }}, storage:{local:storage, sync:storage, onChanged:{addListener(){}}}});
  localStorage.setItem('zs-ext-sound-off','1');
  if (kind==='square') {
    const button=document.createElement('button');
    button.type='button'; button.ariaLabel='Choose tools'; button.innerHTML='<svg height="16" width="16"><rect x="1" y="1" width="11" height="11"/></svg>';
    button.onclick=()=>state.wrong++; root.prepend(button);
  }
  if (kind==='control') submit.setAttribute('data-composer-action','send');
  if (kind==='sendIcon') submit.innerHTML='<svg height="14" width="14"><rect width="11" height="11"/></svg>';
  if (kind==='attachment') {
    const preview=document.createElement('div');preview.dataset.testid='attachment-preview';preview.textContent='my notes';
    root.appendChild(preview);
  }
  if (kind==='pending') {
    input.id='pending-home-input';
    setTimeout(()=>{input.id='prompt-textarea'}, 1700);
  }
  if (kind==='draft') input.textContent='do not lose my unsent draft';
  if (kind==='busy') {submit.dataset.testid='stop-button'; submit.ariaLabel='Stop generating'; submit.disabled=false}
  if (kind==='hydrating') {
    input.hidden = true;
    setTimeout(()=>{input.hidden=false}, 1700);
  }
  root.onsubmit=e=>e.preventDefault();
  root.addEventListener('input', ()=>{
    state.changes++;
    if(kind==='remount'&&state.changes===1) {
      setTimeout(()=>{
        const next=input.cloneNode(false);
        input.replaceWith(next);input=next;submit.disabled=true;
      },0);
      return;
    }
    if(kind.startsWith('rich')&&state.submits===1&&!state.changedRich&&/ZSEND[0-9a-f]{32}/.test(input.innerText)){
      state.changedRich=true;
      const body=input.innerText;
      setTimeout(()=>{
        const url='https://example.test/3';
        const [lead,tail]=body.split(url);
        if(!tail){state.errors.push('missing synthetic URL');return}
        const anchor=document.createElement('a');
        anchor.href=kind==='richWrongHref'?'https://different.test/':url;
        anchor.textContent=kind==='richSpace'?url:'example.test/3';
        const icon=document.createElement('span');
        icon.setAttribute('aria-hidden','true');icon.textContent=kind==='richSpace'?' ':'🌐 ';
        input.replaceChildren(lead+' ',icon,anchor,
          kind==='richMiddle'?tail.replace('fixture_tool_22','fixture_tool_2'):kind==='richTruncated'?tail.slice(0,-80):tail);
        if(kind==='richUserEdit'){
          submit.disabled=true;
          setTimeout(()=>{ input.append('user edit');submit.disabled=false; },275);
        }
      },0);
    }
    if(kind==='cancel') {
      if(!window.cancelTimer) window.cancelTimer=setTimeout(()=>{
        const action=q('#zs-action');
        state.canCancel=action?.dataset.kind==='starting' && !action.disabled; action?.click();
        setTimeout(()=>submit.disabled=false,400);
      },200);
      return;
    }
    if(kind==='routeChange') {history.replaceState({},'', '/c/other');return}
    if(kind==='delayedControl'){
      if(!window.timer) window.timer=setTimeout(()=>{window.timer=null;submit.disabled=false},3900);
      return;
    }
    if (kind==='partial') {input.textContent='truncated'; submit.disabled=false;return}
    if (kind!=='disabled'&&kind!=='remount') submit.disabled=false;
    if (kind==='remount' && input!==window.initialEd) submit.disabled=false;
  });
  window.initialEd=input;
  let priorKey='', priorText='';
  const turn=(role,text)=>{
    const el=document.createElement('article');
    el.dataset.messageAuthorRole=role; el.dataset.messageId=String(++state.ack);
    if(kind==='receiptProbe'&&role==='user')el.dataset.messageId=crypto.randomUUID();
    const body=document.createElement('div');
    body.className=role==='user'?'whitespace-pre-wrap':'markdown';body.textContent=text;
    if(kind==='nested'&&role==='user'){
      body.dataset.testid='user-message';
      const h=document.createElement('h5');h.textContent='You said:';el.appendChild(h);
    }
    if (role==='user'&&kind==='dataRole') {
      body.setAttribute('data-conversation-role','user');
      body.setAttribute('data-user-message-bubble','');
    }
    if (role==='user'&&kind==='decorated') {
      body.className='whitespace-pre-wrap';
      const badge=document.createElement('span');badge.textContent='You said: ';body.prepend(badge);
      const stamp=document.createElement('span');stamp.textContent=' 21:06';body.appendChild(stamp);
    }
    if (role==='user'&&(kind==='collapsed' || kind==='partialTurn' || kind==='collapsedNoReply' || kind==='foldedFull')){
      body.dataset.testid='user-message';
      const before=text.slice(0,225);
      body.textContent=before+'…';
      if (kind==='foldedFull') {
        body.textContent=before;
        const more=document.createElement('span');more.hidden=true;
        more.textContent=text.slice(225);body.appendChild(more);
      }
      if (kind!=='partialTurn') {
        const expand=document.createElement('button');expand.setAttribute('aria-expanded','false');
        expand.textContent='Show more';el.appendChild(expand);
      }
    }
    if (role==='user'&&kind==='separateLines') {
      const runs=text.split('\n').map(line=>{const n=document.createElement('span');n.textContent=line;return n});
      body.replaceChildren(...runs);
    }
    if (role==='user'&&kind==='buttonCopy') {
      const copy=document.createElement('button');copy.textContent=text;
      body.textContent='unrelated'; body.appendChild(copy);
    }
    if (role==='user'&&kind==='splitMarkers') {
      body.dataset.testid='user-message';
      body.replaceChildren(...text.split(/(ZS(?:BEGIN|END)|[0-9a-f]{16})/g).map(piece=>{
        const span=document.createElement('span');span.textContent=piece;return span;
      }));
    }
    if (role==='assistant'&&kind==='assistantOnly') {
      body.dataset.testid='user-message';
    }
    el.appendChild(body);q('#messages').appendChild(el);return el;
  };
  submit.onclick=()=>{
    if(submit.dataset.testid==='stop-button'){state.wrong++;return}
    const raw=input.value || input.innerText || input.textContent;
    const attempt=++state.submits;
    if(kind!=='normalTool') {
      const key=/ZSBEGIN([0-9a-f]{32})/.exec(raw)?.[1];
      if(!key||key===priorKey||!raw.endsWith('ZSEND'+key))state.errors.push('missing, stale or mismatched setup frame');
      if(attempt===1&&!raw.startsWith('⟦ZS-SYS⟧'))state.errors.push('SYS header displaced');
      if(attempt===2&&!raw.startsWith("Output of 'list_commands':"))state.errors.push('output header displaced');
      priorKey=key;
    } else if(raw!=='ordinary input')state.errors.push('ordinary send was modified');
    if (attempt===1) state.initial=raw.includes('list_commands');
    if (attempt===2) {state.catalogSize=raw.length;state.catalogComplete=raw.includes('fixture_tool_44');}
    if (kind==='clear') {input.textContent='';submit.disabled=true;return}
    setTimeout(()=>{
      input.textContent=''; if(input.tagName==='TEXTAREA')input.value=''; submit.disabled=true;
      if((kind==='newThread'||isCatalog)&&attempt===1)history.replaceState({},'', '/c/test-1');
      if(kind==='assistantOnly'){turn('assistant',raw);return}
      if(kind==='splitPair'){turn('user',raw.slice(0,195));turn('user',raw.slice(195));return}
      let content=kind==='unrelated'?'unrelated text':raw;
      if(kind==='renderedMarkdown')content=content.replaceAll('\x60\x60\x60json','JSON Copy').replaceAll('\x60','')+'  Copy';
      if(kind==='middleOmitted'||kind==='long')content=raw.slice(0,190)+' … Show more … '+raw.slice(-90);
      if(kind==='forgedTail')content=raw.replace(/ZSEND[0-9a-f]{32}/,'ZSEND'+'0'.repeat(32));
      if(kind==='wrongOrder')content=raw.replace('ZSBEGIN','SWAP').replace('ZSEND','ZSBEGIN').replace('SWAP','ZSEND');
      if(kind==='stalePair'&&attempt===2)content=priorText;
      if(isCatalog&&attempt===2){
        content=kind.startsWith('catalogVisible')?raw:raw.slice(0,610)+'…';
        if(kind==='catalogWrongUser')content=content.replace(/ZSBEGIN[0-9a-f]{32}/,'ZSBEGIN'+'1'.repeat(32));
        if(kind==='catalogBadTail')content+='ZSEND'+'0'.repeat(32);
        if(kind==='catalogAssistantOnly')content='other text';
      }
      priorText=raw;
      const u=turn('user',content);
      if(isCatalog&&attempt===2) {
        u.dataset.messageId=crypto.randomUUID();
        if(kind==='catalogMeta')u.dataset.userMessageCopy=raw;
        if(kind==='catalogDualRole')u.firstElementChild.dataset.messageAuthorRole='user';
        if(kind==='catalogMissing'||kind==='catalogNoEcho')u.remove();
        if(kind==='catalogRemoved')setTimeout(()=>u.remove(),1270);
        if(kind==='catalogCanonical')setTimeout(()=>u.textContent='Output of \'list_commands\': …',1270);
        if(kind==='catalogTwinID'||kind==='catalogOtherID')setTimeout(()=>{
          const dupe=u.cloneNode(true);
          dupe.setAttribute('aria-hidden','true');
          if(kind==='catalogOtherID')dupe.dataset.messageId=crypto.randomUUID();
          u.after(dupe);
        },1270);
        if(kind==='catalogReplaced')setTimeout(()=>{
          u.dataset.messageId=crypto.randomUUID();u.textContent='unexpected manual post'
        },1270);
        if(kind==='catalogAnotherUser'||kind==='catalogVisibleOther')setTimeout(()=>turn('user','unexpected manual post'),1490);
      }
      if(kind==='routeRemount'&&attempt===1)setTimeout(()=>{
        history.replaceState({},'', '/c/assigned-late');
        u.replaceWith(u.cloneNode(true));
      },650);
      if(kind==='unrelated'||kind==='collapsedNoReply') return;
      setTimeout(()=>{
        state.replies++;
        let ready='Ready.';
        if(attempt===2&&!['catalogGeneric','catalogNoEcho','catalogVisibleGeneric'].includes(kind)){
          ready=raw.match(/Ready [0-9a-f]{24}/)?.[0]||'No receipt challenge';
          if(kind==='catalogForged')ready='Ready '+'0'.repeat(24);
        }
        const a=turn('assistant',attempt===1?'{"command":"list_commands"}':ready);
        if(kind==='catalogReordered'&&attempt===2)a.after(u);
        a.dataset.messageComplete='true';
      },isCatalog&&attempt===2?1340:200);
    }, kind==='slow'?2250:80);
  };
}
function run() {
  const q=sel=>document.querySelector(sel);
  const started=Date.now();
  const state=window.result;
  const action=q('#zs-action');
  state.available=!!action&&!action.disabled;
  if(state.kind==='normalTool')ZSProvider.typeAndSend('ordinary input').then(r=>state.ordinary=r?.acknowledged).catch(e=>state.errors.push(e.message));
  else if(state.kind==='receiptProbe'){
    ZSProvider.typeAndSend('⟦ZS-SYS⟧\nRead-only fixture. Header and payload.',undefined,{isCancelled:()=>false})
      .then(r=>{
        const matches=r.matchesDelivery;
        const list=q('#messages'),orig=list.firstElementChild,copy=orig.cloneNode(true);
        const check=(s,expected)=>{if(matches()!==expected)state.errors.push('receipt '+s)};
        check('initial',true);
        orig.remove();check('missing',false);
        list.appendChild(copy);check('remount',true);
        const label=document.createElement('h5');label.dataset.conversationRole='user';
        label.className='sr-only';label.textContent='You said:';list.prepend(label);
        check('separate label',true);label.remove();
        const payload=copy.querySelector('.whitespace-pre-wrap'),saved=payload.textContent;
        const id=copy.dataset.messageId;
        payload.textContent=saved.slice(0,94)+'…';check('paired id and folded start',true);
        copy.dataset.messageId=crypto.randomUUID();check('different id',false);
        copy.dataset.messageId=id;
        payload.textContent='unrelated';check('missing marker on unrelated text',false);
        payload.textContent=saved.replace(/ZSEND[0-9a-f]{32}/,'ZSEND'+'0'.repeat(32));
        check('contradictory tail',false);
        payload.textContent=saved;check('restored full',true);
        list.appendChild(orig);check('duplicate',false);
        orig.textContent='unrelated chat';check('additional user',false);
        orig.remove();check('same turn',true);
        copy.dataset.messageAuthorRole='assistant';check('assistant',false);
        copy.dataset.messageAuthorRole='user';
        const now=Date.now;try{Date.now=()=>now()+121000;check('expired',false)}finally{Date.now=now}
        state.ordinary=true;
      }).catch(e=>state.errors.push(e.message));
  }
  else action?.click();
  const finish=()=>{
    const ed=q('#prompt-textarea');
    state.draft=ed.textContent==='do not lose my unsent draft';
    state.status=q('#zs-state')?.textContent;
    state.banner=q('.zs-banner')?.innerText.slice(0,180)||'';
    state.lock=!!ed.dataset.zsLocked;
    state.loading=action?.dataset.kind==='starting'||q('#zs-input-cover')?.dataset.on==='1';
    state.log=window.__zsDiag?.filter(x=>!x.event.includes('stall')).map(x=>x.event).slice(-13);
    parent.postMessage(state,location.origin);
  };
  const done=setInterval(()=>{
     const ready=q('#zs-state')?.textContent.includes('Agent active');
     const failed=q('.zs-banner')&&!q('#zs-state')?.textContent.includes('Starting');
     if(ready||failed||state.ordinary||(state.kind==='cancel' && Date.now()-started>3500)||Date.now()-started>22000){clearInterval(done);finish()}
  },100);
}
const server=http.createServer((req,res)=>{
  const file=req.url.slice(1);
  if (files.has(file)) {
    res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/javascript');
    res.end(fs.readFileSync(path.join(root,file))); return;
  }
  res.setHeader('Content-Type','text/html; charset=utf-8');
  if (file==='') {
    res.end('<!doctype html><html><body><pre id="report"></pre><script>addEventListener("message",e=>{if(e.origin===location.origin)document.getElementById("report").textContent+=JSON.stringify(e.data)+"\\n"})</script>'+
    cases.map((name,i)=>'<iframe style="position:absolute;left:0;top:0;width:968px;height:650px" src="/'+name+'"></iframe>').join('')+'</body></html>');return;
  }
  if(!cases.includes(file)){res.writeHead(404);res.end();return}
  res.end('<!doctype html><html><head>'+css+'<style>form {width:700px;margin:150px auto} #prompt-textarea{width:620px;min-height:50px;max-height:175px;overflow-y:auto;white-space:pre-wrap}</style></head><body><main><section id="messages"></section><form data-chatgpt-composer><div id="prompt-textarea" data-composer-markdown contenteditable="true" class="ProseMirror" role="textbox"></div><button type="button" id="composer-submit-button" data-testid="send-button" aria-label="Send prompt" disabled>Send</button></form></main><script>('+setup+')("'+file+'")</script>'+js+'<script>setTimeout('+run+',200)</script></body></html>');
});
server.listen(0,'127.0.0.1',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-delivery-'));
  const child=spawn(browser,['--headless=new','--disable-extensions','--disable-background-networking','--no-first-run','--no-default-browser-check','--disable-sync','--disable-gpu','--user-data-dir='+temp,'--virtual-time-budget=25500','--dump-dom','http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true});
  let out='',err='';
  child.stdout.on('data',d=>out+=d);
  child.stderr.on('data',d=>err+=d);
  child.on('exit',code=>{
    server.close();
    if(path.dirname(temp)===os.tmpdir()&&/^zs-delivery-[a-zA-Z0-9]+$/.test(path.basename(temp)))try{fs.rmSync(temp,{recursive:true,force:true,maxRetries:8,retryDelay:150})}catch{}
    const data=out.match(/<pre id="report">([^]*?)<\/pre>/)?.[1];
    if(code||!data){console.error(code,err.slice(-350),out.slice(0,300));process.exitCode=1;return}
    const rows=data.trim().split(/\n/).map(line=>JSON.parse(line.replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&amp;','&')));
    for(const kind of cases) {
      const row=rows.find(x=>x.kind===kind);
      const reject=['draft','busy','clear','disabled','unrelated','partial','attachment','routeChange','cancel','oversize','collapsed','partialTurn','collapsedNoReply','assistantOnly','buttonCopy','forgedTail','splitPair','wrongOrder','stalePair','richMiddle','richTruncated','richWrongHref','richUserEdit','catalogGeneric','catalogForged','catalogWrongUser','catalogAnotherUser','catalogAssistantOnly','catalogBadTail','catalogNoEcho','catalogOtherID','catalogReplaced','catalogVisibleOther','catalogVisibleGeneric'].includes(kind);
      const ok=row && row.available && !row.wrong && !row.lock && !row.loading && !row.errors.length && (
        ['normalTool','receiptProbe'].includes(kind)?row.ordinary&&row.submits===1:reject ? ((kind==='cancel'?row.canCancel:row.banner) && !/Starting|Agent active/.test(row.status) &&
          (row.submits===((kind==='stalePair'||kind.startsWith('catalog'))?2:+['unrelated','clear','collapsed','partialTurn','collapsedNoReply','assistantOnly','buttonCopy','forgedTail','splitPair','wrongOrder','richMiddle','richTruncated','richWrongHref','richUserEdit'].includes(kind))) && (kind!=='draft'||row.draft)) :
        (/Agent active/.test(row.status) &&row.initial &&row.submits===2 &&row.replies===2 && (!['long','richCatalog','richSpace','catalogFold','catalogMeta'].includes(kind) || (row.catalogSize>=(kind.startsWith('catalog')?52000:18000) && row.catalogComplete))));
      if(!ok)process.exitCode=1;
      console.log(ok?'PASS':'FAIL',kind,ok?(['long','richCatalog','richSpace','catalogFold','catalogMeta'].includes(kind) ? row.catalogSize+' characters' : ''):JSON.stringify(row));
    }
  });
});


