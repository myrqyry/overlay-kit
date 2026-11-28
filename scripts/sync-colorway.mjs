// Generate a data-only browser palette contract from a committed Colorway tree.
// No QSS, Qt assets, or Colorway implementation code is imported.
import {execFileSync} from 'node:child_process';
import {writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const repo=resolve(process.argv.find(x=>x.startsWith('--repo='))?.slice(7)??'../colorway');
const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',maxBuffer:16*1024*1024});
const ref=process.argv.find(x=>x.startsWith('--ref='))?.slice(6)??(process.argv.includes('--check')?JSON.parse(readFileSync('src/colorway-palettes.json','utf8')).commit:'HEAD');
const commit=git('rev-parse',ref).trim();
const files=git('ls-tree','--name-only',commit+':themes').trim().split('\n').filter(x=>/^Colorway(?:\.obt|-.+\.ovt)$/.test(x)).sort();
const themes=new Map();
for(const file of files){
 const raw=git('show',commit+':themes/'+file).replace(/\/\*[\s\S]*?\*\//g,'');
 const meta=raw.match(/@OBSThemeMeta\s*\{([^}]+)\}/)?.[1]??'';
 const attr=k=>meta.match(new RegExp('\\b'+k+':\\s*[\'"]([^\'"]+)[\'"]'))?.[1];
 const vars=Object.fromEntries(Array.from((raw.match(/@OBSThemeVars\s*\{([^}]+)\}/)?.[1]??'').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g),m=>[m[1],m[2].trim()]));
 const id=attr('id');if(!id||!attr('name')||themes.has(id))throw Error('Invalid metadata '+file);
 themes.set(id,{id,name:attr('name'),dark:attr('dark')==='true',parent:attr('extends'),vars,file});
}
function inherited(t,seen=new Set()){
 if(seen.has(t.id))throw Error('Inheritance cycle '+t.id);seen.add(t.id);
 const parent=t.parent?themes.get(t.parent):undefined;
 if(t.parent&&!parent)throw Error('Missing parent '+t.parent);
 return {...(parent?inherited(parent,seen):{}),...t.vars};
}
const roles={window:'bg_window',base:'bg_base',preview:'bg_preview',dock:'bg_dock',hover:'bg_hover',text:'text',muted:'text_muted',inactive:'text_inactive',inverse:'text_inverse',primary:'primary',primaryLight:'primary_light',input:'input_bg',inputHover:'input_bg_hover',inputBorder:'input_border',button:'button_bg',buttonHover:'button_bg_hover',selected:'list_item_bg_selected',border:'border_color',success:'success',warning:'warning',danger:'danger'};
function color(vars,key,seen=new Set()){
 if(seen.has(key))throw Error('Alias cycle '+key);seen.add(key);
 const value=vars[key]?.trim().replace(/^['"]|['"]$/g,'');
 const alias=value?.match(/^var\((--[\w-]+)\)$/);
 if(alias)return color(vars,alias[1],seen);
 // Colorway's own browser loader and legible-ink tests use CSS #RRGGBBAA.
 if(/^#[0-9a-f]{8}$/i.test(value??''))return value.toLowerCase();
 if(/^#[0-9a-f]{6}$/i.test(value??''))return value.toLowerCase();
 if(/^#[0-9a-f]{3}$/i.test(value??''))return '#'+[...value.slice(1)].map(c=>c+c).join('').toLowerCase();
 throw Error(key+' unsupported color '+value);
}
const provenance=JSON.parse(git('show',commit+':data/theme-provenance.json')).themes;
const data={source:'https://github.com/myrqyry/colorway',commit,themes:[...themes.values()].map(t=>{
 const vars=inherited(t);const palette={};
 for(const [role,key] of Object.entries(roles)){try{palette[role]=color(vars,'--'+key)}catch(e){throw Error(t.file+': '+e.message)}}
 return {id:t.file.replace(/^Colorway-?/,'').replace(/\.(obt|ovt)$/,'')||'Colorway',name:t.name,dark:t.dark,palette,credit:provenance[t.file]?{creator:provenance[t.file].creator,url:provenance[t.file].url,relation:provenance[t.file].relation,verification:provenance[t.file].verification}:null};
 }).sort((a,b)=>a.name.localeCompare(b.name,'en'))};
const output=JSON.stringify(data,null,2)+'\n',target='src/colorway-palettes.json';
if(process.argv.includes('--check')){if(readFileSync(target,'utf8')!==output)throw Error('Colorway snapshot stale');}else writeFileSync(target,output);
console.log(data.themes.length+' Colorway palettes at '+commit);
