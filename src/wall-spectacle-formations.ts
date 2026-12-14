// Pure, bounded geometry shared by finite Wall command choreographies.
// Authored 3×5 bitmap alphabet; each cell is one emote, not arbitrary markup.
const FONT:Record<string,string>={
 A:'010/101/111/101/101',B:'110/101/110/101/110',C:'111/100/100/100/111',
 D:'110/101/101/101/110',E:'111/100/110/100/111',F:'111/100/110/100/100',
 G:'111/100/101/101/111',H:'101/101/111/101/101',I:'111/010/010/010/111',
 J:'001/001/001/101/111',K:'101/101/110/101/101',L:'100/100/100/100/111',
 M:'101/111/111/101/101',N:'101/111/111/111/101',O:'111/101/101/101/111',
 P:'110/101/110/100/100',Q:'111/101/101/111/001',R:'110/101/110/101/101',
 S:'111/100/111/001/111',T:'111/010/010/010/010',U:'101/101/101/101/111',
 V:'101/101/101/101/010',W:'101/101/111/111/101',X:'101/101/010/101/101',
 Y:'101/101/010/010/010',Z:'111/001/010/100/111',
 '0':'111/101/101/101/111','1':'010/110/010/010/111','2':'111/001/111/100/111',
 '3':'111/001/111/001/111','4':'101/101/111/001/001','5':'111/100/111/001/111',
 '6':'111/100/111/101/111','7':'111/001/010/010/010','8':'111/101/111/101/111','9':'111/101/111/001/111',
};
export function normalizeFormationText(value:unknown):string|undefined{
 if(typeof value!=='string'||value.length>64)return;
 const trimmed=value.trim();
 if(!/^[A-Za-z0-9]{1,4}$/.test(trimmed))return;
 return trimmed.toUpperCase();
}
export function textFormation(value:unknown){
 const text=normalizeFormationText(value)??'GG',columns=text.length*4-1;
 const slots:(readonly [number,number])[]=[];
 for(const [i,letter] of Array.from(text).entries()){
  for(const [y,row] of FONT[letter]!.split('/').entries()){
   for(const [x,bit] of Array.from(row).entries()){
    if(bit==='1')slots.push([i*4+x-(columns-1)/2,y-2]);
   }
  }
 }
 return {text,columns,slots};
}
export const FORMATION_COUNTS={pinball:24,dance:24,orbit:24} as const;
export type FormationAction=keyof typeof FORMATION_COUNTS;
export const isFormationAction=(value:string):value is FormationAction=>Object.prototype.hasOwnProperty.call(FORMATION_COUNTS,value);
const TAU=2*Math.PI;
// Triangle-wave reflections have exact extrema at integer sample positions.
const reflect=(step:number,halfPeriod:number)=>1-2*Math.abs(((step%(2*halfPeriod))+2*halfPeriod)%(2*halfPeriod)/halfPeriod-1);
export function formationPose(effect:FormationAction,i:number,t:number):readonly [number,number,number,number]{
 if(effect==='pinball'){
  const k=t*16,x=reflect(k+(i%8),4),y=reflect(k+Math.floor(i/3),8);
  // Four slightly different lanes prevent the whole burst overlapping.
  return [50+x*(35-(i%3)*6),50+y*(39-(i%4)*5),k*45*(i%2?1:-1),.72+(i%3)*.12];
 }
 if(effect==='dance'){
  const col=i%6,row=Math.floor(i/6),sway=Math.sin(TAU*t*2),hop=Math.abs(Math.sin(TAU*t*2+row*Math.PI/4));
  return [50+(col-2.5)*13+sway*4,50+(row-1.5)*17-hop*7,sway*18,.94+hop*.12];
 }
 if(i===0)return [50,50,0,1.9+.12*Math.sin(TAU*t*2)];
 const inner=i<=8,angle=(inner?(i-1)/8:(i-9)/15)*TAU+(inner?1:-1)*t*TAU;
 const radius=inner?19:36,depth=Math.sin(angle);
 return [50+Math.cos(angle)*radius,50+depth*radius*.52,0,(inner?.82:.72)*(1+depth*.28)];
}
