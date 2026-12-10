use anyrender::ImageRenderer;
use anyrender_vello_cpu::VelloCpuImageRenderer;
use blitz_dom::DocumentConfig;
use blitz_html::HtmlDocument;
use blitz_paint::paint_scene;
use blitz_traits::shell::{ColorScheme, Viewport};
use std::{fs::File, time::Instant};

fn main() {
    #[cfg(feature = "gpu")]
    {
        tracing_subscriber::fmt()
            .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
            .init();
    }
    let args: Vec<_> = std::env::args().collect();
    if args.get(3).is_some_and(|x| x == "gpu") {
        #[cfg(feature = "gpu")]
        return render::<anyrender_vello::VelloImageRenderer>(&args, false);
        #[cfg(not(feature = "gpu"))]
        panic!("build with --features gpu");
    }
    render::<VelloCpuImageRenderer>(&args, true);
}

fn render<R: ImageRenderer>(args: &[String], premultiplied: bool) {
    let html = std::fs::read_to_string(&args[1]).unwrap();
    let start = Instant::now();
    let (w, h) = (320u32, 240u32);
    let mut doc = HtmlDocument::from_html(
        &html,
        DocumentConfig {
            viewport: Some(Viewport::new(w, h, 1.0, ColorScheme::Light)),
            ..Default::default()
        },
    );
    doc.resolve(0.0);
    let layout_ms = start.elapsed().as_secs_f64() * 1000.0;
    let mut renderer = R::new(w, h);
    let mut pixels = vec![0; (w * h * 4) as usize];
    let mut timings = Vec::new();
    for i in 0..35 {
        let t = Instant::now();
        renderer.reset();
        pixels.fill(0);
        renderer.render(
            |scene| paint_scene(scene, doc.as_mut(), 1.0, w, h, 0, 0),
            &mut pixels,
        );
        if i >= 5 {
            timings.push(t.elapsed().as_secs_f64() * 1000.0);
        }
    }
    timings.sort_by(f64::total_cmp);
    println!(
        "layout_ms={layout_ms:.3} paint_and_output_p50_ms={:.3} paint_and_output_p95_ms={:.3}",
        timings[15], timings[28]
    );
    write_png(&args[2], &pixels, w, h, premultiplied);
    let row = doc
        .query_selector("#second")
        .unwrap()
        .expect("fixture second row");
    doc.mutate().remove_and_drop_node(row);
    doc.resolve(1.0);
    assert!(doc.query_selector("#second").unwrap().is_none());
    renderer.reset();
    pixels.fill(0);
    renderer.render(
        |scene| paint_scene(scene, doc.as_mut(), 1.0, w, h, 0, 0),
        &mut pixels,
    );
    write_png(
        &format!("{}.removed.png", args[2]),
        &pixels,
        w,
        h,
        premultiplied,
    );
}

fn write_png(path: &str, pixels: &[u8], w: u32, h: u32, premultiplied: bool) {
    let mut pixels = pixels.to_vec();
    // Vello CPU returns premultiplied RGBA; PNG stores straight alpha.
    for p in pixels.chunks_exact_mut(4).filter(|_| premultiplied) {
        let a = p[3] as u32;
        if a != 0 {
            for c in &mut p[..3] {
                *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
            }
        }
    }
    let mut enc = png::Encoder::new(File::create(path).unwrap(), w, h);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    enc.write_header()
        .unwrap()
        .write_image_data(&pixels)
        .unwrap();
}
