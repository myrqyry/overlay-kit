import {expect,it} from 'vitest';
import {DEFAULT_OPTIONS,normalizeOptions} from '../src/options';
import {readCueEditorDraft,planCueEditorChange} from '../src/stage-cue-editor';
const current={wall:normalizeOptions({...DEFAULT_OPTIONS,wallCueGroup:7,wallTriggerRules:'raid -> spotlight 8s'}),chat:normalizeOptions({...DEFAULT_OPTIONS,chatCueGroup:3,chatTriggerRules:'!hello -> pulse @any 5s'}),avatars:DEFAULT_OPTIONS,events:DEFAULT_OPTIONS};
it('preserves mismatched groups until explicitly unified and changes only choreography fields',()=>{
 const draft=readCueEditorDraft(current);
 expect(draft).toMatchObject({group:7,mixed:true,participants:{wall:true,chat:true,avatars:false,events:false}});
 const result=planCueEditorChange(current,{...draft,participants:{wall:true,chat:true,avatars:true,events:false}});
 expect(result.errors).toEqual([]);
 expect(result.next.chat).toEqual({...current.chat,chatCueGroup:7});
 expect(result.next.avatars).toEqual({...current.avatars,avatarCueGroup:7});
 expect(result.next.events).toBe(current.events);
 expect(result.next.wall).toBe(current.wall);
});
it('rejects invalid rules and group without partial changes; disabling coordination retains rules',()=>{
 const draft=readCueEditorDraft(current);
 expect(planCueEditorChange(current,{...draft,group:0,rules:'bad syntax'}).errors.length).toBeGreaterThan(0);
 expect(planCueEditorChange(current,{...draft,rules:'bad syntax'}).next).toBe(current);
 const result=planCueEditorChange(current,{...draft,participants:{wall:false,chat:false,avatars:false,events:false}});
 expect(result.next.wall.wallCueGroup).toBe(0);
 expect(result.next.wall.wallTriggerRules).toBe(current.wall.wallTriggerRules);
});
