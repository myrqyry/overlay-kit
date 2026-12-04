export const OVERLAY_LOCALES=['en','es','ja','de','fr','pt-BR','ko'] as const;
export type OverlayLocale=typeof OVERLAY_LOCALES[number];
export type TimestampLocale=OverlayLocale|'system';
export const LOCALE_CHOICES=OVERLAY_LOCALES.map((value,i)=>({value,label:['English','Español','日本語','Deutsch','Français','Português (Brasil)','한국어'][i]!}));
export function normalizeLocale(value:unknown):OverlayLocale{return OVERLAY_LOCALES.includes(value as OverlayLocale)?value as OverlayLocale:'en';}
const integers=new Map<OverlayLocale,Intl.NumberFormat>();
export function eventInteger(value:number,locale:OverlayLocale='en'):string{
 const key=normalizeLocale(locale);
 let format=integers.get(key);
 if(!format){format=new Intl.NumberFormat(key,{maximumFractionDigits:0});integers.set(key,format);}
 return format.format(value);
}
