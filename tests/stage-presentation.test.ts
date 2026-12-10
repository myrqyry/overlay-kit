import {expect,it} from 'vitest';
import {normalizeStagePresentation,stageChildURL} from '../src/stage-live-layout';
import {createStageSnapshot,readStageSnapshot,stageSnapshotURL} from '../src/stage-source';
const base='http://127.0.0.1:8080/';
const presentation={enabled:['chat'],appearance:{wall:'',avatars:'',chat:'font=36&source=twitch:other&live=0&token=secret&preview=1',events:''}};
it('validates bounded presentation and preserves only view-specific appearance',()=>{
 const clean=normalizeStagePresentation(presentation)!;
 expect(clean).toEqual({enabled:['chat'],appearance:{wall:'',avatars:'',chat:'font=36',events:''}});
 expect(normalizeStagePresentation({...presentation,enabled:['chat','chat']})).toBeNull();
 expect(normalizeStagePresentation({...presentation,enabled:['evil']})).toBeNull();
 expect(normalizeStagePresentation({...presentation,appearance:{chat:'font=36'}})).toBeNull();
 expect(normalizeStagePresentation({...presentation,enabled:[]})).not.toBeNull();
});
it('retains disabled definitions in live fallback and preserves the original source selection on appearance changes',()=>{
 const snapshot=createStageSnapshot(base,[{view:'chat',url:'chat.html?font=24&source=twitch:room&live=0',enabled:false}]);
 const restored=readStageSnapshot(new URL(stageSnapshotURL(base,snapshot)).hash)!;
 expect(restored.version).toBe(2);
 expect(restored.layers[0]?.enabled).toBe(false);
 expect(readStageSnapshot('#stage='+encodeURIComponent(JSON.stringify({...restored,version:1})))).toBeNull();
 const child=new URL(stageChildURL(base,restored.layers[0]!,'font=36'));
 expect(child.searchParams.get('font')).toBe('36');
 expect(child.searchParams.get('source')).toBe('twitch:room');
 expect(child.searchParams.get('live')).toBe('0');
 expect(child.searchParams.get('stageChild')).toBe('1');
 expect(child.searchParams.has('preview')).toBe(false);
});
