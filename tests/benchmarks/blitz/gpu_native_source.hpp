// Isolated native OBS source lifecycle gate. No module installation.
#include <unistd.h>
#include <memory>
#include <unordered_map>
namespace source_gate {
static std::array<uint8_t, 16> uuid;
static bool gpu_capable = true;
static std::atomic<unsigned> cpu_started{0}, cpu_textures{0}, cpu_uploads{0};
static std::atomic<unsigned> created{0}, destroyed{0}, shown{0}, hidden{0}, renders{0};
// Observer lifetime is independent of source lifetime. No observer owns
// the source or the GPU context, and render never touches the registry.
struct Observation {
    std::atomic<uint64_t> revision{0}, drawn{0};
    std::atomic<unsigned> renders{0}, shown{0}, hidden{0}, uploads{0};
    std::atomic<bool> cpu{false}, ready{false}, destroyed{false};
    std::atomic<unsigned> epochs{0}, retired{0};
    std::atomic<uint64_t> dimensions{uint64_t(W) << 32 | H};
};
static std::mutex observers_mutex;
static std::unordered_map<obs_source_t *, std::shared_ptr<Observation>> observers;
static std::shared_ptr<Observation> observe(obs_source_t *s) {
    std::lock_guard<std::mutex> lock(observers_mutex);
    return observers.at(s);
}
static std::atomic<unsigned> unimported{0}, imported{0}, returned_stale{0}, unsupported{0};
struct Epoch {
    ConcurrentProbe work;
    std::shared_ptr<Observation> observation;
    const unsigned width, height;
    std::array<uint8_t, 16> device_uuid;
    bool imports_ready = false;
    const bool inject_import_failure, allow_gpu, fail_pool;
    const unsigned submit_fault;
    bool startup_failed = false;
    gs_texture_t *cpu_texture = nullptr;
    Epoch(std::shared_ptr<Observation> o, bool wrong, unsigned w, unsigned h, bool inject = false,
          bool try_gpu = true, bool pool_failure = false, unsigned fault = 0)
        : observation(std::move(o)), width(w), height(h), device_uuid(uuid),
          inject_import_failure(inject), allow_gpu(try_gpu), fail_pool(pool_failure),
          submit_fault(fault) {
        work.producer_enabled = false;
        if (wrong)
            device_uuid.fill(255);
    }
    void start() {
        work.worker = std::thread([this] {
            work.run(device_uuid, true, gpu_capable && allow_gpu, width, height, fail_pool,
                     submit_fault);
        });
    }
    // Called with graphics ownership and the short protocol mutex. On a
    // hidden source stale work is retired when shown or during destruction.
    void retire_locked() {
        for (size_t i = 0; i < 2; ++i) {
            auto s = work.p.slots[i];
            if ((s.phase == ConcurrentProbe::Phase::Ready ||
                 s.phase == ConcurrentProbe::Phase::Displayed) &&
                !work.p.current(i)) {
                if (s.phase == ConcurrentProbe::Phase::Ready) {
                    if (!work.cpu_mode)
                        work.imports[i].wait_ready();
                    ++returned_stale;
                }
                if (!work.cpu_mode)
                    work.imports[i].signal_return();
                CHECK(work.p.returned(i, s.generation));
            }
        }
    }
    void render(uint64_t revision) {
        ++renders;
        ++observation->renders;
        observation->drawn = 0;
        std::unique_lock<std::mutex> lock(work.mutex, std::try_to_lock);
        if (!lock.owns_lock() || !work.initialized || !work.supported || work.p.closed() ||
            startup_failed)
            return;
        if (!imports_ready) {
            if (work.cpu_mode) {
                cpu_texture =
                    gs_texture_create(width, height, GS_RGBA_UNORM, 1, nullptr, GS_DYNAMIC);
                if (!cpu_texture) {
                    startup_failed = true;
                    blog(LOG_ERROR, "[blitz-native-qualification] CPU texture allocation failed; "
                                    "blanking source");
                    return;
                }
                ++cpu_textures;
            } else {
                for (size_t i = 0; i < 2; ++i) {
                    if (!work.imports[i].try_import(work.exports[i], width, height,
                                                    inject_import_failure && i == 1)) {
                        bool clean = true;
                        for (auto &slot : work.imports)
                            clean = slot.discard_unpublished() && clean;
                        startup_failed = true;
                        blog(LOG_WARNING,
                             "[blitz-native-qualification] startup import failed at slot %zu; "
                             "unpublished rollback=%d",
                             i, int(clean));
                        return;
                    }
                }
                ++imported;
            }
            imports_ready = true;
            observation->cpu = work.cpu_mode;
            observation->ready = true;
            blog(LOG_INFO, "[blitz-native-qualification] backend=%s dimensions=%ux%u",
                 work.cpu_mode ? "cpu" : "gpu", width, height);
            work.producer_enabled = true;
            work.cv.notify_one();
        }
        retire_locked();
        for (size_t i = 0; i < 2; ++i)
            if (work.p.current(i)) {
                if (work.p.slots[i].phase == ConcurrentProbe::Phase::Ready) {
                    if (work.cpu_mode) {
                        gs_texture_set_image(cpu_texture, work.cpu_pixels[i].data(), width * 4,
                                             false);
                        ++cpu_uploads;
                        ++observation->uploads;
                    } else
                        work.imports[i].wait_ready();
                    CHECK(work.p.display(i));
                }
                auto *texture = work.cpu_mode ? cpu_texture : work.imports[i].texture;
                auto *effect = obs_get_base_effect(OBS_EFFECT_DEFAULT);
                gs_blend_state_push();
                gs_blend_function_separate(GS_BLEND_SRCALPHA, GS_BLEND_INVSRCALPHA, GS_BLEND_ONE,
                                           GS_BLEND_INVSRCALPHA);
                gs_effect_set_texture(gs_effect_get_param_by_name(effect, "image"), texture);
                while (gs_effect_loop(effect, "Draw"))
                    gs_draw_sprite(texture, 0, width, height);
                gs_blend_state_pop();
                observation->drawn = revision;
                break;
            }
        lock.unlock();
        work.cv.notify_one();
    }
    void stop() {
        // libobs source destroy callback is on its deferred destruction thread
        // in this tested runtime. Never join while owning graphics or state.
        {
            std::lock_guard<std::mutex> lock(work.mutex);
            work.p.close();
        }
        work.cv.notify_all();
        work.until([&] {
            std::lock_guard<std::mutex> lock(work.mutex);
            return work.initialized;
        });
        if (!work.supported) {
            ++unsupported;
            work.worker.join();
            return;
        }
        // An invisible/never-shown source cannot rely on video_render to
        // return ownership. Pump all pending retirements ourselves.
        work.until([&] {
            obs_enter_graphics();
            std::unique_lock<std::mutex> lock(work.mutex, std::try_to_lock);
            bool done = false;
            if (lock.owns_lock()) {
                if (imports_ready)
                    retire_locked();
                done = work.drained;
                lock.unlock();
                work.cv.notify_one();
            }
            obs_leave_graphics();
            return done;
        });
        if (work.cpu_mode) {
            ++cpu_started;
            if (cpu_texture) {
                obs_enter_graphics();
                gs_texture_destroy(cpu_texture);
                obs_leave_graphics();
            }
        } else if (imports_ready) {
            obs_enter_graphics();
            for (auto &slot : work.imports)
                slot.destroy();
            obs_leave_graphics();
        } else {
            // The worker never rendered: unconsumed descriptors remain ours.
            for (auto &e : work.exports) {
                for (int fd : {e.memory_fd, e.ready_fd, e.returned_fd}) {
                    if (fd >= 0 && close(fd) != 0)
                        blog(LOG_WARNING,
                             "[blitz-native-qualification] closing unconsumed descriptor failed");
                }
            }
            ++unimported;
        }
        {
            std::lock_guard<std::mutex> lock(work.mutex);
            work.imports_destroyed = true;
        }
        work.cv.notify_all();
        work.worker.join();
        CHECK(work.worker_done);
    }
};
// Source controller serializes resize epochs. It never waits for a worker
// or acquires graphics while holding its control mutex. Video render uses
// try-lock and only selects the exact applied request.
struct Source {
    obs_source_t *identity;
    std::shared_ptr<Observation> observation = std::make_shared<Observation>();
    const bool wrong;
    const bool inject_import_failure, fail_pool;
    const unsigned submit_fault;
    bool force_cpu = false, restart = false;
    std::mutex mutex;
    std::condition_variable cv;
    std::thread control;
    std::unique_ptr<Epoch> epoch;
    std::string html;
    unsigned w = W, h = H;
    uint64_t requested = 0, applied = 0;
    bool closing = false;
    Source(obs_source_t *s, bool wrong, bool inject = false, bool pool_failure = false,
           unsigned fault = 0)
        : identity(s), wrong(wrong), inject_import_failure(inject), fail_pool(pool_failure),
          submit_fault(fault) {}
    void request(std::string next, unsigned width, unsigned height) {
        {
            std::lock_guard<std::mutex> lock(mutex);
            // Invalid size cannot suppress a valid content/moderation update.
            if (width < 1 || width > 1280 || height < 1 || height > 720) {
                width = w;
                height = h;
            }
            if (closing || (html == next && w == width && h == height))
                return;
            if (w != width || h != height)
                observation->ready = false;
            html = std::move(next);
            w = width;
            h = height;
            ++requested;
            observation->dimensions = (uint64_t(w) << 32) | h;
            observation->revision = requested;
        }
        cv.notify_one();
    }
    void install_locked() {
        epoch =
            std::make_unique<Epoch>(observation, wrong, w, h, inject_import_failure && !force_cpu,
                                    !force_cpu, fail_pool, force_cpu ? 0 : submit_fault);
        ++observation->epochs;
        CHECK(epoch->work.admit(html));
        applied = requested;
        restart = false;
        epoch->start();
    }
    void start() {
        {
            std::lock_guard<std::mutex> lock(mutex);
            CHECK(requested);
            install_locked();
        }
        control = std::thread([this] {
            std::unique_lock<std::mutex> lock(mutex);
            for (;;) {
                cv.wait(lock, [&] { return closing || restart || applied != requested; });
                if (closing || restart || epoch->width != w || epoch->height != h) {
                    auto old = std::move(epoch);
                    observation->ready = false;
                    lock.unlock();
                    old->stop();
                    const bool failed = old->work.producer_failed.load();
                    old.reset();
                    ++observation->retired;
                    lock.lock();
                    if (failed)
                        force_cpu = true;
                    if (closing)
                        break;
                    // Re-read latest request after teardown; no queue of old sizes.
                    install_locked();
                } else {
                    epoch->work.admit(html);
                    applied = requested;
                }
            }
        });
    }
    void render() {
        observation->drawn = 0;
        std::unique_lock<std::mutex> lock(mutex, std::try_to_lock);
        if (!lock.owns_lock() || closing || restart || !epoch || applied != requested)
            return;
        epoch->render(applied);
        if ((epoch->startup_failed || epoch->work.producer_failed.load()) &&
            !epoch->work.cpu_mode && !force_cpu) {
            // render() has released its protocol mutex. The source mutex
            // fences publication until the controller retires this epoch.
            force_cpu = true;
            restart = true;
            observation->ready = false;
            cv.notify_one();
        }
    }
    void stop() {
        {
            std::lock_guard<std::mutex> lock(mutex);
            closing = true;
        }
        cv.notify_one();
        control.join();
        CHECK(observation->epochs == observation->retired);
    }
};
static const char *name(void *) { return "Blitz native GPU lifecycle probe"; }
static void update(void *data, obs_data_t *settings) {
    auto &s = *static_cast<Source *>(data);
    const char *value = obs_data_get_string(settings, "html");
    // Missing/oversized settings must fail closed, not retain old content.
    std::string html = value ? value : "";
    if (html.empty() || html.size() > 65536)
        html = "invalid";
    const auto w = obs_data_get_int(settings, "width"), h = obs_data_get_int(settings, "height");
    bool valid = w >= 1 && w <= 1280 && h >= 1 && h <= 720;
    s.request(std::move(html), valid ? unsigned(w) : 0, valid ? unsigned(h) : 0);
}
static void *create(obs_data_t *settings, obs_source_t *identity) {
    auto *s = new Source(
        identity, obs_data_get_bool(settings, "test_wrong_uuid"),
        obs_data_get_bool(settings, "test_fail_import"),
        obs_data_get_bool(settings, "test_fail_pool"),
        unsigned(std::clamp<int64_t>(obs_data_get_int(settings, "test_submit_fault"), 0, 3)));
    {
        std::lock_guard<std::mutex> lock(observers_mutex);
        CHECK(observers.emplace(identity, s->observation).second);
    }
    update(s, settings);
    s->start();
    ++created;
    return s;
}
static void destroy(void *data) {
    auto *s = static_cast<Source *>(data);
    s->stop();
    blog(LOG_INFO, "[blitz-native-qualification] source retired epochs=%u",
         s->observation->retired.load());
    s->observation->destroyed = true;
    {
        std::lock_guard<std::mutex> lock(observers_mutex);
        CHECK(observers.erase(s->identity) == 1);
    }
    delete s;
    ++destroyed;
}
static void render(void *data, gs_effect_t *) { static_cast<Source *>(data)->render(); }
static uint32_t width(void *p) {
    return uint32_t(static_cast<Source *>(p)->observation->dimensions.load() >> 32);
}
static uint32_t height(void *p) {
    return uint32_t(static_cast<Source *>(p)->observation->dimensions.load());
}
static void show(void *data) {
    ++shown;
    ++static_cast<Source *>(data)->observation->shown;
}
static void hide(void *data) {
    ++hidden;
    ++static_cast<Source *>(data)->observation->hidden;
}
static void register_type() {
    obs_source_info i{};
    i.id = "blitz_native_gpu_lifecycle_probe";
    i.type = OBS_SOURCE_TYPE_INPUT;
    i.output_flags = OBS_SOURCE_VIDEO | OBS_SOURCE_CUSTOM_DRAW;
    i.get_name = name;
    i.create = create;
    i.destroy = destroy;
    i.update = update;
    i.video_render = render;
    i.get_width = width;
    i.get_height = height;
    i.show = show;
    i.hide = hide;
    obs_register_source(&i);
}
static obs_source_t *make(const std::string &name, const std::string &html, bool wrong = false) {
    auto *settings = obs_data_create();
    obs_data_set_string(settings, "html", html.c_str());
    obs_data_set_bool(settings, "test_wrong_uuid", wrong);
    obs_data_set_int(settings, "width", W);
    obs_data_set_int(settings, "height", H);
    auto *s =
        obs_source_create("blitz_native_gpu_lifecycle_probe", name.c_str(), settings, nullptr);
    obs_data_release(settings);
    CHECK(s);
    return s;
}
static void change(obs_source_t *s, const std::string &html) {
    auto *settings = obs_data_create();
    obs_data_set_string(settings, "html", html.c_str());
    obs_source_update(s, settings);
    obs_data_release(settings);
}
static std::vector<uint8_t> capture(obs_source_t *scene,
                                    const std::vector<std::shared_ptr<Observation>> &watch,
                                    std::vector<uint64_t> &drawn, unsigned width = W,
                                    unsigned height = H) {
    obs_enter_graphics();
    auto *target = gs_texrender_create(GS_RGBA_UNORM, GS_ZS_NONE);
    auto *stage = gs_stagesurface_create(width, height, GS_RGBA_UNORM);
    CHECK(target && stage);
    CHECK(gs_texrender_begin(target, width, height));
    gs_ortho(0, width, 0, height, -100, 100);
    vec4 color;
    vec4_set(&color, 0, 0, 0, 0);
    gs_clear(GS_CLEAR_COLOR, &color, 0, 0);
    for (auto &o : watch)
        o->drawn = 0;
    obs_source_video_render(scene);
    drawn.clear();
    for (auto &o : watch)
        drawn.push_back(o->drawn.load());
    gs_texrender_end(target);
    gs_stage_texture(stage, gs_texrender_get_texture(target));
    uint8_t *data = nullptr;
    uint32_t stride = 0;
    CHECK(gs_stagesurface_map(stage, &data, &stride) && stride >= width * 4);
    std::vector<uint8_t> pixels;
    for (unsigned y = 0; y < height; ++y)
        pixels.insert(pixels.end(), data + y * stride, data + y * stride + width * 4);
    gs_stagesurface_unmap(stage);
    gs_stagesurface_destroy(stage);
    gs_texrender_destroy(target);
    obs_leave_graphics();
    return pixels;
}
template <class F> static void until(F pred) {
    auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(12);
    while (!pred()) {
        CHECK(std::chrono::steady_clock::now() < deadline);
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
}
static bool matches(const std::vector<uint8_t> &p, unsigned rows) {
    for (unsigned i = 0; i < 4; ++i) {
        unsigned y = 52 + 72 * i;
        auto a = p[(y * W + 445) * 4 + 3];
        if (i < rows ? (a < 120 || a > 136) : a != 0)
            return false;
    }
    return rows || std::all_of(p.begin(), p.end(), [](uint8_t c) { return c == 0; });
}
static void save(obs_source_t *scene, unsigned rows, const std::string &path,
                 uint64_t expected_revision = 0, std::shared_ptr<Observation> observation = {}) {
    std::vector<uint8_t> pixels;
    until([&] {
        std::vector<uint64_t> drawn;
        pixels = capture(scene,
                         observation ? std::vector<std::shared_ptr<Observation>>{observation}
                                     : std::vector<std::shared_ptr<Observation>>{},
                         drawn);
        return matches(pixels, rows) &&
               (!expected_revision || (!drawn.empty() && drawn[0] == expected_revision));
    });
    std::ofstream out(path, std::ios::binary);
    out.write(reinterpret_cast<const char *>(pixels.data()), pixels.size());
    CHECK(out.good());
}
static int run(const std::array<uint8_t, 16> &id, const std::string &dir, bool capable,
               bool expect_cpu) {
    uuid = id;
    gpu_capable = capable;
    register_type();
    auto a = fixture(dir, 0), b = fixture(dir, 1), c = fixture(dir, 2), blank = fixture(dir, 3);
    // Never shown: worker exports FD descriptors, then destruction closes
    // them without importing or rendering into a shared image.
    auto *never = make("Blitz never shown", a);
    obs_source_release(never);
    obs_wait_for_destroy_queue();
    CHECK(destroyed == 1 && (expect_cpu ? cpu_started == 1 : unimported == 1));
    auto *scene = obs_scene_create("Blitz lifecycle scene");
    CHECK(scene);
    auto *scene_source = obs_scene_get_source(scene);
    obs_set_output_source(0, scene_source);
    auto *s = make("Blitz native source A", a);
    auto oa = observe(s);
    auto *item = obs_scene_add(scene, s);
    CHECK(item);
    save(scene_source, 3, dir + "/source-0.rgba", 1, oa);
    // Unchanged video_render calls must not upload a fresh CPU frame.
    auto stable_uploads = cpu_uploads.load();
    auto stable_renders = renders.load();
    until([&] { return renders.load() >= stable_renders + 4; });
    CHECK(cpu_uploads.load() == stable_uploads);

    until([&] { return shown.load() >= 1; });
    change(s, b);
    save(scene_source, 4, dir + "/source-1.rgba", 2, oa);
    CHECK(obs_sceneitem_set_visible(item, false));
    until([&] { return !obs_source_showing(s) && hidden.load() >= 1; });
    save(scene_source, 0, dir + "/source-2.rgba");
    change(s, c);
    until([&] { return oa->revision.load() == 3; });
    change(s, blank);
    until([&] { return oa->revision.load() == 4; });
    CHECK(obs_sceneitem_set_visible(item, true));
    // Wait for actual render callbacks after showing; eventual clear is verified.
    auto before = renders.load();
    until([&] { return renders.load() > before + 2; });
    save(scene_source, 0, dir + "/source-3.rgba", 4, oa);
    change(s, b);
    save(scene_source, 4, dir + "/source-4.rgba", 5, oa);
    change(s, "invalid");
    until([&] { return oa->revision.load() == 6; });
    save(scene_source, 0, dir + "/source-5.rgba");
    change(s, a);
    save(scene_source, 3, dir + "/source-6.rgba", 7, oa);
    // Remove with work admitted, without waiting for video_render to drain.
    change(s, b);
    obs_sceneitem_remove(item);
    obs_source_release(s);
    obs_wait_for_destroy_queue();
    CHECK(destroyed == 2 && oa->destroyed);
    save(scene_source, 0, dir + "/source-7.rgba");
    // Recreate after complete retirement; source instances own their own GPU.
    auto *next = make("Blitz native source B", c);
    auto ob = observe(next);
    auto *next_item = obs_scene_add(scene, next);
    CHECK(next_item);
    save(scene_source, 3, dir + "/source-8.rgba", 1, ob);
    until([&] { return shown.load() >= 3; });
    CHECK(obs_sceneitem_set_visible(next_item, false));
    until([&] { return !obs_source_showing(next) && hidden.load() >= 2; });
    change(next, b);
    until([&] { return ob->revision.load() == 2; });
    obs_sceneitem_remove(next_item);
    obs_source_release(next);
    obs_wait_for_destroy_queue();
    CHECK(destroyed == 3 && ob->destroyed);
    save(scene_source, 0, dir + "/source-9.rgba");
    obs_set_output_source(0, nullptr);
    obs_scene_release(scene);
    obs_wait_for_destroy_queue();
    std::printf("Native source lifecycle created=%u destroyed=%u imported=%u "
                "never_imported=%u show=%u hide=%u renders=%u stale_ready_returned=%u\n",
                created.load(), destroyed.load(), imported.load(), unimported.load(), shown.load(),
                hidden.load(), renders.load(), returned_stale.load());
    std::printf("Backend totals: cpu_sources=%u cpu_textures=%u cpu_uploads=%u gpu_imports=%u "
                "unsupported=%u\n",
                cpu_started.load(), cpu_textures.load(), cpu_uploads.load(), imported.load(),
                unsupported.load());
    CHECK(created == 3 && destroyed == 3 && unsupported == 0 && shown >= 3 && hidden >= 2);
    if (expect_cpu) {
        CHECK(cpu_started == 3 && cpu_textures == 2 && cpu_uploads == 6 && imported == 0 &&
              unimported == 0);
    } else {
        CHECK(cpu_started == 0 && cpu_uploads == 0 && imported == 2 && unimported == 1);
    }
    std::puts("PASS: registered native source scene lifecycle");
    return 0;
}

static void save_pair(obs_source_t *scene, const std::shared_ptr<Observation> &a,
                      const std::shared_ptr<Observation> &b, unsigned left_rows,
                      unsigned right_rows, uint64_t left_rev, uint64_t right_rev,
                      const std::string &path) {
    std::vector<uint8_t> pixels, left, right;
    until([&] {
        std::vector<uint64_t> drawn;
        pixels = capture(scene, {a, b}, drawn, 2 * W);
        if (drawn[0] != left_rev || drawn[1] != right_rev)
            return false;
        left.clear();
        right.clear();
        for (unsigned y = 0; y < H; ++y) {
            auto start = pixels.begin() + y * 2 * W * 4;
            left.insert(left.end(), start, start + W * 4);
            right.insert(right.end(), start + W * 4, start + 2 * W * 4);
        }
        return matches(left, left_rows) && matches(right, right_rows);
    });
    std::ofstream out(path, std::ios::binary);
    out.write(reinterpret_cast<const char *>(pixels.data()), pixels.size());
    CHECK(out.good());
}
static int run_multi(const std::array<uint8_t, 16> &id, const std::string &dir, bool capable,
                     bool mixed) {
    uuid = id;
    gpu_capable = capable;
    register_type();
    auto initial = fixture(dir, 0), added = fixture(dir, 1), removed = fixture(dir, 2),
         blank = fixture(dir, 3);
    auto *scene = obs_scene_create("Blitz simultaneous sources");
    CHECK(scene);
    auto *ss = obs_scene_get_source(scene);
    obs_set_output_source(0, ss);
    auto *a = make("Blitz left", initial), *b = make("Blitz right", removed, mixed);
    auto oa = observe(a), ob = observe(b);
    auto *ia = obs_scene_add(scene, a), *ib = obs_scene_add(scene, b);
    CHECK(ia && ib);
    vec2 position;
    vec2_set(&position, W, 0);
    obs_sceneitem_set_pos(ib, &position);
    auto save = [&](unsigned n, unsigned l, unsigned r, uint64_t lr, uint64_t rr) {
        save_pair(ss, oa, ob, l, r, lr, rr, dir + "/multi-" + std::to_string(n) + ".rgba");
    };
    save(0, 3, 3, 1, 1);
    CHECK(oa->ready && ob->ready && oa->cpu == !capable && ob->cpu == (!capable || mixed));
    until([&] { return oa->shown.load() >= 1 && ob->shown.load() >= 1; });
    change(a, blank);
    save(1, 0, 3, 2, 1);
    change(b, added);
    save(2, 0, 4, 2, 2);
    change(a, initial);
    save(3, 3, 4, 3, 2);
    CHECK(obs_sceneitem_set_visible(ia, false));
    until([&] { return oa->hidden.load() >= 1; });
    save(4, 0, 4, 0, 2);
    change(a, removed);
    until([&] { return oa->revision.load() == 4; });
    change(b, initial);
    save(5, 0, 3, 0, 3);
    CHECK(obs_sceneitem_set_visible(ia, true));
    save(6, 3, 3, 4, 3);
    change(a, "invalid");
    until([&] { return oa->revision.load() == 5; });
    save(7, 0, 3, 0, 3);
    change(a, added);
    save(8, 4, 3, 6, 3);
    // Remove one source while its peer continues drawing the same revision.
    obs_sceneitem_remove(ia);
    obs_source_release(a);
    obs_wait_for_destroy_queue();
    CHECK(oa->destroyed && !ob->destroyed);
    save(9, 0, 3, 0, 3);
    change(b, blank);
    save(10, 0, 0, 0, 4);
    change(b, removed);
    save(11, 0, 3, 0, 5);
    obs_sceneitem_remove(ib);
    obs_source_release(b);
    obs_wait_for_destroy_queue();
    CHECK(oa->destroyed && ob->destroyed);
    save(12, 0, 0, 0, 0);
    obs_set_output_source(0, nullptr);
    obs_scene_release(scene);
    obs_wait_for_destroy_queue();
    {
        std::lock_guard<std::mutex> lock(observers_mutex);
        CHECK(observers.empty());
    }
    CHECK(created == 2 && destroyed == 2 && unsupported == 0);
    CHECK(oa->revision == 6 && ob->revision == 5);
    CHECK(oa->uploads == (!capable ? 5u : 0u));
    CHECK(ob->uploads == ((!capable || mixed) ? 5u : 0u));
    std::printf("PASS: simultaneous sources left=%s right=%s left_uploads=%u right_uploads=%u "
                "left_renders=%u right_renders=%u destroyed=%u\n",
                oa->cpu ? "cpu" : "gpu", ob->cpu ? "cpu" : "gpu", oa->uploads.load(),
                ob->uploads.load(), oa->renders.load(), ob->renders.load(), destroyed.load());
    return 0;
}

static void resize(obs_source_t *s, unsigned w, unsigned h, const std::string &html) {
    auto *settings = obs_data_create();
    obs_data_set_int(settings, "width", w);
    obs_data_set_int(settings, "height", h);
    obs_data_set_string(settings, "html", html.c_str());
    obs_source_update(s, settings);
    obs_data_release(settings);
}
static int run_resize(const std::array<uint8_t, 16> &id, const std::string &dir, bool capable,
                      bool expect_cpu) {
    uuid = id;
    gpu_capable = capable;
    register_type();
    auto responsive = [&](unsigned stage) {
        auto html = fixture(dir, stage);
        auto pos = html.find("width:440px");
        CHECK(pos != std::string::npos);
        html.replace(pos, 11, "width:calc(100% - 40px)");
        return html;
    };
    auto a = responsive(0), b = responsive(1), clear = responsive(3), c = responsive(2);
    auto *scene = obs_scene_create("Blitz resized scene");
    CHECK(scene);
    auto *ss = obs_scene_get_source(scene);
    obs_set_output_source(0, ss);
    auto *s = make("Blitz resized source", a);
    auto o = observe(s);
    auto *item = obs_scene_add(scene, s);
    CHECK(item);
    auto save = [&](unsigned n, unsigned w, unsigned h, uint64_t rev, bool blank) {
        std::vector<uint8_t> pixels;
        until([&] {
            if (obs_source_get_width(s) != w || obs_source_get_height(s) != h)
                return false;
            std::vector<uint64_t> drawn;
            pixels = capture(ss, {o}, drawn, w, h);
            if (drawn[0] != rev)
                return false;
            if (blank)
                return std::all_of(pixels.begin(), pixels.end(), [](uint8_t x) { return x == 0; });
            return pixels[(52 * w + w - 35) * 4 + 3] == 128 &&
                   pixels[(52 * w + w - 5) * 4 + 3] == 0;
        });
        std::ofstream out(dir + "/resize-" + std::to_string(n) + ".rgba", std::ios::binary);
        out.write(reinterpret_cast<const char *>(pixels.data()), pixels.size());
        CHECK(out.good());
        CHECK(o->cpu == expect_cpu);
    };
    save(0, W, H, 1, false);
    resize(s, 513, 320, a);
    save(1, 513, 320, 2, false);
    resize(s, 801, 420, b);
    save(2, 801, 420, 3, false);
    resize(s, 0, 420, b); // rejected dimensions, previous revision stays valid
    auto before = o->renders.load();
    until([&] { return o->renders.load() >= before + 3; });
    save(3, 801, 420, 3, false);
    // Invalid settings may remain in OBS's merged data. Moderation still
    // applies at the last valid resolution.
    change(s, clear);
    save(4, 801, 420, 4, true);

    CHECK(obs_sceneitem_set_visible(item, false));
    until([&] { return o->hidden.load() >= 1; });
    resize(s, 600, 340, c);
    until([&] { return o->revision == 5; });
    resize(s, 704, 400, clear);
    until([&] { return o->revision == 6; });
    CHECK(obs_sceneitem_set_visible(item, true));
    save(5, 704, 400, 6, true);
    resize(s, 640, 360, a);
    save(6, 640, 360, 7, false);
    CHECK(o->epochs >= 5 && o->epochs <= 6);
    resize(s, 900, 440, b);
    until([&] { return o->revision == 8; });
    obs_sceneitem_remove(item);
    obs_source_release(s);
    obs_wait_for_destroy_queue();
    CHECK(o->destroyed && o->epochs == o->retired);
    obs_set_output_source(0, nullptr);
    obs_scene_release(scene);
    obs_wait_for_destroy_queue();
    std::printf("PASS: resized native source backend=%s epochs=%u retired=%u revisions=%llu\n",
                expect_cpu ? "cpu" : "gpu", o->epochs.load(), o->retired.load(),
                (unsigned long long)o->revision.load());
    return 0;
}
} // namespace source_gate
