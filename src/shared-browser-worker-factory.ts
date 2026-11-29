// Vite recognizes this static constructor and emits the shared worker chunk.
export const createSharedBrowserWorker=()=>new SharedWorker(new URL('./shared-browser-worker.ts',import.meta.url),{type:'module',name:'overlay-kit-public-chat-v1'});
