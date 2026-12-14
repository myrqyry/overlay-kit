import {describe,expect,it} from 'vitest';
import {chooseChatFitScale} from '../src/chat-text-fit';
import {normalizeOptions,readOptions,writeOptions,isOptionApplicable} from '../src/options';

describe('adaptive chat typography',()=>{
 const measure=(percent:number)=>30+percent*2;
 it('preserves defaults and fits only within the readable range',()=>{
  expect(chooseChatFitScale(measure,220,{chatTextFit:'off'})).toBe(100);
  expect(chooseChatFitScale(measure,220,{chatTextFit:'shrink'})).toBe(95);
  expect(chooseChatFitScale(measure,209,{chatTextFit:'shrink'})).toBe(100);
  expect(chooseChatFitScale(measure,220,{chatTextFit:'shrink',chatFitMin:96})).toBe(100);
  expect(chooseChatFitScale(measure,400,{chatTextFit:'shrink'})).toBe(100);
 });
 it('grows only when permitted and never exceeds the configured maximum',()=>{
  expect(chooseChatFitScale(measure,245,{chatTextFit:'both'})).toBe(107);
  expect(chooseChatFitScale(measure,400,{chatTextFit:'grow'})).toBe(110);
  expect(chooseChatFitScale(measure,220,{chatTextFit:'grow'})).toBe(100);
  expect(chooseChatFitScale(measure,400,{chatTextFit:'both',chatFitMax:104})).toBe(104);
  expect(chooseChatFitScale(measure,0,{chatTextFit:'both'})).toBe(100);
 });
 it('bounds invalid direct renderer settings and avoids invalid measurements',()=>{
  expect(chooseChatFitScale(measure,180,{chatTextFit:'shrink',chatFitMin:-100})).toBe(75);
  expect(chooseChatFitScale(measure,400,{chatTextFit:'grow',chatFitMax:1000})).toBe(125);
  expect(chooseChatFitScale(()=>NaN,400,{chatTextFit:'both'})).toBe(100);
 });
 it('roundtrips chat settings and hides irrelevant controls',()=>{
  const options=normalizeOptions({chatTextFit:'both',chatFitMin:88,chatFitMax:115});
  expect(readOptions(writeOptions(options,'chat'),'chat')).toMatchObject({chatTextFit:'both',chatFitMin:88,chatFitMax:115});
  expect(normalizeOptions({})).toMatchObject({chatTextFit:'off',chatFitMin:90,chatFitMax:110});
  expect(isOptionApplicable('chatFitMin',options)).toBe(true);
  expect(isOptionApplicable('chatFitMax',{...options,chatTextFit:'shrink'})).toBe(false);
  expect(isOptionApplicable('chatTextFit',{...options,chatLayout:'danmaku'})).toBe(false);
 });
});
