/** One lazy ICU grapheme segmenter per loaded runtime, shared by text renderers.
 * Callers retain their own fallback policies for older embedded browsers. */
let cached:Intl.Segmenter|undefined;

export function getGraphemeSegmenter():Intl.Segmenter|undefined {
  if(typeof Intl.Segmenter!=='function')return undefined;
  return cached??=new Intl.Segmenter(undefined,{granularity:'grapheme'});
}
