import {expect,it} from 'vitest';
import {mountInspectorNavigation} from '../src/inspector-navigation';
it('switches mounted inspector panels with roving keyboard focus',()=>{
 const root=document.createElement('div');
 root.innerHTML='<nav role="tablist"><button data-inspector-tab="design">Design</button><button data-inspector-tab="test">Test</button><button data-inspector-tab="output">Output</button></nav><section data-inspector-panel="design"><input value="keep"></section><section data-inspector-panel="test"></section><section data-inspector-panel="output"></section>';
 document.body.append(root);
 try{
 const nav=mountInspectorNavigation(root);
 const tabs=Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
 const panels=Array.from(root.querySelectorAll<HTMLElement>('section'));
 const field=panels[0]!.firstElementChild as HTMLInputElement;
 expect(nav.active()).toBe('design');
 expect(panels.map(p=>p.hidden)).toEqual([false,true,true]);
 tabs[1]!.click();
 expect(nav.active()).toBe('test');
 expect(tabs.map(t=>t.tabIndex)).toEqual([-1,0,-1]);
 expect(tabs[1]!.getAttribute('aria-selected')).toBe('true');
 tabs[1]!.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}));
 expect(nav.active()).toBe('output');
 expect(document.activeElement).toBe(tabs[2]);
 tabs[2]!.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
 expect(nav.active()).toBe('design');
 expect(panels[0]!.firstElementChild).toBe(field);
 expect(field.value).toBe('keep');
 }finally{root.remove();}
});
