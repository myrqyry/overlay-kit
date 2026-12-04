import type {EventAlert} from './events';
import {eventInteger,normalizeLocale,OVERLAY_LOCALES,type OverlayLocale} from './overlay-locale';

// Compact event wording is intentional: actor, event and only known evidence.
// English keeps the established complete sentences. Other packs use localized
// titles and compact, readable evidence labels (no inferred plural/count).
const phrases={
 subscription:['Subscription','Nueva suscripción','新規サブスク','Neues Abo','Nouvel abonnement','Nova inscrição','새 구독'],
 resub:['Resubscription','Renovación de suscripción','サブスク継続','Abo-Verlängerung','Renouvellement','Renovação de inscrição','구독 갱신'],
 gift:['Gift subscriptions','Suscripciones regaladas','サブスクギフト','Geschenk-Abos','Abonnements offerts','Inscrições de presente','구독 선물'],
 raid:['Incoming raid','Raid entrante','レイド','Eingehender Raid','Raid entrant','Raid recebido','레이드'],
 follow:['New follower','Nuevo seguidor','新規フォロー','Neuer Follower','Nouvel abonné','Novo seguidor','새 팔로워'],
 cheer:['Bits cheer','Cheer de Bits','Bits チアー','Bits-Cheer','Cheer de Bits','Cheer de Bits','Bits 응원'],
 donation:['Donation','Donación','寄付','Spende','Don','Doação','기부'],
 charity:['Charity donation','Donación benéfica','チャリティー寄付','Wohltätigkeitsspende','Don caritatif','Doação beneficente','자선 기부'],
 reward:['Channel reward','Recompensa del canal','チャンネル報酬','Kanalbelohnung','Récompense de chaîne','Recompensa do canal','채널 보상'],
 power:['Power-up','Potenciador','パワーアップ','Power-up','Power-up','Power-up','파워업'],
 kicks:['Kicks gift','Regalo de Kicks','Kicks ギフト','Kicks-Geschenk','Cadeau de Kicks','Presente de Kicks','Kicks 선물'],
 tiktok:['TikTok gift','Regalo de TikTok','TikTok ギフト','TikTok-Geschenk','Cadeau TikTok','Presente do TikTok','TikTok 선물'],
 shoutout:['Incoming shoutout','Mención recibida','シャウトアウト受信','Erhaltener Shoutout','Shoutout reçu','Shoutout recebido','샤라웃 받음'],
 outgoing:['Outgoing shoutout','Mención enviada','シャウトアウト送信','Gesendeter Shoutout','Shoutout envoyé','Shoutout enviado','샤라웃 보냄'],
 ad:['Ad break started','Pausa publicitaria iniciada','広告休憩開始','Werbepause gestartet','Pause publicitaire lancée','Intervalo comercial iniciado','광고 시작'],
 batchGift:['Gift notifications','Notificaciones de regalos','ギフト通知','Geschenk-Meldungen','Notifications de cadeaux','Notificações de presentes','선물 알림'],
 batchFollow:['New followers','Nuevos seguidores','新規フォロー','Neue Follower','Nouveaux abonnés','Novos seguidores','새 팔로워'],
 anonymous:['An anonymous viewer','Un espectador anónimo','匿名の視聴者','Anonymer Zuschauer','Un spectateur anonyme','Espectador anônimo','익명 시청자'],
 someone:['A viewer','Un espectador','視聴者','Ein Zuschauer','Un spectateur','Um espectador','시청자'],
 viewers:['Viewers','Espectadores','視聴者数','Zuschauer','Spectateurs','Espectadores','시청자 수'],
 subscriptions:['Subscriptions','Suscripciones','サブスク数','Abos','Abonnements','Inscrições','구독 수'],
 months:['Months','Meses','月数','Monate','Mois','Meses','개월'],
 seconds:['Seconds','Segundos','秒数','Sekunden','Secondes','Segundos','초'],
 gifts:['Gifts','Regalos','ギフト数','Geschenke','Cadeaux','Presentes','선물 수'],
 notifications:['Notifications','Notificaciones','通知数','Meldungen','Notifications','Notificações','알림 수'],
 largest:['Largest reported batch','Mayor lote informado','報告された最大バッチ','Größte gemeldete Gruppe','Plus grand lot signalé','Maior lote informado','보고된 최대 묶음'],
} as const;
export type EventWordingKind='subscription'|'resub'|'gift'|'raid'|'follow'|'cheer'|'donation'|'charity'|'reward'|'power'|'kicks'|'tiktok'|'shoutout'|'outgoing'|'ad'|'batchFollow';
export interface EventWording{kind:EventWordingKind;actor:string;anonymous:boolean;charityName?:string;rewardName?:string;batch?:boolean}
export function localizedAlert(alert:EventAlert,locale:OverlayLocale):{title:string;message:string}{
 const key=normalizeLocale(locale),w=alert.wording;
 if(key==='en'||!w)return {title:alert.title,message:alert.message};
 const index=OVERLAY_LOCALES.indexOf(key);
 const t=(name:keyof typeof phrases)=>phrases[name][index]!;
 const v=alert.values??{},title=t(w.kind==='gift'&&w.batch?'batchGift':w.kind);
 const actor=w.anonymous?t('anonymous'):w.actor||t('someone');
 const parts:string[]=[];
 const number=(raw:string|undefined,label:string)=>{
  if(raw!==undefined&&/^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw)))parts.push(label+': '+eventInteger(Number(raw),key));
 };
 if(w.kind!=='ad'&&w.kind!=='batchFollow'&&w.kind!=='outgoing')parts.push(actor);
 parts.push(title);
 switch(w.kind){
  case 'raid':number(v.count,t('viewers'));break;
  case 'resub':number(v.months,t('months'));break;
  case 'gift':
   if(w.batch){number(v.notifications,t('notifications'));number(alert.thresholdCount===undefined?undefined:String(alert.thresholdCount),t('largest')+' ('+t('subscriptions')+')');}
   else number(v.count,t('subscriptions'));
   break;
  case 'cheer':number(v.bits,'Bits');if(w.batch)number(v.notifications,t('notifications'));break;
  case 'batchFollow':number(v.notifications,t('notifications'));break;
  case 'charity':if(w.charityName)parts.push(w.charityName); // fall through
  case 'donation':if(v.amount&&v.currency)parts.push(v.amount+' '+v.currency);break;
  case 'reward':case 'power':if(w.rewardName)parts.push(w.rewardName);if(w.kind==='power')number(v.bits,'Bits');break;
  case 'kicks':if(v.gift)parts.push(v.gift);number(v.kicks,'Kicks');break;
  case 'tiktok':number(v.count,t('gifts'));break;
  case 'outgoing':if(v.target)parts.push(v.target);break;
  case 'ad':number(v.duration,t('seconds'));break;
 }
 return {title,message:parts.join(' · ')};
}
