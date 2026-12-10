/** Numeric-only bounded presentation settings. No user-supplied CSS or HTML. */
export interface NativePresentation {responsive:boolean;rows:number;font:number;gap:number;opacity:number}
export function parseNativePresentation(raw='0,4,18,8,50'):NativePresentation{
 const parts=raw.split(',');
 if(parts.length!==5||parts.some(p=>!/^(?:0|[1-9][0-9]{0,2})$/.test(p)))throw new RangeError('Invalid native presentation');
 const [responsive,rows,font,gap,opacity]=parts.map(Number);
 if(responsive>1||rows<1||rows>8||font<12||font>24||gap>24||opacity>100)throw new RangeError('Invalid native presentation');
 return {responsive:responsive===1,rows,font,gap,opacity};
}
