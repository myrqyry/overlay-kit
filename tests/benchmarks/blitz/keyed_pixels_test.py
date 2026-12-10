"""Compare keyed mutation against fresh real Blitz renders under bounded churn."""
import ctypes, pathlib, random, sys, time
from snapshot_pixels import W,H
work=pathlib.Path(sys.argv[1]);lib=ctypes.CDLL(str(work/'probe/target/debug/liboverlay_blitz_probe.so'))
new=lib.blitz_probe_session_new;new.argtypes=[ctypes.c_uint32,ctypes.c_uint32];new.restype=ctypes.c_void_p
render=lib.blitz_probe_session_render;render.argtypes=[ctypes.c_void_p,ctypes.c_char_p,ctypes.c_size_t,ctypes.c_void_p,ctypes.c_size_t];render.restype=ctypes.c_int
fresh=lib.blitz_probe_snapshot_rgba;fresh.argtypes=[ctypes.c_char_p,ctypes.c_size_t,ctypes.c_void_p,ctypes.c_size_t,ctypes.c_uint32,ctypes.c_uint32];fresh.restype=ctypes.c_int
free=lib.blitz_probe_session_free;free.argtypes=[ctypes.c_void_p];free.restype=None
html=(work/'snapshots/stage-1.html').read_bytes();start,body=html.split(b'<div class="panel">',1);end=b'</div></body></html>';assert body.endswith(end)
rows=[b'<div class="row" data-id="'+r for r in body[:-len(end)].split(b'<div class="row" data-id="')[1:]];assert len(rows)==4
encode=lambda rs:start+b'<div class="panel">'+b''.join(rs)+end
ctx=new(W,H);assert ctx;out=ctypes.create_string_buffer(W*H*4);reference=ctypes.create_string_buffer(W*H*4)
rng=random.Random(19);timings=[];count=0
try:
    # Add, targeted deletion, move, edit a row, artwork replacement, clear, restore.
    edited=rows[0].replace(b'Mira',b'Edited name'); artwork=rows[1].replace(b'data-id="b"',b'data-id="a"')
    cases=[rows[:3],rows,[rows[0],rows[2],rows[3]],[rows[3],rows[0],rows[2]],[rows[3],edited,rows[2]],[rows[3],artwork,rows[2]],[],rows]
    for i in range(20):
        sample=rng.sample(rows,rng.randrange(5));cases.append(sample)
    for rs in cases:
        data=encode(rs);t=time.monotonic();assert render(ctx,data,len(data),out,len(out))==0;timings.append((time.monotonic()-t)*1000)
        assert fresh(data,len(data),reference,len(reference),W,H)==0
        if out.raw!=reference.raw:
            from PIL import Image,ImageChops
            a=Image.frombytes('RGBA',(W,H),out.raw);b=Image.frombytes('RGBA',(W,H),reference.raw)
            a.save(work/'keyed-mismatch.png');b.save(work/'keyed-reference.png')
            raise AssertionError(('pixel mismatch',count,ImageChops.difference(a,b).convert('RGB').getbbox()))
        count+=1
    before=out.raw
    for malformed in [encode([rows[0],rows[0]]),encode([rows[0].replace(b'data-id="a"',b'data-id=""')]),encode([b'invalid row'])]:
        assert render(ctx,malformed,len(malformed),out,len(out))==1
        assert out.raw==before
    data=encode(cases[-1]);assert render(ctx,data,len(data),out,len(out))==0 and out.raw==before
    print(f'PASS: {count} keyed updates byte-identical to fresh renders; invalid frames preserve output; warm update median {sorted(timings[1:])[len(timings[1:])//2]:.2f} ms',flush=True)
finally:free(ctx)
