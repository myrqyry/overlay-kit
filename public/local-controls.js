(() => {
 const view=document.querySelector('#view'),target=document.querySelector('#target'),key=document.querySelector('#key'),status=document.querySelector('#status');
 const buttons=[...document.querySelectorAll('[data-action]')];
 const local=location.protocol==='http:'&&location.hostname==='127.0.0.1';
 let busy=false;
 function refresh(){
  const events=view.value==='events',triggers=view.value==='chat'||view.value==='wall';
  document.querySelector('#trigger-test').hidden=!triggers;
  for(const b of buttons){
   const a=b.dataset.action;
   b.hidden=a==='clear'?false:a==='mute'||a==='unmute'?!(events||triggers):a.startsWith('test-')?!triggers:!events;
   b.disabled=!local||busy||!target.validity.valid||!target.value;
  }
 }
 for(const el of [view,target])el.addEventListener('input',refresh);
 for(const b of buttons)b.addEventListener('click',async()=>{
  if(b.disabled||busy)return;
  const action=b.dataset.action,payload={view:view.value,target:target.value,action,...(action.startsWith('test-')?{key:key.value}:{})};
  if(action==='clear'&&!confirm('Clear this target’s overlay?'))return;
  busy=true;refresh();status.textContent='Sending…';
  try{
   const response=await fetch('/api/actions',{method:'POST',headers:{'Content-Type':'application/json','X-Overlay-Action':'1'},body:JSON.stringify(payload),signal:AbortSignal.timeout(5000)});
   if(response.status===404){status.textContent='Local actions are not enabled on this relay.';return;}
   const result=await response.json();
   status.textContent=response.ok?'Sent to '+result.delivered+' connected source(s).':response.status===409?'No connected source with that target.':result.error||'Action rejected.';
  }catch{status.textContent='Local relay unavailable.';}finally{busy=false;refresh();}
 });
 if(!local)status.textContent='This dock works only on the local IPv4 loopback relay.';
 const params=new URLSearchParams(location.search);
 if(['chat','wall','avatars','events'].includes(params.get('view')))view.value=params.get('view');
 if(/^[a-z0-9][a-z0-9-]{0,47}$/.test(params.get('target')||''))target.value=params.get('target');
 refresh();
})();
