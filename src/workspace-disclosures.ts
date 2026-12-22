/** Browser-local workspace preferences, separate from presets/source settings.
 * Search may temporarily open a section without changing its saved state. */
export function createWorkspaceDisclosures(read:()=>unknown,write:(value:Record<string,boolean>)=>void){
  const readPreferences=()=>{
    try{
      const value=read();
      if(value&&typeof value==='object'&&!Array.isArray(value)){
        return Object.fromEntries(Object.entries(value).filter((entry):entry is [string,boolean]=>typeof entry[1]==='boolean'));
      }
    }catch{/* Optional browser storage. */}
    return {} as Record<string,boolean>;
  };
  const preferences=new Map(Object.entries(readPreferences()));
  const entries=new Map<HTMLDetailsElement,{key:string;preferred:boolean;expected:boolean;revealed:boolean}>();
  function save(key:string,open:boolean){
    if(preferences.get(key)===open)return;
    preferences.set(key,open);
    // Merge only this change so a second tab's independent choices survive.
    try{write({...readPreferences(),[key]:open});}catch{/* Retain in-memory state. */}
  }
  function capture(element:HTMLDetailsElement){
    const state=entries.get(element);
    if(!state||element.open===state.expected)return;
    state.preferred=state.expected=element.open;
    save(state.key,state.preferred);
  }
  function register(key:string,element:HTMLDetailsElement){
    if(entries.has(element))return;
    const open=preferences.get(key)??element.open;
    const state={key,preferred:open,expected:open,revealed:false};
    entries.set(element,state);
    element.open=open;
    element.addEventListener('toggle',()=>capture(element));
  }
  function reveal(element:HTMLDetailsElement,active:boolean){
    const state=entries.get(element);if(!state)return;
    // Capture a pending native toggle before changing the search override.
    capture(element);
    if(state.revealed===active)return;
    state.revealed=active;
    state.expected=active||state.preferred;
    element.open=state.expected;
  }
  return {register,reveal,flush(){for(const element of entries.keys())capture(element);}};
}
