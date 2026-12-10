import {mountOverlaySource} from './overlay-source-runtime';
import type {OverlayEditorView} from '../src/options';
const root=document.getElementById('overlay-root');
if(!root)throw Error('Overlay root is missing');
const view=document.body.dataset.view;
if(view!=='wall'&&view!=='chat'&&view!=='avatars'&&view!=='events')throw Error('Overlay view is missing');
const portable=import.meta.env.VITE_OVERLAY_PORTABLE==='1';
const runtime=mountOverlaySource({root,surface:document.body,view:view as OverlayEditorView,sourceSearch:portable?document.body.dataset.portableQuery??'':location.search});
window.addEventListener('pagehide',runtime.dispose,{once:true});
