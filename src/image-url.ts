/** Same URL policy for DOM and canvas artwork. Absolute HTTP(S) URLs can
 * also be checked in the transport-neutral world without a document. */
export function safeImageUrl(input:string):string|undefined{
  try {
    const url=new URL(input,typeof document==='undefined'?undefined:document.baseURI);
    return url.protocol==='http:'||url.protocol==='https:'?url.href:undefined;
  }catch{return undefined;}
}
