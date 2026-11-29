// Syntactic review leads only. No automatic fixes or lifetime guarantees.
const kind=n=>n?.kind?.split('$').at(-1);
const name=n=>{n=unwrap(n);return n?.simpleName??(typeof n?.value==='string'?n.value:undefined);};
const unwrap=n=>n?.element??n;
const chain=n=>kind(n)==='Identifier'?name(n):kind(n)==='FieldAccess'?[chain(n.target),name(n.name)].filter(Boolean).join('.'):undefined;
const reads=new Set(['offsetWidth','offsetHeight','offsetTop','offsetLeft','clientWidth','clientHeight','scrollWidth','scrollHeight']);
const loops=new Set(['ForLoop','ForEachLoop','WhileLoop','DoWhileLoop']);
const functions=new Set(['ArrowFunction','Lambda','MethodDeclaration','FunctionDeclaration','FunctionExpression']);
function optionProperties(n){
 return new Map((n?.body?.statements??[]).map(unwrap).filter(s=>kind(s)==='PropertyAssignment').map(s=>[name(unwrap(s.name)),unwrap(s.initializer)]));
}
function listener(t){
 const method=name(t.name),target=chain(unwrap(t.select));
 if(!['addEventListener','removeEventListener'].includes(method)||!['window','document'].includes(target))return;
 const [event,callback,options]=t.arguments.elements.map(unwrap);
 if(typeof event?.value!=='string')return;
 const props=optionProperties(options);
 // Unknown capture expressions cannot be safely paired by this heuristic.
 const capture=props.has('capture')?props.get('capture')?.value:(kind(options)==='Literal'?options.value:false);
 const captureKnown=typeof capture==='boolean'&&(!options||kind(options)==='Literal'||kind(options)==='NewClass');
 const handler=chain(callback)??'<inline or unresolved>';
 const delegated=props.has('signal')||props.get('once')?.value===true;
 return {method,target,event:event.value,handler,capture:captureKnown?capture:'unknown',delegated};
}
export async function inspectRisk(tree,{JavaScriptVisitor,ExecutionContext}){
 const added=[],removed=new Set(),delegated=[],geometry=[],regions=[[]];
 class Risks extends JavaScriptVisitor{
  async preVisit(t){
   const k=kind(t);
   if(functions.has(k))regions.push([]);
   const stack=regions.at(-1);
   if(loops.has(k))stack.push({kind:k,reads:new Set(),writes:new Set()});
   if(k==='MethodInvocation'){
    const item=listener(t);
    if(item){
     const {method,delegated:managed,...entry}=item;
     const key=JSON.stringify(entry);
     if(method==='removeEventListener'&&entry.handler!=='<inline or unresolved>'&&entry.capture!=='unknown')removed.add(key);
     else if(method==='addEventListener'){
      if(managed)delegated.push(entry);else added.push({key,entry});
     }
    }
    const method=name(t.name),target=chain(unwrap(t.select));
    if(['getBoundingClientRect','getClientRects'].includes(method))for(const loop of stack)loop.reads.add(method);
    if(target?.endsWith('.style')&&['setProperty','removeProperty'].includes(method))for(const loop of stack)loop.writes.add('style.'+method);
   }
   if(k==='FieldAccess'&&reads.has(name(t.name)))for(const loop of stack)loop.reads.add(name(t.name));
   if(['Assignment','AssignmentOperation'].includes(k)){
    const target=chain(t.variable);
    if(target?.includes('.style.'))for(const loop of stack)loop.writes.add(target.split('.style.').at(-1));
   }
   return t;
  }
  async postVisit(t){
   const k=kind(t),stack=regions.at(-1);
   if(loops.has(k)){
    const loop=stack.pop();
    if(loop.reads.size&&loop.writes.size)geometry.push({loop:loop.kind,reads:[...loop.reads],writes:[...loop.writes]});
   }
   if(functions.has(k))regions.pop();
   return t;
  }
 }
 await new Risks().visit(tree,new ExecutionContext());
 return {listeners:added.filter(a=>!removed.has(a.key)).map(a=>a.entry),delegated,geometry};
}
