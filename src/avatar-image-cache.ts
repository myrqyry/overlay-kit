import {safeImageUrl} from './image-url';

/** Per-scene bounded LRU; retain pending and failed entries so animation
 * frames do not repeatedly create requests. No pixel reads or CORS changes. */
export function createAvatarImageCache(capacity=96,factory=()=>document.createElement('img')){
  const limit=Number.isFinite(capacity)?Math.max(1,Math.min(128,Math.floor(capacity))):96;
  const images=new Map<string,HTMLImageElement>();
  function release(img:HTMLImageElement){img.removeAttribute('src');}
  return {
    get(input:string){
      if(typeof input!=='string'||!input.trim()||input.length>2048)return;
      const url=safeImageUrl(input);
      if(!url)return;
      let image=images.get(url);
      if(image){images.delete(url);images.set(url,image);}
      else{
        if(images.size>=limit){
          const key=images.keys().next().value!;
          release(images.get(key)!);images.delete(key);
        }
        image=factory();image.decoding='async';image.src=url;images.set(url,image);
      }
      return image.complete&&image.naturalWidth>0&&image.naturalHeight>0?image:undefined;
    },
    clear(){for(const image of images.values())release(image);images.clear();},
  };
}
