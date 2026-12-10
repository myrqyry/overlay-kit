import assert from 'node:assert/strict';
import {test} from 'vitest';
import {fromChatbus} from '../../../src/chatbus';
import {buildSnapshots, renderSnapshot} from './snapshot';

test('snapshot projection uses normalized chat, embeds only fixture artwork and escapes text',()=>{
  const message=fromChatbus({id:'<id>',timestamp:0,user:{username:'<name>',color:'red; background:url(https://invalid.example)'},fragments:[{type:'text',text:'<script>bad</script>'},{type:'emote',text:'bad',emote:{id:'bad',code:'<bad>',url:'https://invalid.example/x.png'}}]});
  const html=renderSnapshot([message]);
  assert.ok(html.includes('&lt;name&gt;')&&html.includes('&lt;script&gt;bad&lt;/script&gt;')&&html.includes('&lt;bad&gt;'));
  assert.ok(!html.includes('invalid.example')&&!html.includes('<script>'));
});
test('stages preserve identity, remove one middle row, then clear',()=>{
  const stages=buildSnapshots();
  assert.deepEqual(stages.map(x=>x.ids),[['a','b','c'],['a','b','c','d'],['a','c','d'],[]]);
  assert.ok(stages[0].html.includes('data:image/svg+xml;base64,'));
  assert.ok(!stages[2].html.includes('data-id="b"'));
  assert.ok(!stages[3].html.includes('data-id='));
});
test('projection bounds rows and text',()=>{
  const m=fromChatbus({id:'1',timestamp:0,user:{username:'name'},fragments:[{type:'text',text:'x'.repeat(2000)}]});
  assert.throws(()=>renderSnapshot(Array(17).fill(m)));
  assert.ok(!renderSnapshot([m]).includes('x'.repeat(513)));
});
test('rejects duplicate, empty and truncated-collision identities before rendering',()=>{
  const m=(id:string)=>fromChatbus({id,timestamp:0,user:{username:'name'},fragments:[]});
  assert.throws(()=>renderSnapshot([m('a'),m('a')]));
  assert.throws(()=>renderSnapshot([m('')]));
  assert.throws(()=>renderSnapshot([m('x'.repeat(513))]));
  assert.ok(renderSnapshot([m('<a>'),m('&lt;a&gt;')]).includes('data-id="&amp;lt;a&amp;gt;"'));
});
