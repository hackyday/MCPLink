(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const presets = [
    ['Shockwave','ring','#68ccff'], ['Impact sparks','burst','#ffc75d'], ['Energy pulse','orb','#a68aff'],
    ['Magic circle','ring','#a78bfa'], ['Portal','portal','#8b5cf6'], ['Shield aura','orb','#62e6ff'],
    ['Fire','fire','#ff833f'], ['Smoke','smoke','#a3a8b5'], ['Snow','snow','#e0f4ff'], ['Rain','rain','#82b9ff'],
    ['Water splash','burst','#40cfff'], ['Dust burst','smoke','#c2a27e'], ['Lightning','beam','#d4d9ff'],
    ['Laser beam','beam','#ff5b88'], ['Speed trail','trail','#58ffcb'], ['Dash afterimage','trail','#71b7ff'],
    ['Healing motes','aura','#66ffaa'], ['Confetti','burst','#ff78c5'], ['Ground ripple','ring','#b3f3ff'],
    ['Floating stars','aura','#ffe28a'], ['Cinematic glow','orb','#f9ca88'], ['UI glow / transition (AI)','ai','#a78bfa'],
    ['Camera / post-processing (AI)','ai','#68ccff'], ['Synchronized sound (AI)','ai','#ffc75d']
  ];
  const field = $('vfx-preset'); if (!field) return;
  const canvas = $('vfx-canvas'), ctx = canvas.getContext('2d');
  const limit = (n, min, max, fallback) => Number.isFinite(Number(n)) && String(n).trim() ? Math.min(max, Math.max(min, Number(n))) : fallback;
  const quality = {Turbo: 12, Balanced: 28, Deep: 48};
  const read = () => {
    const p = presets[Number(field.value)] || presets[0];
    return {index:presets.indexOf(p), name:p[0], type:p[1], color:/^#[0-9a-f]{6}$/i.test($('vfx-color').value)?$('vfx-color').value:p[2], quality:quality[$('vfx-quality').value]?$('vfx-quality').value:'Balanced', scale:limit($('vfx-scale').value,.25,10,1), life:limit($('vfx-life').value,.25,10,2), custom:$('vfx-custom').value.slice(0,3000)};
  };
  const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const storageKey='zs.vfx.presets.v1';
  const getSaved=()=>{try{const v=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(v)?v.filter(x=>x&&Number.isInteger(x.index)&&presets[x.index]).slice(0,50):[];}catch{return [];}};
  const status = s => $('vfx-status').textContent=s;
  function saveList(v){try{localStorage.setItem(storageKey,JSON.stringify(v));return true;}catch{status('Local preset storage unavailable.');return false;}}
  function updateSaved(){const list=$('vfx-saved');list.replaceChildren(new Option('Choose saved preset',''));getSaved().forEach((x,i)=>list.add(new Option(`${presets[x.index][0]} · ${x.quality} · ${x.color}`,String(i))));}
  presets.forEach((p,i)=>field.add(new Option(p[0],String(i))));
  function build(p){
    if(p.type==='ai')return '-- AI-assisted preset. Use Copy AI build prompt; no native preview code is generated.';
    const [r,g,b]=rgb(p.color), n=quality[p.quality];
    return `-- ZeroScript VFX Engine V1: ${p.name}
-- Temporary visual-only preview. Run in Roblox Studio Command Bar.
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local Selection = game:GetService("Selection")
local selected = Selection:Get()[1]
local origin = Vector3.new(0, 5, 0)
if selected and selected:IsA("BasePart") then origin = selected.Position + Vector3.new(0, selected.Size.Y/2, 0)
elseif selected and selected:IsA("Model") then origin = selected:GetPivot().Position end
local scale, duration, count = ${p.scale}, ${p.life}, ${n}
local color = Color3.fromRGB(${r}, ${g}, ${b})
local kind = "${p.type}"
local previous = workspace:FindFirstChild("ZS_VFX_Preview")
if previous and previous:GetAttribute("ZeroScriptVFXPreview") == true then previous:Destroy() end
local folder = Instance.new("Folder")
folder.Name = "ZS_VFX_Preview"
folder:SetAttribute("ZeroScriptVFXPreview", true)
folder.Parent = workspace
Debris:AddItem(folder, duration + 0.5)
local rng = Random.new()
local function part(size, cf, shape, transparency)
    local obj = Instance.new("Part")
    obj.Name = "VFX"
    obj.Size, obj.CFrame = size, cf
    obj.Shape = shape or Enum.PartType.Ball
    obj.Color, obj.Material = color, Enum.Material.Neon
    obj.Transparency = transparency or 0.1
    obj.Anchored, obj.CanCollide, obj.CanTouch, obj.CanQuery = true, false, false, false
    obj.CastShadow = false
    obj.Parent = folder
    return obj
end
local function animate(obj, properties)
    TweenService:Create(obj, TweenInfo.new(duration, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), properties):Play()
end
if kind == "ring" or kind == "portal" or kind == "aura" then
    for i = 1, count do
        local angle = i / count * math.pi * 2
        local v = Vector3.new(math.cos(angle), 0, math.sin(angle))
        if kind == "portal" then v = Vector3.new(math.cos(angle), math.sin(angle), 0) end
        local start = origin + v * scale * (kind == "portal" and 3 or 0.5)
        local mote = part(Vector3.one * 0.25 * scale, CFrame.new(start))
        animate(mote, {Position = origin + v * scale * 6 + Vector3.new(0, kind == "aura" and 3*scale or 0, 0), Transparency = 1, Size = Vector3.one * 0.08 * scale})
    end
elseif kind == "beam" then
    local a = part(Vector3.one * .1, CFrame.new(origin), nil, 1)
    local b = part(Vector3.one * .1, CFrame.new(origin + Vector3.new(0, 0, -12*scale)), nil, 1)
    local at0, at1 = Instance.new("Attachment", a), Instance.new("Attachment", b)
    local beam = Instance.new("Beam")
    beam.Attachment0, beam.Attachment1 = at0, at1
    beam.Color = ColorSequence.new(color)
    beam.Width0, beam.Width1 = .4*scale, .15*scale
    beam.FaceCamera, beam.LightEmission = true, 1
    beam.Parent = a
    animate(beam, {Width0 = 0, Width1 = 0})
elseif kind == "trail" then
    local core = part(Vector3.one * .2, CFrame.new(origin), nil, 1)
    local a, b = Instance.new("Attachment", core), Instance.new("Attachment", core)
    a.Position, b.Position = Vector3.new(0, -.35*scale, 0), Vector3.new(0, .35*scale, 0)
    local trail = Instance.new("Trail")
    trail.Attachment0, trail.Attachment1 = a, b
    trail.Color = ColorSequence.new(color)
    trail.Transparency = NumberSequence.new(0.1, 1)
    trail.Lifetime, trail.FaceCamera, trail.LightEmission = math.min(duration, .5), true, 1
    trail.Parent = core
    animate(core, {Position = origin + Vector3.new(12*scale, 0, 0)})
elseif kind == "orb" then
    local orb = part(Vector3.one * scale, CFrame.new(origin))
    local light = Instance.new("PointLight", orb)
    light.Color, light.Brightness, light.Range = color, 1, math.min(30, 8*scale)
    animate(orb, {Size = Vector3.one * 6*scale, Transparency = 1})
    animate(light, {Brightness = 0})
else
    local core = part(Vector3.one * .1, CFrame.new(origin), nil, 1)
    local emitter = Instance.new("ParticleEmitter")
    emitter.Color = ColorSequence.new(color)
    emitter.Rate = 0
    emitter.Lifetime = NumberRange.new(duration*.6, duration)
    emitter.LightEmission = kind == "smoke" and 0 or .45
    emitter.Size = NumberSequence.new({NumberSequenceKeypoint.new(0, .35*scale), NumberSequenceKeypoint.new(1, 0)})
    emitter.Transparency = NumberSequence.new(0.1, 1)
    emitter.Speed = NumberRange.new(2*scale, 6*scale)
    emitter.SpreadAngle = Vector2.new(180, 180)
    if kind == "fire" or kind == "smoke" then
        emitter.EmissionDirection = Enum.NormalId.Top
        emitter.SpreadAngle = Vector2.new(25, 25)
        emitter.Acceleration = Vector3.new(0, 4*scale, 0)
        if kind == "smoke" then emitter.Size = NumberSequence.new(.5*scale, 2*scale) end
    elseif kind == "rain" or kind == "snow" then
        core.Position = origin + Vector3.new(0, 6*scale, 0)
        core.Size = Vector3.new(8*scale, .1, 8*scale)
        emitter.Shape = Enum.ParticleEmitterShape.Box
        emitter.EmissionDirection = Enum.NormalId.Bottom
        emitter.SpreadAngle = Vector2.new(10, 10)
        emitter.Speed = NumberRange.new(kind == "rain" and 10*scale or scale)
    end
    emitter.Parent = core
    emitter:Emit(count)
end
print("ZeroScript VFX preview created; automatic cleanup scheduled.")`;
  }
  function prompt(p){return `Read the universal-vfx-engine skill. Build a cosmetic ${p.name} effect in the current Roblox project. Quality: ${p.quality}; color: ${p.color}; scale: ${p.scale}; duration: ${p.life}s. Inspect existing scripts and use available Studio tools. Make an editable reusable implementation with a bounded budget, explicit cleanup, accessible visual intensity, and no changes to unrelated objects. Preview in isolation before applying to gameplay; report what was actually verified. ${p.custom? '\nAdditional instructions: '+p.custom:''}`;}
  let animation=0;
  function preview(){
    cancelAnimationFrame(animation);
    const p=read(), start=performance.now(), c=p.color;
    $('vfx-code').value=build(p); $('vfx-copy-code').disabled=p.type==='ai';
    const w=canvas.width,h=canvas.height, cx=w/2,cy=h/2, n=quality[p.quality], size=Math.min(1.6,Math.max(.35,Math.sqrt(p.scale)));
    const draw=now=>{
      if(document.hidden || !$("view-vfx")?.classList.contains("active")) return;
      const t=Math.min(1,(now-start)/(p.life*1000));
      ctx.fillStyle='#0b1020';ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
      ctx.strokeStyle='#202a41';ctx.lineWidth=1;
      for(let x=0;x<w;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
      for(let y=0;y<h;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
      ctx.fillStyle=c;ctx.strokeStyle=c;ctx.shadowColor=c;ctx.shadowBlur=12;ctx.globalAlpha=Math.max(.12,1-t);
      if(p.type==='ai'){ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.font='16px sans-serif';ctx.textAlign='center';ctx.fillText('AI-assisted effect — copy build prompt',cx,cy);ctx.textAlign='start';}
      else if(p.type==='beam'||p.type==='trail'){ctx.lineWidth=8*(1-t)+1;ctx.beginPath();ctx.moveTo(cx-130*size,cy);ctx.lineTo(cx+130*size*(p.type==='trail'?t:1),cy);ctx.stroke();}
      else if(p.type==='orb'){ctx.beginPath();ctx.arc(cx,cy,(12+85*t)*size,0,Math.PI*2);ctx.fill();}
      else for(let i=0;i<n;i++){
        const a=i/n*Math.PI*2, k=(i*0.618)%1, rad=(p.type==='portal'?55+45*t:15+100*t)*size;
        let x=cx+Math.cos(a)*rad,y=cy+Math.sin(a)*rad;
        if(['fire','smoke'].includes(p.type)){x=cx+Math.sin(a)*35*size*t;y=cy-t*(50+80*k)*size;}
        if(['rain','snow'].includes(p.type)){x=cx+(k-.5)*300*size;y=cy-95+((t+k)%1)*190;}
        ctx.beginPath();ctx.arc(x,y,Math.max(1,3*size*(1-t*.7)),0,Math.PI*2);ctx.fill();
      }
      ctx.shadowBlur=0;ctx.globalAlpha=1;
      if(t<1&&!document.hidden&&p.type!=='ai'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)animation=requestAnimationFrame(draw);
    };draw(start);status(p.type==='ai'?'AI prompt mode.':`${n} maximum preview particles / geometry elements for ${p.quality}.`);
  }
  async function copy(value){try{await navigator.clipboard.writeText(value);status('Copied.');}catch{status('Clipboard unavailable. Select and copy the output manually.');}}
  field.addEventListener('change',()=>{$('vfx-color').value=presets[Number(field.value)][2];preview();});
  ['vfx-color','vfx-quality','vfx-scale','vfx-life'].forEach(id=>$(id).addEventListener('change',preview));
  $('vfx-preview').addEventListener('click',preview);
  $('vfx-copy-code').addEventListener('click',()=>copy(build(read())));
  $('vfx-copy-prompt').addEventListener('click',()=>copy(prompt(read())));
  $('vfx-save').addEventListener('click',()=>{const list=getSaved();if(list.length>=50){status('Preset limit reached. Delete one first.');return;}list.push(read());if(saveList(list)){updateSaved();status('Preset saved locally.');}});
  $('vfx-saved').addEventListener('change',()=>{const id=$('vfx-saved').value;if(id==='')return;const p=getSaved()[Number(id)];if(!p)return;field.value=p.index;$('vfx-color').value=p.color;$('vfx-quality').value=p.quality;$('vfx-scale').value=p.scale;$('vfx-life').value=p.life;$('vfx-custom').value=p.custom||'';preview();});
  $('vfx-delete').addEventListener('click',()=>{const id=$('vfx-saved').value;if(id==='')return;const list=getSaved();list.splice(Number(id),1);if(saveList(list)){updateSaved();status('Preset deleted.');}});
  function addVfxNavigation(){
    const nav=$('side-nav');if(!nav)return;
    let button=nav.querySelector('[data-view="vfx"]');
    if(!button){
      button=document.createElement('button');button.className='nav-item';button.type='button';button.dataset.view='vfx';
      if($('view-vfx')?.classList.contains('active'))button.classList.add('active');
      button.innerHTML='<span class="nav-ic" aria-hidden="true">✦</span><span class="nav-text"><span class="nav-title">VFX Engine</span><span class="nav-sub">VISUAL EFFECTS</span></span><span class="nav-pill" aria-hidden="true"></span>';
      nav.appendChild(button);
    }
    if(button.dataset.vfxBound==='1')return;
    button.dataset.vfxBound='1';
    button.addEventListener('click',()=>{
      document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id==='view-vfx'));
      nav.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b===button));
      const main=document.querySelector('.main-area');if(main)main.classList.remove('is-chat-mode');
      const eyebrow=$('page-eyebrow'),title=$('page-title'),sub=$('page-sub');
      if(eyebrow)eyebrow.textContent='— VFX ENGINE';if(title)title.textContent='Universal VFX Engine';
      if(sub)sub.textContent='Design, preview and export reusable Roblox visual effects.';
      window.ZSWorkspace?.setView('vfx');requestAnimationFrame(()=>setTimeout(()=>{if($('view-vfx')?.classList.contains('active'))preview();},0));
    });
  }
  addVfxNavigation();
  const sidebar=$('side-nav')?.parentElement;
  if(sidebar)new MutationObserver(addVfxNavigation).observe(sidebar,{childList:true,subtree:true});
  updateSaved(); $('vfx-code').value=build(read());
})();
