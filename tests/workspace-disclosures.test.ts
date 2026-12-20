import {describe,expect,it,vi} from 'vitest';
import {createWorkspaceDisclosures} from '../src/workspace-disclosures';

const section=(open=false)=>{const element=document.createElement('details');element.open=open;return element;};
const toggle=(element:HTMLDetailsElement,open:boolean)=>{element.open=open;element.dispatchEvent(new Event('toggle'));};

describe('workspace disclosure preferences',()=>{
 it('restores both explicit collapsed defaults and expanded sections after reload',()=>{
  let saved:unknown=null;
  const create=()=>createWorkspaceDisclosures(()=>saved,value=>{saved=value;});
  const first=create(),movement=section(true),content=section(false);
  first.register('Wall • Movement',movement);first.register('Wall • Content',content);
  toggle(movement,false);toggle(content,true);
  const second=create(),nextMovement=section(true),nextContent=section(false);
  second.register('Wall • Movement',nextMovement);second.register('Wall • Content',nextContent);
  expect(nextMovement.open).toBe(false);expect(nextContent.open).toBe(true);
 });
 it('reveals matching search results without replacing the saved preference',()=>{
  let saved:unknown={'section:Wall • Content':false};
  const state=createWorkspaceDisclosures(()=>saved,value=>{saved=value;});
  const content=section(true);state.register('section:Wall • Content',content);
  expect(content.open).toBe(false);
  state.reveal(content,true);content.dispatchEvent(new Event('toggle'));
  expect(content.open).toBe(true);expect(saved).toEqual({'section:Wall • Content':false});
  state.flush();state.reveal(content,false);
  expect(content.open).toBe(false);
 });
 it('preserves independent nested controls and changes before pagehide',()=>{
  let saved:unknown=null;
  const state=createWorkspaceDisclosures(()=>saved,value=>{saved=value;});
  const chat=section(),wall=section();state.register('builder:chat',chat);state.register('builder:wall',wall);
  chat.open=true;state.flush();
  expect(saved).toEqual({'builder:chat':true});expect(wall.open).toBe(false);
 });
 it('keeps working with invalid or unavailable storage',()=>{
  const state=createWorkspaceDisclosures(()=>({panel:'false'}),()=>{throw Error('blocked');});
  const panel=section(true);state.register('panel',panel);expect(panel.open).toBe(true);
  expect(()=>toggle(panel,false)).not.toThrow();
  const second=section();state.register('another',second);expect(second.open).toBe(false);
 });
 it('does not save programmatic changes and preserves explicit toggles during search',()=>{
  const write=vi.fn();const state=createWorkspaceDisclosures(()=>null,write);
  const panel=section();state.register('panel',panel);
  state.reveal(panel,true);panel.dispatchEvent(new Event('toggle'));expect(write).not.toHaveBeenCalled();
  toggle(panel,false);toggle(panel,true);state.reveal(panel,false);
  expect(panel.open).toBe(true);expect(write).toHaveBeenLastCalledWith({panel:true});
 });
});
