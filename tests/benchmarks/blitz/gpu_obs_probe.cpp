#include "gpu_obs_support.hpp"
static std::vector<uint8_t> draw(gs_texture_t *tex, int background = -1, bool capture = true) {
    auto *target = gs_texrender_create(GS_RGBA_UNORM, GS_ZS_NONE);
    auto *stage = capture ? gs_stagesurface_create(W, H, GS_RGBA_UNORM) : nullptr;
    CHECK(target && (!capture || stage));
    CHECK(gs_texrender_begin(target, W, H));
    gs_ortho(0, W, 0, H, -100, 100);
    gs_blend_state_push();
    if (background < 0) {
        gs_blend_function(GS_BLEND_ONE, GS_BLEND_ZERO);
    } else {
        vec4 color;
        vec4_set(&color, float(background), float(background), float(background), 1.f);
        gs_clear(GS_CLEAR_COLOR, &color, 0, 0);
        gs_blend_function_separate(GS_BLEND_SRCALPHA, GS_BLEND_INVSRCALPHA, GS_BLEND_ONE,
                                   GS_BLEND_INVSRCALPHA);
    }
    auto *effect = obs_get_base_effect(OBS_EFFECT_DEFAULT);
    gs_effect_set_texture(gs_effect_get_param_by_name(effect, "image"), tex);
    while (gs_effect_loop(effect, "Draw"))
        gs_draw_sprite(tex, 0, W, H);
    gs_blend_state_pop();
    gs_texrender_end(target);
    if (!capture) {
        gs_texrender_destroy(target);
        return {};
    }
    // Test oracle only, downstream of the actual OBS texture sampling.
    gs_stage_texture(stage, gs_texrender_get_texture(target));
    uint8_t *pixels = nullptr;
    uint32_t stride = 0;
    CHECK(gs_stagesurface_map(stage, &pixels, &stride) && stride >= W * 4);
    std::vector<uint8_t> result;
    result.reserve(W * H * 4);
    for (unsigned y = 0; y < H; ++y)
        result.insert(result.end(), pixels + y * stride, pixels + y * stride + W * 4);
    gs_stagesurface_unmap(stage);
    gs_stagesurface_destroy(stage);
    gs_texrender_destroy(target);
    return result;
}
// Separate rasterizations can differ by one code value at a few pixels.
// Alpha must match exactly, with no large differences or spatial corruption.
static void compare(const std::vector<uint8_t> &a, const std::vector<uint8_t> &b,
                    const char *kind) {
    CHECK(a.size() == b.size());
    unsigned count = 0, max_delta = 0;
    for (size_t i = 0; i < a.size(); i += 4) {
        bool changed = false;
        for (unsigned c = 0; c < 4; ++c) {
            unsigned delta = std::abs(int(a[i + c]) - int(b[i + c]));
            max_delta = std::max(max_delta, delta);
            CHECK(delta <= (c == 3 ? 0u : 1u));
            changed |= delta != 0;
        }
        count += changed;
    }
    std::printf("%s changed_pixels=%u max_channel_delta=%u\n", kind, count, max_delta);
    CHECK(count <= W * H / 1000);
}
static void reusable_slots(void *ctx, const std::string &dir, bool retained) {
    CHECK(blitz_gpu_set_retained(ctx, retained) == 0);
    std::array<BlitzGpuSlot, 2> exports{};
    CHECK(blitz_gpu_slots_init(ctx, exports.data(), 1) == 1);
    // The second-slot failure must leave the ABI output untouched and allow
    // the same context to initialize again (no partially published pool).
    for (auto &e : exports)
        e = {123, -17, -18, -19, 42};
    for (unsigned attempt = 0; attempt < 3; ++attempt) {
        CHECK(blitz_gpu_slots_init_checked(ctx, exports.data(), 2, true) == 1);
        for (const auto &e : exports)
            CHECK(e.allocation_size == 123 && e.memory_fd == -17 && e.ready_fd == -18 &&
                  e.returned_fd == -19 && e.reserved == 42);
    }
    std::puts("PASS: partial pool rollback preserves output and permits retry");

    CHECK(blitz_gpu_slots_init(ctx, exports.data(), 2) == 0);
    CHECK(blitz_gpu_slots_init(ctx, exports.data(), 2) == 1);
    CHECK(blitz_gpu_set_retained(ctx, !retained) == 1);
    std::array<ImportedSlot, 2> slots{};
    obs_enter_graphics();
    for (size_t i = 0; i < 2; ++i)
        slots[i].import(exports[i]);
    CHECK(slots[0].gltex != slots[1].gltex);
    obs_leave_graphics();
    uint64_t last = 0;
    unsigned frames = 0;
    auto render = [&](size_t index, unsigned stage, bool capture) {
        auto &slot = slots[index];
        CHECK(!slot.generation);
        const auto html = fixture(dir, stage);
        const auto *data = reinterpret_cast<const uint8_t *>(html.data());
        uint64_t invalid_token = 0;
        const std::string bad = "<div class=\"panel\">invalid</div></body></html>";
        CHECK(blitz_gpu_slot_render(ctx, index, reinterpret_cast<const uint8_t *>(bad.data()),
                                    bad.size(), &invalid_token) == 1 &&
              invalid_token == 0);
        auto t = std::chrono::steady_clock::now();
        CHECK(blitz_gpu_slot_render(ctx, index, data, html.size(), &slot.generation) == 0);
        double ms =
            std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t).count();
        CHECK(slot.generation > last);
        last = slot.generation;
        uint64_t rejected = 0;
        CHECK(blitz_gpu_slot_render(ctx, index, data, html.size(), &rejected) == 1 &&
              rejected == 0);
        CHECK(blitz_gpu_slot_returned(ctx, index, slot.generation + 1) == 1);
        if (slot.generation > 2)
            CHECK(blitz_gpu_slot_returned(ctx, index, slot.generation - 2) == 1);
        CHECK(blitz_gpu_slots_drain(ctx) == 1);
        CHECK(blitz_gpu_slots_destroy(ctx) == 1);
        obs_enter_graphics();
        slot.wait_ready();
        slot.pixels = draw(slot.texture, -1, capture);
        obs_leave_graphics();
        if (capture) {
            std::vector<uint8_t> ref(W * H * 4);
            CHECK(blitz_gpu_reference_rgba(ctx, data, html.size(), ref.data(), ref.size()) == 0);
            compare(ref, slot.pixels, "slot ordinary GPU reference");
            std::ofstream out(dir + "/slot-" + std::to_string(frames) + "-stage-" +
                                  std::to_string(stage) + ".rgba",
                              std::ios::binary);
            out.write(reinterpret_cast<const char *>(slot.pixels.data()), slot.pixels.size());
            CHECK(out.good());
        }
        std::printf("slot=%zu generation=%llu stage=%u capture=%d producer_ms=%.3f\n", index,
                    (unsigned long long)slot.generation, stage, int(capture), ms);
        ++frames;
    };
    auto release = [&](size_t index) {
        auto &slot = slots[index];
        CHECK(slot.generation);
        const auto g = slot.generation;
        obs_enter_graphics();
        slot.signal_return();
        obs_leave_graphics();
        CHECK(blitz_gpu_slot_returned(ctx, index, g) == 0);
        CHECK(blitz_gpu_slot_returned(ctx, index, g) == 1);
        slot.generation = 0;
        slot.pixels.clear();
    };
    render(0, 0, true);
    render(1, 1, true);
    // Hold slot 0 throughout several updates to slot 1; its storage must
    // remain unchanged, even as the producer reuses slot 1.
    release(1);
    render(1, 2, true);
    release(1);
    render(1, 3, true);
    release(1);
    render(1, 0, false);
    release(1); // no oracle readback or glFinish in this cycle
    render(1, 3, false);
    release(1);
    render(1, 1, true);
    obs_enter_graphics();
    auto held = draw(slots[0].texture);
    obs_leave_graphics();
    CHECK(held == slots[0].pixels);
    release(0);
    render(0, 2, true);
    release(0);
    release(1);
    // Alternating reuse includes no-readback handoffs and a final clear.
    for (unsigned i = 0; i < 12; ++i) {
        size_t index = i % 2;
        render(index, i % 4, i % 3 == 0 || i == 11);
        release(index);
    }
    // Identical document does not mean identical slot content. Repaint into
    // both allocations after their prior contents have diverged.
    render(0, 1, true);
    render(1, 1, true);
    compare(slots[0].pixels, slots[1].pixels, "identical document across slots");
    release(0);
    release(1);
    CHECK(blitz_gpu_slots_drain(ctx) == 0);
    obs_enter_graphics();
    for (auto &slot : slots)
        slot.destroy();
    obs_leave_graphics();
    CHECK(blitz_gpu_slots_destroy(ctx) == 0);
    CHECK(blitz_gpu_slots_destroy(ctx) == 1);
    std::printf("PASS: %u generations, two persistent allocations (%llu bytes), exact held slot, "
                "reverse semaphore reuse, no per-cycle glFinish\n",
                frames,
                (unsigned long long)(exports[0].allocation_size + exports[1].allocation_size));
}
#include "gpu_concurrent.hpp"
#include "gpu_native_source.hpp"
#include "gpu_source_events.hpp"
int main(int argc, char **argv) {
    CHECK(
        argc == 2 ||
        (argc == 3 &&
         (std::string(argv[2]) == "--slots" || std::string(argv[2]) == "--slots-rebuild" ||
          std::string(argv[2]) == "--concurrent" || std::string(argv[2]) == "--source" ||
          std::string(argv[2]) == "--source-wrong-uuid" ||
          std::string(argv[2]) == "--source-multi" ||
          std::string(argv[2]) == "--source-multi-mixed" ||
          std::string(argv[2]) == "--source-resize" || std::string(argv[2]) == "--source-events")));
    std::string dir = argv[1];
    CHECK(obs_startup("en-US", nullptr, nullptr));
    const bool multi = argc == 3 && (std::string(argv[2]) == "--source-multi" ||
                                     std::string(argv[2]) == "--source-multi-mixed");
    obs_video_info v{};
    v.graphics_module = "libobs-opengl";
    v.base_width = v.output_width = multi ? 2 * W : W;
    v.base_height = v.output_height = H;
    v.fps_num = 30;
    v.fps_den = 1;
    v.output_format = VIDEO_FORMAT_BGRA;
    v.colorspace = VIDEO_CS_709;
    v.range = VIDEO_RANGE_FULL;
    v.scale_type = OBS_SCALE_BILINEAR;
    CHECK(obs_reset_video(&v) == OBS_VIDEO_SUCCESS);
    const bool events = argc == 3 && std::string(argv[2]) == "--source-events";
    const bool resizing = argc == 3 && std::string(argv[2]) == "--source-resize";
    const bool source_mode = events || resizing || multi ||
                             (argc == 3 && (std::string(argv[2]) == "--source" ||
                                            std::string(argv[2]) == "--source-wrong-uuid"));
    const bool wrong_uuid = source_mode && std::string(argv[2]) == "--source-wrong-uuid";
    obs_enter_graphics();
    bool capable = epoxy_has_gl_extension("GL_EXT_memory_object_fd") &&
                   epoxy_has_gl_extension("GL_EXT_semaphore_fd");
    std::array<uint8_t, 16> uuid{};
    if (capable) {
        GLint devices = 0;
        glGetIntegerv(GL_NUM_DEVICE_UUIDS_EXT, &devices);
        glcheck();
        capable = devices == 1;
        if (capable) {
            glGetUnsignedBytei_vEXT(GL_DEVICE_UUID_EXT, 0, uuid.data());
            glcheck();
        }
    }
    obs_leave_graphics();
    if (source_mode) {
        if (wrong_uuid)
            uuid.fill(255);
        obs_audio_info a{};
        a.samples_per_sec = 48000;
        a.speakers = SPEAKERS_STEREO;
        CHECK(obs_reset_audio(&a));
        int rc = events     ? source_gate::run_events(uuid, dir, capable)
                 : resizing ? source_gate::run_resize(uuid, dir, capable, !capable)
                 : multi    ? source_gate::run_multi(uuid, dir, capable,
                                                     std::string(argv[2]) == "--source-multi-mixed")
                            : source_gate::run(uuid, dir, capable, !capable || wrong_uuid);
        obs_shutdown();
        return rc;
    }
    if (!capable) {
        obs_shutdown();
        std::puts("SKIP: external FD extensions or single device missing");
        return 77;
    }
    if (argc == 3 && std::string(argv[2]) == "--concurrent") {
        int rc = concurrent_slots(uuid, dir);
        obs_shutdown();
        return rc;
    }
    auto wrong = uuid;
    wrong.fill(255);
    CHECK(!blitz_gpu_open(wrong.data()));
    void *context = blitz_gpu_open(uuid.data());
    if (!context) {
        obs_shutdown();
        std::puts("SKIP: no matching export-capable Vulkan adapter");
        return 77;
    }
    if (argc == 3) {
        reusable_slots(context, dir, std::string(argv[2]) == "--slots");
        blitz_gpu_close(context);
        obs_shutdown();
        return 0;
    }
    std::vector<uint8_t> initial;
    unsigned sequence = 0;
    for (unsigned stage : {0u, 1u, 2u, 3u, 0u}) {
        std::ifstream input(dir + "/stage-" + std::to_string(stage) + ".html", std::ios::binary);
        std::string html((std::istreambuf_iterator<char>(input)), {});
        CHECK(!html.empty());
        BlitzGpuFrame export_frame{};
        auto start = std::chrono::steady_clock::now();
        CHECK(blitz_gpu_render(context, reinterpret_cast<const uint8_t *>(html.data()), html.size(),
                               &export_frame) == 0);
        auto elapsed =
            std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - start)
                .count();
        CHECK(export_frame.memory_fd >= 0 && export_frame.semaphore_fd >= 0 &&
              export_frame.allocation_size > 0);
        BlitzGpuFrame rejected{};
        CHECK(blitz_gpu_render(context, reinterpret_cast<const uint8_t *>(html.data()), html.size(),
                               &rejected) == 1);
        obs_enter_graphics();
        GLuint mem = 0, sem = 0;
        glCreateMemoryObjectsEXT(1, &mem);
        GLint yes = GL_TRUE;
        glMemoryObjectParameterivEXT(mem, GL_DEDICATED_MEMORY_OBJECT_EXT, &yes);
        glImportMemoryFdEXT(mem, export_frame.allocation_size, GL_HANDLE_TYPE_OPAQUE_FD_EXT,
                            export_frame.memory_fd);
        glcheck();
        auto *tex = gs_texture_create(W, H, GS_RGBA_UNORM, 1, nullptr, GS_GL_DUMMYTEX);
        CHECK(tex);
        GLuint gltex = *static_cast<GLuint *>(gs_texture_get_obj(tex));
        glBindTexture(GL_TEXTURE_2D, gltex);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_TILING_EXT, GL_OPTIMAL_TILING_EXT);
        glTexStorageMem2DEXT(GL_TEXTURE_2D, 1, GL_RGBA8, W, H, mem, 0);
        glBindTexture(GL_TEXTURE_2D, 0);
        glcheck();
        glGenSemaphoresEXT(1, &sem);
        glImportSemaphoreFdEXT(sem, GL_HANDLE_TYPE_OPAQUE_FD_EXT, export_frame.semaphore_fd);
        GLenum layout = GL_LAYOUT_SHADER_READ_ONLY_EXT;
        glWaitSemaphoreEXT(sem, 0, nullptr, 1, &gltex, &layout);
        glcheck();
        auto pixels = draw(tex);
        auto second = draw(tex);
        CHECK(pixels == second); // repeated GPU reads of immutable backing
        // Straight-alpha RGBA8 composition in an explicitly unorm test target.
        for (int bg : {0, 1}) {
            auto composited = draw(tex, bg);
            unsigned max_delta = 0;
            for (size_t i = 0; i < pixels.size(); i += 4) {
                unsigned a = pixels[i + 3];
                CHECK(composited[i + 3] == 255);
                for (unsigned c = 0; c < 3; ++c) {
                    unsigned expected = (pixels[i + c] * a + 255 * bg * (255 - a) + 127) / 255;
                    unsigned delta = std::abs(int(composited[i + c]) - int(expected));
                    max_delta = std::max(max_delta, delta);
                    CHECK(delta <= 1);
                }
            }
            std::printf("composite background=%d max_channel_delta=%u\n", bg, max_delta);
        }
        glFinish();
        gs_texture_destroy(tex);
        glDeleteSemaphoresEXT(1, &sem);
        glDeleteMemoryObjectsEXT(1, &mem);
        glcheck();
        obs_leave_graphics();
        CHECK(blitz_gpu_retire(context) == 0);
        CHECK(blitz_gpu_retire(context) == 1);
        if (sequence == 0)
            initial = pixels;
        else if (stage == 0)
            compare(initial, pixels, "restore");
        std::vector<uint8_t> reference(W * H * 4);
        CHECK(blitz_gpu_reference_rgba(context, reinterpret_cast<const uint8_t *>(html.data()),
                                       html.size(), reference.data(), reference.size()) == 0);
        compare(reference, pixels, "ordinary GPU reference");
        std::ofstream out(dir + "/gpu-obs-" + std::to_string(sequence) + ".rgba", std::ios::binary);
        out.write(reinterpret_cast<const char *>(pixels.data()), pixels.size());
        CHECK(out.good());
        std::printf("stage=%u sequence=%u export_ms=%.3f allocation_bytes=%llu panel=%u,%u,%u,%u\n",
                    stage, sequence, elapsed, (unsigned long long)export_frame.allocation_size,
                    pixels[(52 * W + 445) * 4], pixels[(52 * W + 445) * 4 + 1],
                    pixels[(52 * W + 445) * 4 + 2], pixels[(52 * W + 445) * 4 + 3]);
        ++sequence;
    }
    blitz_gpu_close(context);
    obs_shutdown();
    std::puts("PASS: direct Blitz/Vello shared image through OBS GL; immutable repeated reads and "
              "bounded restore and ordinary GPU reference");
}
