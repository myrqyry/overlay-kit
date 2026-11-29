//! Test-only generated-bridge port of the finite-body collision solver.
#![forbid(unsafe_code)]

use serde_json::Value;
const RESTITUTION: f64 = 0.9;
#[derive(Clone, Copy)]
struct Body {
    x: f64,
    y: f64,
    vx: f64,
    vy: f64,
    width: f64,
    height: f64,
}
fn contain(b: &mut Body, w: f64, h: f64) {
    let max_x = (w - b.width).max(0.);
    let max_y = (h - b.height).max(0.);
    if max_x == 0. {
        b.x = 0.;
        b.vx = 0.;
    } else if b.x < 0. {
        b.x = 0.;
        b.vx = b.vx.abs();
    } else if b.x > max_x {
        b.x = max_x;
        b.vx = -b.vx.abs();
    }
    if max_y == 0. {
        b.y = 0.;
        b.vy = 0.;
    } else if b.y < 0. {
        b.y = 0.;
        b.vy = b.vy.abs();
    } else if b.y > max_y {
        b.y = max_y;
        b.vy = -b.vy.abs();
    }
}

fn advance(bodies: &mut [Body], w: f64, h: f64, seconds: f64) {
    if !(w > 0. && h > 0.) {
        return;
    }
    let dt = if seconds.is_finite() {
        seconds.clamp(0., 0.05)
    } else {
        0.
    };
    for b in bodies.iter_mut() {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        contain(b, w, h);
    }
    let n = bodies.len();
    let mut order: Vec<usize> = (0..n).collect();
    for _ in 0..2 {
        for (i, v) in order[..n].iter_mut().enumerate() {
            *v = i;
        }
        // Tie-breaking by original index exactly matches stable JS sort.
        order[..n].sort_unstable_by(|&a, &b| {
            bodies[a]
                .x
                .partial_cmp(&bodies[b].x)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then(a.cmp(&b))
        });
        for i in 0..n {
            let ai = order[i];
            for &bi in &order[i + 1..n] {
                let (a, b) = if ai < bi {
                    let (left, right) = bodies.split_at_mut(bi);
                    (&mut left[ai], &mut right[0])
                } else {
                    let (left, right) = bodies.split_at_mut(ai);
                    (&mut right[0], &mut left[bi])
                };
                if b.x >= a.x + a.width {
                    break;
                }
                let ox = (a.x + a.width).min(b.x + b.width) - a.x.max(b.x);
                let oy = (a.y + a.height).min(b.y + b.height) - a.y.max(b.y);
                if ox <= 0. || oy <= 0. {
                    continue;
                }
                if ox < oy {
                    let direction = if a.x + a.width / 2. <= b.x + b.width / 2. {
                        1.
                    } else {
                        -1.
                    };
                    a.x -= ox * direction * 0.5;
                    b.x += ox * direction * 0.5;
                    if (a.vx - b.vx) * direction > 0. {
                        let (av, bv) = (a.vx, b.vx);
                        a.vx = (av + bv - RESTITUTION * (av - bv)) / 2.;
                        b.vx = (av + bv + RESTITUTION * (av - bv)) / 2.;
                    }
                } else {
                    let direction = if a.y + a.height / 2. <= b.y + b.height / 2. {
                        1.
                    } else {
                        -1.
                    };
                    a.y -= oy * direction * 0.5;
                    b.y += oy * direction * 0.5;
                    if (a.vy - b.vy) * direction > 0. {
                        let (av, bv) = (a.vy, b.vy);
                        a.vy = (av + bv - RESTITUTION * (av - bv)) / 2.;
                        b.vy = (av + bv + RESTITUTION * (av - bv)) / 2.;
                    }
                }
            }
        }
        for b in bodies.iter_mut() {
            contain(b, w, h);
        }
    }
}

fn field(value: &Value, key: &str) -> Result<f64, String> {
    value
        .get(key)
        .and_then(crate::js::as_number)
        .filter(|n| n.is_finite())
        .ok_or_else(|| format!("invalid finite body field: {key}"))
}
pub fn simulate_wall(
    mut bodies: Vec<Value>,
    width: f64,
    height: f64,
    seconds: f64,
) -> Result<Vec<Value>, String> {
    if !(width > 0. && height > 0.) {
        return Ok(bodies);
    }
    let mut numeric = bodies
        .iter()
        .map(|v| {
            Ok(Body {
                x: field(v, "x")?,
                y: field(v, "y")?,
                vx: field(v, "vx")?,
                vy: field(v, "vy")?,
                width: field(v, "width")?,
                height: field(v, "height")?,
            })
        })
        .collect::<Result<Vec<_>, String>>()?;
    advance(&mut numeric, width, height, seconds);
    for (value, b) in bodies.iter_mut().zip(numeric) {
        value["x"] = crate::js::number(b.x);
        value["y"] = crate::js::number(b.y);
        value["vx"] = crate::js::number(b.vx);
        value["vy"] = crate::js::number(b.vy);
    }
    Ok(bodies)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn moves_and_contains() {
        let input = vec![json!({"x":3,"y":2,"vx":100,"vy":20,"width":8,"height":8})];
        let output = simulate_wall(input, 100., 100., 0.03).unwrap();
        assert_eq!(output[0]["x"], json!(6));
        assert_eq!(output[0]["y"].as_f64(), Some(2.6));
    }
    #[test]
    fn exchanges_velocity_on_overlap() {
        let input = vec![
            json!({"x":0,"y":0,"vx":30,"vy":0,"width":8,"height":8}),
            json!({"x":3,"y":0,"vx":-30,"vy":0,"width":8,"height":8}),
        ];
        let output = simulate_wall(input, 100., 100., 0.01).unwrap();
        assert!(output[0]["vx"].as_f64().unwrap() > 0.);
        assert!(output[1]["vx"].as_f64().unwrap() > 0.);
        assert_ne!(output[0]["x"], output[1]["x"]);
    }
    #[test]
    fn empty_or_invalid_viewport_is_unchanged() {
        assert!(simulate_wall(vec![], 100., 100., 0.03).unwrap().is_empty());
        let input = vec![json!({"x":3,"y":2,"vx":100,"vy":20,"width":8,"height":8})];
        assert_eq!(simulate_wall(input.clone(), 0., 100., 0.03).unwrap(), input);
    }
}
