"""Render static raster art through real retained CPU and GPU ABI and check pixels."""
import ctypes as C
import base64,io,sys,re,json,os,subprocess,time
from pathlib import Path
from PIL import Image
import numpy as np
from snapshot_pixels import W,H,check

lib=C.CDLL(sys.argv[1])
uuid=bytes.fromhex(sys.argv[2].replace('-',''))
for name in ('blitz_gpu_open_sized','blitz_probe_session_new'):
    fn=getattr(lib,name);fn.restype=C.c_void_p
    fn.argtypes=[C.c_void_p,C.c_uint32,C.c_uint32] if 'gpu' in name else [C.c_uint32,C.c_uint32]
for name in ('blitz_gpu_close','blitz_probe_session_free'):
    getattr(lib,name).argtypes=[C.c_void_p]
for name in ('blitz_gpu_retained_rgba','blitz_probe_session_render'):
    fn=getattr(lib,name);fn.argtypes=[C.c_void_p,C.c_char_p,C.c_size_t,C.c_void_p,C.c_size_t];fn.restype=C.c_int
mixed=len(sys.argv)>5 and sys.argv[5]=="mixed"
churn=int(sys.argv[6]) if len(sys.argv)>6 else 70
assert 1<=churn<=2048
def png(color):
    out=io.BytesIO()
    if mixed and color==(25,205,185,255):
        im=Image.new('P',(17,17),1);im.putpalette([0,0,0,25,205,185]+[0,0,0]*254);im.putpixel((0,0),0)
        im.save(out,format='PNG',bits=1,transparency=0);mime='png'
    elif mixed:
        im=Image.new('RGBA',(17,17),color);im.putpixel((0,0),(0,0,0,0));im.save(out,format='WEBP',lossless=True);mime='webp'
    else:
        Image.new('RGBA',(16,16),color).save(out,format='PNG');mime='png'
    return 'data:image/'+mime+';base64,'+base64.b64encode(out.getvalue()).decode()
def replace(match):
    kind=match.group(1)
    return 'class="'+kind+'" src="'+png((25,205,185,255) if kind=='badge' else (240,40,180,255))+'"'
fixtures=Path(sys.argv[3]);rows=[]
for n in (0,1,2,3,0):
    html=(fixtures/f'stage-{n}.html').read_text()
    html=re.sub(r'class="(badge|emote)" src="data:image/svg\+xml;base64,[^"]+"',replace,html)
    rows.append((n,html.encode()))
for mode in (sys.argv[4],):
    ctx=lib.blitz_gpu_open_sized(uuid,W,H) if mode=='gpu' else lib.blitz_probe_session_new(W,H)
    assert ctx,mode
    render=lib.blitz_gpu_retained_rgba if mode=='gpu' else lib.blitz_probe_session_render
    close=lib.blitz_gpu_close if mode=='gpu' else lib.blitz_probe_session_free
    pixels=np.empty((H,W,4),dtype=np.uint8)
    try:
        for n,html in rows:
            assert render(ctx,html,len(html),pixels.ctypes.data,pixels.nbytes)==0
            check(Image.fromarray(pixels),n)
            if n!=3:
                assert np.count_nonzero(np.all(pixels==[240,40,180,255],axis=-1))>100,(mode,n)
        # Churn >64 distinct artwork values through one retained document.
        html=rows[0][1].decode()
        old=re.search(r'class="emote" src="([^"]+)"',html).group(1)
        samples=[];start=time.monotonic()
        for i in range(churn):
            color=(100+i%156,30+i//156,220,255)
            changed=html.replace(old,png(color)).encode()
            assert render(ctx,changed,len(changed),pixels.ctypes.data,pixels.nbytes)==0
            assert np.count_nonzero(np.all(pixels==color,axis=-1))>100,(mode,i)
            if churn>70 and (i==0 or (i+1)%64==0 or i+1==churn):
                import psutil
                pss=round(psutil.Process().memory_full_info().pss/1048576,2)
                vram=None
                if mode=='gpu':
                    result=subprocess.run(['nvidia-smi','--query-compute-apps=pid,used_gpu_memory','--format=csv,noheader,nounits'],capture_output=True,text=True,timeout=3)
                    if result.returncode==0:
                        for line in result.stdout.splitlines():
                            fields=line.split(',')
                            if len(fields)==2 and fields[0].strip()==str(os.getpid()) and fields[1].strip().isdigit():vram=int(fields[1])
                sample={'changes':i+1,'pss_mib':pss,'compute_vram_mib':vram}
                samples.append(sample);print('ART CHURN',json.dumps(sample),flush=True)
        if samples:print('ART CHURN SUMMARY',json.dumps({'seconds':round(time.monotonic()-start,2),'samples':samples}),flush=True)
        print(f'PASS: {mode} {"mixed PNG/WebP" if mixed else "PNG"} 5 raster scene checks + {churn} retained artwork changes')
    finally:close(ctx)
