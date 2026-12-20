// Node 22+ on Windows; isolated Edge profile, synthetic chat, no external requests.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
// Run with node tests/chatgpt-startup.cjs from the project root.
const root = path.resolve('zeroscript-extension');
const manifest = JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const scripts = manifest.content_scripts.filter(g=>g.matches.includes('https://chatgpt.com/*')).flatMap(g=>g.js);
const styles = manifest.content_scripts.filter(g=>g.matches.includes('https://chatgpt.com/*')).flatMap(g=>g.css||[]);
const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms));
function fixture(mode) {
  const errors = [], sent = [], requests = [], cache = {};
  addEventListener('error', e=>errors.push(e.message));
  addEventListener('unhandledrejection', e=>errors.push(String(e.reason)));
  const nativeNow = Date.now;
  let skew=0;
  Date.now = ()=>nativeNow()+skew;
  const status = {connected:true,studio:true,mcpAlive:true,studioProc:true,studioApp:true,placeName:'Fixture',servers:[{id:'roblox',tools:1,alive:true}],tools:1,skills:[]};
  window.chrome = window.chrome || {};
  chrome.runtime = {
    id:'fixture', getManifest:()=>({version:'1.9.5'}),getURL:()=>'/fixture', onMessage:{addListener(){}},
    sendMessage(msg,cb) {
      requests.push(msg.type);
      if (mode==='offline'&&msg.type==='list_tools') return;
      const data = msg.type==='status'?status:msg.type==='list_tools'?{ok:true,tools:Array.from({length:(mode.startsWith('fold') || ['redirect','hidden','remount','slow','late','switch'].includes(mode))?45:1},(_,i)=>({name:'metadata_'+i,server:'roblox',description:'Fixture metadata only.'+' Plain test details.'.repeat(mode.startsWith('fold')?47:10),inputSchema:{properties:{title:{type:'string',description:'This is the description of one parameter for the local synthetic fixture.'},item:{type:'string',description:'This is the description of another parameter for the local fixture.'}}}}))}:{ok:false};
      if (cb) setTimeout(()=>cb(data),0);
      return Promise.resolve(data);
    }
  };
  chrome.storage={local:{get(k,cb){if(cb)setTimeout(()=>cb(cache),0);return Promise.resolve(cache)},set(obj,cb){Object.assign(cache,obj);cb?.();return Promise.resolve()},remove(k,cb){delete cache[k];cb?.();return Promise.resolve()}},onChanged:{addListener(){}}};
  const byId = id=>document.getElementById(id);
  const command = '{"command":"list_commands"}';
  function turn(role,text) {
    const article=document.createElement('article');
    article.dataset.testid='conversation-turn-'+(byId('turns').children.length+1);
    const div=document.createElement('div');
    div.dataset.messageAuthorRole=role;div.dataset.messageId=article.dataset.testid;
    const body=document.createElement('div');body.className=role==='user'?'whitespace-pre-wrap':'markdown';
    if(role==="assistant"&&text===command) body.innerHTML='<div class="cm-editor"><div class="cm-content"><div class="cm-line">'+text+'</div></div></div>';else body.textContent=text;div.append(body);article.append(div);byId('turns').append(article);
  }
  const ed=byId('prompt-textarea');
  byId('send').onclick=ev=>{
    ev.preventDefault();
    const text=ed.tagName==='TEXTAREA'?ed.value:ed.innerText;
    if(!text) return;
    sent.push(text);
    if(ed.tagName==='TEXTAREA')ed.value='';else ed.innerHTML='<p><br></p>';
    if(mode==='lost-output' && sent.length===2) { setTimeout(()=>skew+=95000,2200);return; }
    if(mode!=='temporary')history.replaceState({},'','/c/from-test');
    if(mode==='spoof'&&sent.length===1) {
        turn('user','This turn was not the setup message.');
        turn('assistant',text);return;
    }
    const display=text.replace(/\x60\x60\x60json/g,'JSON Copy').replace(/\x60/g,'').replace('Fixture metadata only.','Fixture metadata only [rendered]');
    if(mode==='fragment'&&sent.length===1){turn('user',display.slice(0,250));turn('user',display.slice(250));return;}
    if(mode.startsWith('fold') && text.startsWith('Output of ')){
      const receipt=text.match(/\bReady [0-9a-f]{24}\b/)?.[0] || 'Ready.';
      const excerpt=display.slice(0,780);
      turn('user',mode==='foldPrefix'?excerpt.replace(/ZSBEGIN[0-9a-f]{32}/,'ZSBEGIN'+'0'.repeat(32)):excerpt);
      if(mode==='foldAlias')byId('turns').lastElementChild.dataset.messageAuthorRole='user';
      if(mode==='foldMissing')byId('turns').lastElementChild.remove();
      if(mode==='foldUnreadable')setTimeout(()=>byId('turns').lastElementChild.remove(),1150);
      if(mode==='foldSwitch')history.replaceState({},'','/c/another');
      if(mode==='foldUser')turn('user','Another question.');
      setTimeout(()=>{
        const previous=byId('turns').querySelector('[data-message-author-role=assistant]');
        const response=mode==='foldGeneric'?'Command list received. I am ready.':
            mode==='foldWrong'?'Ready '+'0'.repeat(24):
            mode==='foldShort'?receipt.slice(0,-4):
            mode==='foldTrailing'?receipt+'  \n  ':
            mode==='foldExtra'?receipt+' and waiting':receipt;
        if(mode==='foldLateUser')turn('user','A new question appeared.');
        turn('assistant',response);
        if(mode==='foldReplay')byId('turns').lastElementChild.firstElementChild.dataset.messageId=previous.dataset.messageId;
        if(mode==='foldDuplicate')turn('assistant',response);
      },1340);
      return;
    }
    turn('user',display);
    if ((['remount','slow','late','switch'].includes(mode))&&sent.length===1) {
        history.replaceState({},'','/');
        const spinner=document.createElement('button');
        spinner.type='button';spinner.dataset.testid='stop-button';spinner.textContent='Stop generating';document.body.append(spinner);
        setTimeout(()=>{byId('turns').replaceChildren();history.replaceState({},'','/c/from-test')},280);
        if (mode==='late') {
          setTimeout(()=>{spinner.remove();turn('assistant',command)},900);
          setTimeout(()=>{turn('user',display);const list=byId('turns');list.prepend(list.lastElementChild)},6800);
          return;
        }
        setTimeout(()=>{turn('user',mode==='switch'?display.replace(/ZS(BEGIN|END)([a-f0-9]{32})/g,'ZS$1'+'invalid'):display);spinner.remove();turn('assistant',command)},mode==='slow'?7200:1400);
        return;
    }
    if(mode==='redirect'&&sent.length===1){history.replaceState({},'','/c/provisional');setTimeout(()=>history.replaceState({},'','/c/from-test'),400);}
    if(mode==='hidden'&&sent.length===1){Object.defineProperty(document,'hidden',{value:true,configurable:true});setTimeout(()=>delete document.hidden,2400);}
    if(['silent','leave','cancel'].includes(mode))return;
    setTimeout(()=>{
      const catalog=text.startsWith('Output of ');
      const plain=(mode==='plain'||['recover','foldNudge'].includes(mode)&&sent.length===1);
      turn('assistant',catalog?(mode==='repeat'?command:(text.match(/\bReady [0-9a-f]{24}\b/)?.[0] || 'Ready.')):mode==='bad-json'&&sent.length===1?'{"command":':mode==='refused'?"I can't do that.":plain?'Hello, what can I do?':mode==='other'?'{"command":"get_studio_state"}':command);
    },100);
  };
  window.report=()=>({
    state:document.querySelector('.zs-state-txt')?.textContent,button:byId('zs-action')?.dataset.kind,
    locked:ed.tagName==='TEXTAREA'?ed.readOnly:ed.contentEditable==="false",chip:document.querySelector('.zs-chip.sys')?.textContent,session:cache.zsStartedSessions||[], confirmations:cache.zsConfirmedChats||[],
    sent:sent.map(m=>[m.slice(0,20),m.length]),requests,errors,
    startupCount:sent[0]?.match(/"command"\s*:\s*"list_commands"/g)?.length || 0,
    outputCount:sent.filter(m=>m.startsWith("Output of 'list_commands'")).length,
    banners:[...document.querySelectorAll('[class*="zs-banner"]')].map(it=>it.textContent).slice(0,2),
    diag:window.__zsDiag?.slice(-9).map(d=>d.event)
  });
  window.jump=()=>skew+=95000;
  window.leave=()=>{history.replaceState({},'','/c/other');byId('turns').replaceChildren();turn('user','Unrelated chat')};
}
function page(mode) {
  return '<!doctype html><meta charset="utf-8"><style>'+styles.map(p=>fs.readFileSync(path.join(root,p),'utf8')).join('\n')+'</style><body><main><div id="turns"></div><form>'+((mode.startsWith('fold') || ['redirect','hidden','remount','slow','late','switch'].includes(mode))?'<div id="prompt-textarea" contenteditable="true" class="ProseMirror" style="width:700px;min-height:60px"><p><br></p></div>':'<textarea id="prompt-textarea" style="width:700px;height:60px"></textarea>')+'<button id="send" type="button" data-testid="send-button" aria-label="Send prompt">Send</button></form></main><script>('+fixture+')('+JSON.stringify(mode)+')</script>'+scripts.map(p=>'<script src="/'+p+'"></script>').join('')+'</body>';
}
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'zs-cgpt-startup-'));
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if (scripts.includes(url.pathname.slice(1))){res.setHeader('Content-Type','application/javascript');return res.end(fs.readFileSync(path.join(root,url.pathname.slice(1))))}
  if (url.pathname!=='/'){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src data:"});
  res.end(page(url.searchParams.get('mode')));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const child=spawn(process.env.EDGE_EXE||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--disable-extensions','--disable-background-networking','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--no-first-run','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
 let ws;
 try{
  const portFile=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(100);
  const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0];
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const target=pages.find(t=>t.type==='page');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let id=0;const pending=new Map;
  ws.onmessage=({data})=>{const msg=JSON.parse(data);pending.get(msg.id)?.(msg);pending.delete(msg.id);};
  const send=(method,params={})=>new Promise((r,j)=>{const timer=setTimeout(()=>j(Error('Browser timeout '+method)),9000);pending.set(++id,m=>{clearTimeout(timer);m.error?j(m.error):r(m.result)});ws.send(JSON.stringify({method,params,id}))});
  const run=async expression=>{const reply=await send('Runtime.evaluate',{expression,returnByValue:true});if(reply.exceptionDetails)throw Error(reply.exceptionDetails.exception?.description);return reply.result.value};
  for(const mode of (process.env.ZS_MODES||'happy,plain,recover,silent,repeat,other,leave,offline,temporary,cancel,refused,bad-json,lost-output,redirect,hidden,remount,slow,late,switch,spoof,fragment,fold,foldNudge,foldGeneric,foldWrong,foldSwitch,foldUser,foldPrefix,foldAlias,foldMissing,foldShort,foldTrailing,foldExtra,foldReplay,foldDuplicate,foldLateUser,foldUnreadable').split(',')){
    await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?mode='+mode});
    await sleep(500);
    for(let i=0;i<30&&!await run('!!document.getElementById("zs-action")?.dataset.kind');i++)await sleep(100);
    const before=await run('report()');
    assert.equal(before.button,'start',JSON.stringify(before));
    await run('document.getElementById("zs-action").click()');
    await sleep(1000);
    if(mode==='leave')await run('leave()');
    if(mode==='cancel')await run('document.getElementById("zs-action").click()');
    if(['silent','offline','leave'].includes(mode))await run('jump()');
    let state;
    for(let i=0;i<130;i++){
      state=await run('report()');
      if(state.errors.length||state.button!=='starting')break;
      await sleep(240);
    }
    await sleep(1650);
    state=await run('report()');
    console.log(mode,JSON.stringify(state));

    if(mode.startsWith('fold'))assert.ok(state.sent.at(-1)[1] > 51000);
    if(['fold','foldNudge','foldAlias','foldMissing','foldTrailing','foldUnreadable'].includes(mode)) assert.ok(state.diag.includes('start.catalogConfirmed'));
    if(['foldShort','foldReplay','foldDuplicate','foldExtra','foldLateUser','foldWrong','foldGeneric','foldSwitch','foldUser','foldPrefix','spoof','fragment','switch','plain','repeat','other','offline','silent','refused','lost-output','leave'].includes(mode)) assert.match(state.banners.join(' '),/Setup failed:/);
    assert.equal(state.sent.length,mode.startsWith('fold') ? (mode==='foldNudge'?3:2) : ({happy:2,slow:2,late:2,remount:2,switch:1,spoof:1,fragment:1,redirect:2,hidden:2,plain:2,recover:3,silent:1,repeat:2,other:1,leave:1,offline:0,temporary:2,cancel:1,refused:1,'bad-json':3,'lost-output':2})[mode]);
    assert.deepEqual(state.confirmations,['happy','fold','foldNudge','foldAlias','foldMissing','foldTrailing','foldUnreadable','remount','slow','late','redirect','hidden','recover','bad-json'].includes(mode)?['/c/from-test']:[]);
    assert.deepEqual(state.errors,[]);
    assert.equal(state.startupCount,mode==='offline'?0:1);
    assert.equal(state.outputCount,mode.startsWith('fold')||['happy','remount','slow','late','redirect','hidden','repeat','recover','temporary','bad-json','lost-output'].includes(mode)?1:0);
    assert.equal(state.locked,false);
    assert.notEqual(state.button,'starting');
    assert.equal(state.requests.some(n=>/execute|tool_call|call_tool/.test(n)),false);
    assert.equal(/Agent active/i.test(state.state),['happy','fold','foldNudge','foldAlias','foldMissing','foldTrailing','foldUnreadable','remount','slow','late','redirect','hidden','recover','temporary','bad-json'].includes(mode));
  }
 }finally{
  ws?.close();
  child.kill();
  server.close();
  await sleep(400);
  if (path.dirname(profile)===path.resolve(os.tmpdir())&&/^zs-cgpt-startup-[a-zA-Z0-9]{6}$/.test(path.basename(profile))) fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
