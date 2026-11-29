// Experimental wall solver: no allocator, imports, dependencies or per-body
// JS calls. The host owns one synchronous batch at a time and finite bodies.
const CAPACITY: usize = 1024;
const RESTITUTION: f64 = 0.9;
#[repr(C)]
#[derive(Clone, Copy)]
struct Body { x: f64, y: f64, vx: f64, vy: f64, width: f64, height: f64 }
const EMPTY: Body = Body { x: 0., y: 0., vx: 0., vy: 0., width: 0., height: 0. };
static mut BODIES: [Body; CAPACITY] = [EMPTY; CAPACITY];

#[no_mangle]
pub extern "C" fn capacity() -> usize { CAPACITY }
#[no_mangle]
pub extern "C" fn body_ptr() -> *mut f64 { std::ptr::addr_of_mut!(BODIES).cast() }

fn contain(b: &mut Body, w: f64, h: f64) {
    let max_x = (w - b.width).max(0.);
    let max_y = (h - b.height).max(0.);
    if max_x == 0. { b.x = 0.; b.vx = 0.; }
    else if b.x < 0. { b.x = 0.; b.vx = b.vx.abs(); }
    else if b.x > max_x { b.x = max_x; b.vx = -b.vx.abs(); }
    if max_y == 0. { b.y = 0.; b.vy = 0.; }
    else if b.y < 0. { b.y = 0.; b.vy = b.vy.abs(); }
    else if b.y > max_y { b.y = max_y; b.vy = -b.vy.abs(); }
}
#[no_mangle]
pub extern "C" fn advance(n: usize, w: f64, h: f64, seconds: f64) -> u32 {
    if n > CAPACITY { return 0; }
    if !(w > 0. && h > 0.) { return 1; }
    // The exported memory is accessed only synchronously on one JS thread.
    let bodies = unsafe { std::slice::from_raw_parts_mut(std::ptr::addr_of_mut!(BODIES).cast::<Body>(), n) };
    let dt = if seconds.is_finite() { seconds.clamp(0., 0.05) } else { 0. };
    for b in bodies.iter_mut() {
        b.x += b.vx * dt; b.y += b.vy * dt; contain(b,w,h);
    }
    let mut order = [0usize; CAPACITY];
    for _ in 0..2 {
        for (i, v) in order[..n].iter_mut().enumerate() { *v = i; }
        // Tie-breaking by original index exactly matches stable JS sort.
        order[..n].sort_unstable_by(|&a,&b| bodies[a].x.partial_cmp(&bodies[b].x).unwrap().then(a.cmp(&b)));
        for i in 0..n {
            let ai = order[i];
            for &bi in &order[i+1..n] {
                let (a,b) = if ai < bi {
                    let (left,right)=bodies.split_at_mut(bi);
                    (&mut left[ai],&mut right[0])
                } else {
                    let (left,right)=bodies.split_at_mut(ai);
                    (&mut right[0],&mut left[bi])
                };
                if b.x >= a.x + a.width { break; }
                let ox=(a.x+a.width).min(b.x+b.width)-a.x.max(b.x);
                let oy=(a.y+a.height).min(b.y+b.height)-a.y.max(b.y);
                if ox<=0. || oy<=0. { continue; }
                if ox<oy {
                    let direction=if a.x+a.width/2.<=b.x+b.width/2. {1.}else{-1.};
                    a.x-=ox*direction*0.5; b.x+=ox*direction*0.5;
                    if (a.vx-b.vx)*direction>0. {
                        let (av,bv)=(a.vx,b.vx);
                        a.vx=(av+bv-RESTITUTION*(av-bv))/2.;
                        b.vx=(av+bv+RESTITUTION*(av-bv))/2.;
                    }
                } else {
                    let direction=if a.y+a.height/2.<=b.y+b.height/2. {1.}else{-1.};
                    a.y-=oy*direction*0.5; b.y+=oy*direction*0.5;
                    if (a.vy-b.vy)*direction>0. {
                        let (av,bv)=(a.vy,b.vy);
                        a.vy=(av+bv-RESTITUTION*(av-bv))/2.;
                        b.vy=(av+bv+RESTITUTION*(av-bv))/2.;
                    }
                }
            }
        }
        for b in bodies.iter_mut() {contain(b,w,h);}
    }
    1
}
