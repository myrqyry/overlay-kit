//! Test-only FFI for a trusted local 320x240 fixture. Not an installed OBS plugin.
use anyrender::ImageRenderer;
use anyrender_vello_cpu::VelloCpuImageRenderer;
use blitz_dom::DocumentConfig;
use blitz_html::HtmlDocument;
use blitz_paint::paint_scene;
use blitz_traits::shell::{ColorScheme, Viewport};
const W: u32 = 320;
const H: u32 = 240;
const OUTPUT_SIZE: usize = (W * H * 4) as usize;

/// # Safety
/// Caller must supply valid readable HTML and writable output buffers of the
/// specified lengths; buffers must not overlap. The function retains neither.
/// Returns 0 on success, 1 for invalid input, 2 for renderer failure.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_probe_render_rgba(
    html: *const u8,
    len: usize,
    out: *mut u8,
    out_len: usize,
    remove: i32,
) -> i32 {
    if html.is_null()
        || out.is_null()
        || len == 0
        || len > 65536
        || out_len != OUTPUT_SIZE
        || !matches!(remove, 0 | 1)
    {
        return 1;
    }
    let input = unsafe { std::slice::from_raw_parts(html, len) };
    let Ok(html) = std::str::from_utf8(input) else {
        return 1;
    };
    let result = std::panic::catch_unwind(|| {
        let mut doc = HtmlDocument::from_html(
            html,
            DocumentConfig {
                viewport: Some(Viewport::new(W, H, 1.0, ColorScheme::Light)),
                ..Default::default()
            },
        );
        doc.resolve(0.0);
        if remove == 1 {
            let row = doc.query_selector("#second").ok().flatten()?;
            doc.mutate().remove_and_drop_node(row);
            doc.resolve(1.0);
        }
        let mut renderer = VelloCpuImageRenderer::new(W, H);
        let mut pixels = vec![0; OUTPUT_SIZE];
        renderer.render(
            |s| paint_scene(s, doc.as_mut(), 1.0, W, H, 0, 0),
            &mut pixels,
        );
        for p in pixels.chunks_exact_mut(4) {
            let a = p[3] as u32;
            if a != 0 {
                for c in &mut p[..3] {
                    *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
                }
            }
        }
        Some(pixels)
    });
    match result {
        Ok(Some(pixels)) => {
            unsafe {
                std::ptr::copy_nonoverlapping(pixels.as_ptr(), out, OUTPUT_SIZE);
            }
            0
        }
        _ => 2,
    }
}

fn bounded_png(bytes: &[u8]) -> bool {
    if bytes.len() > 3072 || bytes.len() < 33 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return false;
    }
    let mut decoder = png::Decoder::new(std::io::Cursor::new(bytes));
    decoder.set_limits(png::Limits { bytes: 512 * 1024 });
    let Ok(mut reader) = decoder.read_info() else {
        return false;
    };
    let info = reader.info();
    if info.width == 0
        || info.height == 0
        || info.width > 128
        || info.height > 128
        || info.animation_control.is_some()
    {
        return false;
    }
    let Some(size) = reader.output_buffer_size() else {
        return false;
    };
    if size > 128 * 128 * 8 {
        return false;
    }
    reader.next_frame(&mut vec![0; size]).is_ok()
}

fn bounded_webp(bytes: &[u8]) -> bool {
    if bytes.len() > 3072
        || bytes.len() < 20
        || !bytes.starts_with(b"RIFF")
        || &bytes[8..12] != b"WEBP"
    {
        return false;
    }
    let Ok(mut decoder) = image_webp::WebPDecoder::new(std::io::Cursor::new(bytes)) else {
        return false;
    };
    decoder.set_memory_limit(512 * 1024);
    let (width, height) = decoder.dimensions();
    if width == 0 || height == 0 || width > 128 || height > 128 || decoder.is_animated() {
        return false;
    }
    let Some(size) = decoder.output_buffer_size() else {
        return false;
    };
    if size > 128 * 128 * 4 {
        return false;
    }
    decoder.read_image(&mut vec![0; size]).is_ok()
}

struct FixtureArtwork;
impl blitz_traits::net::NetProvider for FixtureArtwork {
    fn fetch(
        &self,
        _doc_id: usize,
        request: blitz_traits::net::Request,
        handler: Box<dyn blitz_traits::net::NetHandler>,
    ) {
        let url = request.url.as_str();
        if url.len() <= 8192
            && (url.starts_with("data:image/svg+xml;base64,")
                || url.starts_with("data:image/png;base64,")
                || url.starts_with("data:image/webp;base64,"))
        {
            if let Ok(data) = data_url::DataUrl::process(url) {
                if let Ok((bytes, _)) = data.decode_to_vec() {
                    if url.starts_with("data:image/png;") && !bounded_png(&bytes) {
                        handler.error(url.to_owned(), "invalid bounded PNG".into());
                        return;
                    }
                    if url.starts_with("data:image/webp;") && !bounded_webp(&bytes) {
                        handler.error(url.to_owned(), "invalid bounded WebP".into());
                        return;
                    }
                    handler.bytes(url.to_owned(), bytes.into());
                    return;
                }
            }
        }
        handler.error(
            url.to_owned(),
            "only bounded inline fixture SVG or PNG/WebP".into(),
        );
    }
}

/// Render a bounded, trusted snapshot on a worker, never on the OBS graphics thread.
/// # Safety
/// Valid, non-overlapping caller-owned buffers for the specified lengths.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_probe_snapshot_rgba(
    html: *const u8,
    len: usize,
    out: *mut u8,
    out_len: usize,
    width: u32,
    height: u32,
) -> i32 {
    if html.is_null()
        || out.is_null()
        || len == 0
        || len > 65536
        || !(1..=1280).contains(&width)
        || !(1..=720).contains(&height)
        || out_len != (width as usize * height as usize * 4)
    {
        return 1;
    }
    let input = unsafe { std::slice::from_raw_parts(html, len) };
    let Ok(html) = std::str::from_utf8(input) else {
        return 1;
    };
    let result = std::panic::catch_unwind(|| {
        let mut doc = HtmlDocument::from_html(
            html,
            DocumentConfig {
                viewport: Some(Viewport::new(width, height, 1.0, ColorScheme::Light)),
                net_provider: Some(std::sync::Arc::new(FixtureArtwork)),
                ..Default::default()
            },
        );
        // Synchronous provider queues image decode results into the document.
        for _ in 0..3 {
            doc.resolve(0.0);
        }
        let mut renderer = VelloCpuImageRenderer::new(width, height);
        let mut pixels = vec![0; out_len];
        renderer.render(
            |s| paint_scene(s, doc.as_mut(), 1.0, width, height, 0, 0),
            &mut pixels,
        );
        for p in pixels.chunks_exact_mut(4) {
            let a = p[3] as u32;
            if a != 0 {
                for c in &mut p[..3] {
                    *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
                }
            }
        }
        pixels
    });
    match result {
        Ok(pixels) => {
            unsafe {
                std::ptr::copy_nonoverlapping(pixels.as_ptr(), out, out_len);
            }
            0
        }
        Err(_) => 2,
    }
}

// Only accepts the exact row framing generated by snapshot.ts. This is not a
// general HTML parser or a security boundary for untrusted markup.
const ROW_START: &str = "<div class=\"row\" data-id=\"";
struct Row<'a> {
    key: &'a str,
    html: &'a str,
    inner: &'a str,
}
fn parse_rows(mut fragment: &str) -> Option<Vec<Row<'_>>> {
    let mut rows = Vec::new();
    let mut keys = std::collections::HashSet::new();
    while !fragment.is_empty() {
        let tail = fragment.strip_prefix(ROW_START)?;
        let (key, rest) = tail.split_once("\">")?;
        if key.is_empty()
            || key.len() > 4096
            || key.contains(['<', '>', '\"'])
            || !keys.insert(key)
            || rows.len() >= 16
        {
            return None;
        }
        let next = rest.find(ROW_START).unwrap_or(rest.len());
        let inner = rest[..next].strip_suffix("</div>")?;
        let end = fragment.len() - rest.len() + next;
        rows.push(Row {
            key,
            html: &fragment[..end],
            inner,
        });
        fragment = &fragment[end..];
    }
    Some(rows)
}
struct RetainedRow {
    node: blitz_dom::NodeId,
    html: String,
}
// Each instance is created, accessed and destroyed on one dedicated worker.
struct KeyedDocument {
    width: u32,
    height: u32,
    doc: Option<HtmlDocument>,
    shell: String,
    rows: std::collections::HashMap<String, RetainedRow>,
    order: Vec<String>,
    raster_assets: std::collections::HashSet<String>,
}
impl KeyedDocument {
    fn new(width: u32, height: u32) -> Self {
        Self {
            width,
            height,
            doc: None,
            shell: String::new(),
            rows: Default::default(),
            order: Vec::new(),
            raster_assets: Default::default(),
        }
    }
    // None = invalid framing; false = unchanged; true = resolved mutation.
    fn update(&mut self, html: &str) -> Option<bool> {
        let (shell, fragment) = html.split_once("<div class=\"panel\">")?;
        let fragment = fragment.strip_suffix("</div></body></html>")?;
        let rows = parse_rows(fragment)?;
        // Upstream retains image_cache entries for the document lifetime.
        // Rebuild after 64 distinct inline rasters, rather than growing forever.
        let current: std::collections::HashSet<String> = html
            .split("src=\"data:image/")
            .skip(1)
            .filter_map(|s| s.split_once('"').map(|(data, _)| data))
            .filter(|s| s.starts_with("png;base64,") || s.starts_with("webp;base64,"))
            .map(str::to_owned)
            .collect();
        if current.len() > 64 {
            return None;
        }
        // Vello 0.12 replaces the atlas with a 1x1 texture on a patch-free
        // scene, but keeps resolver image identities. Discard the old document
        // when raster art disappears, so later restoration gets fresh blobs.
        let rebuild = self.doc.is_none()
            || self.shell != shell
            || (current.is_empty() && !self.raster_assets.is_empty())
            || self.raster_assets.union(&current).count() > 64;
        if rebuild {
            self.raster_assets.clear();
        }
        self.raster_assets.extend(current);
        if rebuild {
            self.doc = Some(HtmlDocument::from_html(
                html,
                DocumentConfig {
                    viewport: Some(Viewport::new(
                        self.width,
                        self.height,
                        1.0,
                        ColorScheme::Light,
                    )),
                    net_provider: Some(std::sync::Arc::new(FixtureArtwork)),
                    html_parser_provider: Some(std::sync::Arc::new(blitz_html::HtmlProvider)),
                    ..Default::default()
                },
            ));
            self.shell = shell.into();
            let doc = self.doc.as_ref().unwrap();
            let panel = doc
                .query_selector(".panel")
                .unwrap()
                .expect("fixture panel");
            let ids = &doc.get_node(panel).unwrap().children;
            assert_eq!(ids.len(), rows.len());
            self.rows = rows
                .iter()
                .zip(ids.iter())
                .map(|(r, id)| {
                    (
                        r.key.to_owned(),
                        RetainedRow {
                            node: *id,
                            html: r.html.into(),
                        },
                    )
                })
                .collect();
        } else {
            if self
                .order
                .iter()
                .map(String::as_str)
                .eq(rows.iter().map(|r| r.key))
                && rows.iter().all(|r| self.rows[r.key].html == r.html)
            {
                return Some(false);
            }
            let doc = self.doc.as_mut().unwrap();
            let panel = doc
                .query_selector(".panel")
                .unwrap()
                .expect("fixture panel");
            let keep: std::collections::HashSet<_> = rows.iter().map(|r| r.key).collect();
            let mut m = doc.mutate();
            self.rows.retain(|key, row| {
                if keep.contains(key.as_str()) {
                    true
                } else {
                    m.remove_and_drop_node(row.node);
                    false
                }
            });
            for row in &rows {
                if let Some(old) = self.rows.get_mut(row.key) {
                    if old.html != row.html {
                        m.set_inner_html(old.node, row.inner);
                        old.html = row.html.into();
                    }
                } else {
                    // Parse only a new row in an inert temporary parent, then move it.
                    let scratch = m.create_element(
                        blitz_dom::QualName::new(
                            None,
                            blitz_dom::ns!(html),
                            blitz_dom::LocalName::from("div"),
                        ),
                        Vec::new(),
                    );
                    m.set_inner_html(scratch, row.html);
                    let children = m.child_ids(scratch);
                    assert_eq!(children.len(), 1);
                    let node = children[0];
                    m.append_children(panel, &[node]);
                    m.remove_and_drop_node(scratch);
                    self.rows.insert(
                        row.key.into(),
                        RetainedRow {
                            node,
                            html: row.html.into(),
                        },
                    );
                }
            }
            // Move only out-of-order nodes; keep the already-correct prefix intact.
            for (index, row) in rows.iter().enumerate() {
                let node = self.rows[row.key].node;
                let children = m.child_ids(panel);
                if children.get(index).copied() != Some(node) {
                    m.insert_nodes_before(children[index], &[node]);
                }
            }
        }
        self.order = rows.iter().map(|r| r.key.to_owned()).collect();
        let doc = self.doc.as_mut().unwrap();
        for _ in 0..3 {
            doc.resolve(0.0);
        }
        Some(true)
    }
}

struct FixtureSession {
    document: KeyedDocument,
    renderer: VelloCpuImageRenderer,
    pixels: Vec<u8>,
    poisoned: bool,
}
impl FixtureSession {
    fn new(width: u32, height: u32) -> Self {
        Self {
            document: KeyedDocument::new(width, height),
            renderer: VelloCpuImageRenderer::new(width, height),
            pixels: vec![0; (width * height * 4) as usize],
            poisoned: false,
        }
    }
    fn render(&mut self, html: &str) -> bool {
        match self.document.update(html) {
            None => return false,
            Some(false) => return true,
            Some(true) => {}
        }
        let doc = self.document.doc.as_mut().unwrap();
        self.renderer.reset();
        self.pixels.fill(0);
        self.renderer.render(
            |s| {
                paint_scene(
                    s,
                    doc.as_mut(),
                    1.0,
                    self.document.width,
                    self.document.height,
                    0,
                    0,
                )
            },
            &mut self.pixels,
        );
        for p in self.pixels.chunks_exact_mut(4) {
            let a = p[3] as u32;
            if a != 0 {
                for c in &mut p[..3] {
                    *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
                }
            }
        }
        true
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn blitz_probe_session_new(width: u32, height: u32) -> *mut std::ffi::c_void {
    if !(1..=1280).contains(&width) || !(1..=720).contains(&height) {
        return std::ptr::null_mut();
    }
    std::panic::catch_unwind(|| Box::into_raw(Box::new(FixtureSession::new(width, height))).cast())
        .unwrap_or(std::ptr::null_mut())
}

/// # Safety
/// Context must be valid and exclusive to the creating thread. Caller provides
/// valid non-overlapping buffers of the indicated lengths; none are retained.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_probe_session_render(
    ctx: *mut std::ffi::c_void,
    html: *const u8,
    len: usize,
    out: *mut u8,
    out_len: usize,
) -> i32 {
    if ctx.is_null() || html.is_null() || out.is_null() || len == 0 || len > 65536 {
        return 1;
    }
    let session = unsafe { &mut *ctx.cast::<FixtureSession>() };
    if out_len != session.pixels.len() {
        return 1;
    }
    if session.poisoned {
        return 2;
    }
    let Ok(html) = std::str::from_utf8(unsafe { std::slice::from_raw_parts(html, len) }) else {
        return 1;
    };
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| session.render(html)));
    match result {
        Ok(true) => {}
        Ok(false) => return 1,
        Err(_) => {
            session.poisoned = true;
            return 2;
        }
    }
    unsafe {
        std::ptr::copy_nonoverlapping(session.pixels.as_ptr(), out, out_len);
    }
    0
}

/// # Safety
/// Free once on the creating worker, with no concurrent access.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn blitz_probe_session_free(ctx: *mut std::ffi::c_void) {
    if !ctx.is_null() {
        drop(unsafe { Box::from_raw(ctx.cast::<FixtureSession>()) });
    }
}

#[cfg(test)]
mod keyed_tests {
    use super::*;
    const SHELL: &str = "<!doctype html><html><head><style>.panel{display:grid}.row{height:32px}</style></head><body>";
    fn row(id: &str, content: &str) -> String {
        format!("<div class=\"row\" data-id=\"{id}\"><span>{content}</span></div>")
    }
    fn apply(s: &mut FixtureSession, rows: &[String]) {
        let fragment = rows.concat();
        let html = format!("{SHELL}<div class=\"panel\">{fragment}</div></body></html>");
        assert!(s.render(&html));
    }
    fn nodes(s: &FixtureSession) -> Vec<(blitz_dom::NodeId, blitz_dom::NodeId)> {
        let doc = s.document.doc.as_ref().unwrap();
        let panel = doc.query_selector(".panel").unwrap().unwrap();
        doc.get_node(panel)
            .unwrap()
            .children
            .iter()
            .map(|id| (*id, doc.get_node(*id).unwrap().children[0]))
            .collect()
    }
    #[test]
    fn document_only_update_reports_change_and_rejects_invalid_without_mutating() {
        let mut d = KeyedDocument::new(320, 240);
        let a = row("a", "one");
        let b = row("b", "two");
        let html = |rows: &[String]| {
            format!(
                "{SHELL}<div class=\"panel\">{}</div></body></html>",
                rows.concat()
            )
        };
        let first = html(&[a.clone(), b.clone()]);
        assert_eq!(d.update(&first), Some(true));
        let node = d.rows["a"].node;
        assert_eq!(d.update(&first), Some(false));
        assert_eq!(d.update(&html(&[a.clone(), a.clone()])), None);
        assert_eq!(d.update("invalid"), None);
        assert_eq!(d.rows["a"].node, node);
        assert_eq!(d.update(&html(&[a.clone()])), Some(true));
        assert_eq!(d.rows["a"].node, node);
        assert!(!d.rows.contains_key("b"));
        assert_eq!(d.update(&html(&[])), Some(true));
        assert!(d.rows.is_empty());
    }
    #[test]
    fn preserves_unchanged_subtrees_through_append_remove_and_reorder() {
        let mut s = FixtureSession::new(320, 240);
        let a = row("a", "one");
        let b = row("b", "two");
        let c = row("c", "three");
        apply(&mut s, &[a.clone(), b.clone()]);
        let first = nodes(&s);
        apply(&mut s, &[a.clone(), b.clone(), c.clone()]);
        let next = nodes(&s);
        assert_eq!(&next[..2], &first);
        apply(&mut s, &[c.clone(), a.clone()]);
        assert_eq!(nodes(&s), vec![next[2], first[0]]);
        assert!(
            s.document
                .doc
                .as_ref()
                .unwrap()
                .get_node(first[1].0)
                .is_none()
        );
        apply(&mut s, &[c.clone(), row("a", "edited")]);
        let edited = nodes(&s);
        assert_eq!(edited[0], next[2]);
        assert_eq!(edited[1].0, first[0].0);
        assert_ne!(edited[1].1, first[0].1);
        apply(&mut s, &[]);
        assert!(nodes(&s).is_empty());
        assert!(
            s.document
                .doc
                .as_ref()
                .unwrap()
                .get_node(first[0].0)
                .is_none()
        );
    }
}

#[cfg(all(feature = "interop", target_os = "linux"))]
mod gpu_interop;
