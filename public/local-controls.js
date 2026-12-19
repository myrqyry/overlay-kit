(() => {
 const view=document.querySelector('#view'),target=document.querySelector('#target'),key=document.querySelector('#key'),status=document.querySelector('#status');
 const targetOptions=document.querySelector('#target-options'),targetState=document.querySelector('#target-state'),refreshBtn=document.querySelector('#refresh-targets');
 const buttons=[...document.querySelectorAll('[data-action]')];
 const defaultLabels=new Map(buttons.map(b=>[b,b.textContent]));
 const local=location.protocol==='http:'&&location.hostname==='127.0.0.1';
 const SAFE_STEPS=[
  {view:'events',action:'pause',label:'events pause'},
  {view:'events',action:'mute',label:'events mute'},
  {view:'chat',action:'mute',label:'chat mute'},
  {view:'wall',action:'mute',label:'wall mute'},
  {view:'chat',action:'clear',label:'chat clear'},
  {view:'wall',action:'clear',label:'wall clear'},
 ];
 let busy=false,armedAction=null,armedTimer=null,discoveredTargets=[];
 function disarm(){
  if(armedTimer!==null){clearTimeout(armedTimer);armedTimer=null;}
  armedAction=null;
  for(const b of buttons){
   b.classList.remove('confirm-armed');
   b.textContent=defaultLabels.get(b)||b.textContent;
  }
 }
 function arm(button,message){
  disarm();
  armedAction=button.dataset.action;
  button.classList.add('confirm-armed');
  button.textContent='Click again to confirm (3s)';
  status.textContent=message;
  armedTimer=setTimeout(()=>{disarm();if(!busy)status.textContent='Confirmation canceled.';},3000);
 }
 async function fetchWithTimeout(url,init){
  const controller=typeof AbortController==='function'?new AbortController():null;
  const timer=controller?setTimeout(()=>controller.abort(),5000):null;
  try{
   return await fetch(url,{...init,...(controller?{signal:controller.signal}:{})});
  }finally{if(timer!==null)clearTimeout(timer);}
 }
 function postAction(payload){
  return fetchWithTimeout('/api/actions',{
   method:'POST',
   headers:{'Content-Type':'application/json','X-Overlay-Action':'1'},
   body:JSON.stringify(payload),
  });
 }
 function addPill(text,tone){
  const el=document.createElement('span');
  el.className='pill'+(tone?' '+tone:'');
  el.textContent=text;
  targetState.appendChild(el);
 }
 function renderTargets(){
  if(!targetOptions||!targetState)return;
  targetOptions.innerHTML='';
  const forView=discoveredTargets.filter(t=>t.view===view.value);
  for(const item of forView){
   const opt=document.createElement('option');
   opt.value=item.target;
   opt.label=item.target+' ('+item.connections+')';
   targetOptions.appendChild(opt);
  }
  targetState.innerHTML='';
  const active=forView.find(t=>t.target===target.value);
  if(!active){
   if(forView.length)addPill('Not connected','');
   return;
  }
  addPill('Connected · '+active.connections,'on');
  if(view.value==='events')addPill(active.paused?'Paused':'Active',active.paused?'warn':'');
  if(view.value==='events'||view.value==='chat'||view.value==='wall')addPill(active.muted?'Muted':'Audio on',active.muted?'warn':'');
 }
 async function loadTargets(){
  if(!local)return;
  if(refreshBtn)refreshBtn.disabled=true;
  try{
   const response=await fetchWithTimeout('/api/targets',{method:'GET',headers:{'Accept':'application/json'}});
   if(!response.ok){discoveredTargets=[];renderTargets();return;}
   const data=await response.json();
   discoveredTargets=Array.isArray(data.targets)?data.targets:[];
   renderTargets();
  }catch{
   discoveredTargets=[];renderTargets();
  }finally{
   if(refreshBtn)refreshBtn.disabled=!local;
  }
 }
 async function runStreamSafe(){
  const results=[];
  for(const step of SAFE_STEPS){
   try{
    const response=await postAction({view:step.view,target:target.value,action:step.action});
    if(response.status===404){results.push(step.label+': disabled');continue;}
    const result=await response.json().catch(()=>({}));
    if(response.ok)results.push(step.label+': '+result.delivered+' sent');
    else if(response.status===409)results.push(step.label+': 0 connected');
    else results.push(step.label+': failed ('+response.status+')');
   }catch{
    results.push(step.label+': unavailable');
   }
  }
  status.textContent='Safe mode — '+results.join('; ')+'.';
 }
 function refresh(){
  const events=view.value==='events',triggers=view.value==='chat'||view.value==='wall';
  document.querySelector('#trigger-test').hidden=!triggers;
  for(const b of buttons){
   const a=b.dataset.action;
   b.hidden=a==='clear'||a==='stream-safe'?false:a==='mute'||a==='unmute'?!(events||triggers):a.startsWith('test-')?!triggers:!events;
   b.disabled=!local||busy||!target.validity.valid||!target.value;
  }
  renderTargets();
 }
 for(const el of [view,target])el.addEventListener('input',()=>{disarm();refresh();if(el===view)void loadTargets();});
 if(refreshBtn){refreshBtn.disabled=!local;refreshBtn.addEventListener('click',()=>{void loadTargets();});}
 for(const b of buttons)b.addEventListener('click',async()=>{
  if(b.disabled||busy)return;
  const action=b.dataset.action;
  if(action==='clear'||action==='stream-safe'){
   if(armedAction!==action){
    arm(b,action==='clear'?'Click Clear again within 3s to clear this target.':'Click Stream Safe again within 3s to pause events, mute audio, and clear chat/wall.');
    return;
   }
   disarm();
  }else{
   disarm();
  }
  busy=true;refresh();status.textContent=action==='stream-safe'?'Running Stream Safe…':'Sending…';
  try{
   if(action==='stream-safe'){await runStreamSafe();await loadTargets();return;}
   const payload={view:view.value,target:target.value,action,...(action.startsWith('test-')?{key:key.value}:{})};
   const response=await postAction(payload);
   if(response.status===404){status.textContent='Local actions are not enabled on this relay.';return;}
   const result=await response.json();
   status.textContent=response.ok?'Sent to '+result.delivered+' connected source(s).':response.status===409?'No connected source with that target.':result.error||'Action rejected.';
   if(response.ok)await loadTargets();
  }catch{status.textContent='Local relay unavailable.';}finally{busy=false;refresh();}
 });
 if(!local)status.textContent='This dock works only on the local IPv4 loopback relay.';
 const params=new URLSearchParams(location.search);
 if(['chat','wall','avatars','events'].includes(params.get('view')))view.value=params.get('view');
 if(/^[a-z0-9][a-z0-9-]{0,47}$/.test(params.get('target')||''))target.value=params.get('target');
 refresh();
 void loadTargets();
})();
