// Included by the disposable hardware probe after its GL import helpers.
// OBS video callback owns GL; a dedicated worker owns the Rust context.
#include "gpu_publication.hpp"
#include <atomic>
#include <condition_variable>
#include <mutex>
#include <thread>
extern "C" void *blitz_probe_session_new(uint32_t, uint32_t);
extern "C" int blitz_probe_session_render(void *, const uint8_t *, size_t, uint8_t *, size_t);
extern "C" void blitz_probe_session_free(void *);
struct ConcurrentProbe {
    std::mutex mutex;
    std::condition_variable cv;
    GpuPublication p;
    std::array<BlitzGpuSlot, 2> exports{};
    std::array<ImportedSlot, 2> imports{};
    std::thread worker;
    gs_texrender_t *target = nullptr;
    bool initialized = false, supported = false, imports_destroyed = false, drained = false;
    bool pause_selection = false;
    bool cpu_mode = false;
    std::array<std::vector<uint8_t>, 2> cpu_pixels;
    bool producer_enabled = true; // guarded by mutex, set before starting worker
    std::atomic<uint64_t> gate{0}, gate_reached{0};
    std::atomic<uint64_t> drawn{0}, ticks{0}, busy_skips{0}, stale_returns{0}, invalid{0};
    std::atomic<uint64_t> callback_max_us{0}, displayed_mask{0};
    std::atomic<bool> worker_done{false}, producer_failed{false};
    std::thread::id worker_id;
    using Phase = GpuPublication::Phase;
    void run(std::array<uint8_t, 16> uuid, bool allow_cpu = false, bool try_gpu = true,
             unsigned width = W, unsigned height = H, bool fail_pool = false,
             unsigned submit_fault = 0) {
        worker_id = std::this_thread::get_id();
        void *ctx = try_gpu ? blitz_gpu_open_sized(uuid.data(), width, height) : nullptr;
        if (ctx)
            CHECK(blitz_gpu_set_submit_fault(ctx, submit_fault) == 0);
        if (ctx && blitz_gpu_slots_init_checked(ctx, exports.data(), 2, fail_pool) != 0) {
            blog(LOG_WARNING,
                 "[blitz-native-qualification] GPU pool initialization failed; falling back");
            blitz_gpu_close(ctx);
            ctx = nullptr;
        }
        void *cpu = !ctx && allow_cpu ? blitz_probe_session_new(width, height) : nullptr;
        uint64_t cpu_generation = 0;
        if (cpu)
            for (auto &pixels : cpu_pixels)
                pixels.resize(width * height * 4);
        {
            std::lock_guard<std::mutex> lock(mutex);
            initialized = true;
            supported = ctx != nullptr || cpu != nullptr;
            cpu_mode = cpu != nullptr;
        }
        cv.notify_all();
        if (!ctx && !cpu) {
            worker_done = true;
            return;
        }
        for (;;) {
            std::unique_lock<std::mutex> lock(mutex);
            cv.wait(lock, [&] {
                return p.has_return() || (producer_enabled && p.has_work()) || p.drained();
            });
            if (auto r = p.next_return()) {
                lock.unlock();
                if (ctx)
                    CHECK(blitz_gpu_slot_returned(ctx, r->slot, r->generation) == 0);
                lock.lock();
                CHECK(p.recycle(*r));
                lock.unlock();
                cv.notify_all();
                continue;
            }
            if (p.drained())
                break;
            auto work = p.next();
            CHECK(work);
            lock.unlock();
            uint64_t generation = 0;
            int rc = 0;
            if (ctx)
                rc = blitz_gpu_slot_render(ctx, work->slot,
                                           reinterpret_cast<const uint8_t *>(work->html.data()),
                                           work->html.size(), &generation);
            else {
                auto &pixels = cpu_pixels[work->slot];
                rc = blitz_probe_session_render(
                    cpu, reinterpret_cast<const uint8_t *>(work->html.data()), work->html.size(),
                    pixels.data(), pixels.size());
                if (rc ==
                    2) { // poisoned CPU session: blank current revision, rebuild for future work
                    blitz_probe_session_free(cpu);
                    cpu = blitz_probe_session_new(width, height);
                    CHECK(cpu);
                }
                if (!rc)
                    generation = ++cpu_generation;
            }

            if (rc) {
                CHECK(!generation);
                ++invalid;
            }
            // Controlled test gate holds a completed real GPU export before it
            // can become Ready. Never hold mutex or graphics while paused.
            if (gate.load() == work->revision) {
                gate_reached = work->revision;
                std::unique_lock<std::mutex> pause(mutex);
                cv.wait(pause, [&] { return gate.load() != work->revision; });
            }
            lock.lock();
            CHECK(p.complete(*work, generation));
            if (ctx && rc == 2) {
                // Proven pre-submission error. No new generation was exported.
                // Retire the still-valid older generations normally.
                producer_failed = true;
                p.close();
                blog(LOG_WARNING, "[blitz-native-qualification] recoverable producer failure; "
                                  "retiring GPU epoch");
            }
            lock.unlock();
            cv.notify_all();
        }
        if (ctx)
            CHECK(blitz_gpu_slots_drain(ctx) == 0);
        {
            std::unique_lock<std::mutex> lock(mutex);
            drained = true;
            cv.notify_all();
            cv.wait(lock, [&] { return imports_destroyed; });
        }
        if (ctx) {
            CHECK(blitz_gpu_slots_destroy(ctx) == 0);
            blitz_gpu_close(ctx);
        }
        if (cpu)
            blitz_probe_session_free(cpu);
        worker_done = true;
    }
    uint64_t admit(std::string html) {
        uint64_t r;
        {
            std::lock_guard<std::mutex> lock(mutex);
            r = p.admit(std::move(html));
        }
        cv.notify_all();
        return r;
    }
    static void callback(void *ptr, uint32_t, uint32_t) {
        static_cast<ConcurrentProbe *>(ptr)->tick();
    }
    void tick() {
        auto start = std::chrono::steady_clock::now();
        CHECK(std::this_thread::get_id() != worker_id);
        ++ticks;
        uint64_t revision = 0;
        gs_texture_t *texture = nullptr;
        std::unique_lock<std::mutex> lock(mutex, std::try_to_lock);
        if (lock.owns_lock()) {
            // Stale ready frames must consume their forward semaphore even
            // when never sampled. A displayed frame already consumed it.
            for (size_t i = 0; i < 2; ++i) {
                const auto s = p.slots[i];
                if ((s.phase == Phase::Ready || s.phase == Phase::Displayed) && !p.current(i)) {
                    if (s.phase == Phase::Ready) {
                        imports[i].wait_ready();
                        ++stale_returns;
                    }
                    imports[i].signal_return();
                    CHECK(p.returned(i, s.generation));
                }
            }
            if (!pause_selection) {
                for (size_t i = 0; i < 2; ++i)
                    if (p.current(i)) {
                        auto s = p.slots[i];
                        if (s.phase == Phase::Ready) {
                            imports[i].wait_ready();
                            CHECK(p.display(i));
                        }
                        texture = imports[i].texture;
                        revision = s.revision;
                        break;
                    }
            }
        } else
            ++busy_skips;
        // Persistent test target, blank on contention/new revision/failure.
        // Keep the short state lock through the draw submission so admission
        // cannot linearize between selecting and submitting a stale frame.
        // No producer wait, staging readback, or glFinish in this callback.
        gs_texrender_reset(target);
        CHECK(gs_texrender_begin(target, W, H));
        gs_ortho(0, W, 0, H, -100, 100);
        vec4 color;
        vec4_set(&color, 0, 0, 0, 0);
        gs_clear(GS_CLEAR_COLOR, &color, 0, 0);
        if (texture) {
            gs_blend_state_push();
            gs_blend_function(GS_BLEND_ONE, GS_BLEND_ZERO);
            auto *effect = obs_get_base_effect(OBS_EFFECT_DEFAULT);
            gs_effect_set_texture(gs_effect_get_param_by_name(effect, "image"), texture);
            while (gs_effect_loop(effect, "Draw"))
                gs_draw_sprite(texture, 0, W, H);
            gs_blend_state_pop();
        }
        gs_texrender_end(target);
        drawn = revision;
        if (revision) {
            CHECK(revision < 64);
            displayed_mask.fetch_or(uint64_t(1) << revision);
        }
        if (lock.owns_lock()) {
            lock.unlock();
            cv.notify_one();
        }
        const uint64_t us = std::chrono::duration_cast<std::chrono::microseconds>(
                                std::chrono::steady_clock::now() - start)
                                .count();
        auto previous = callback_max_us.load();
        while (us > previous && !callback_max_us.compare_exchange_weak(previous, us)) {
        }
    }
    template <class F> void until(F predicate) {
        auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(10);
        while (!predicate()) {
            CHECK(std::chrono::steady_clock::now() < deadline);
            std::this_thread::sleep_for(std::chrono::milliseconds(2));
        }
    }
    // Main test thread only. Capture is an oracle, never part of callback.
    void capture(uint64_t revision, const std::string &file) {
        std::vector<uint8_t> pixels;
        until([&] {
            obs_enter_graphics();
            if (drawn.load() != revision || !gs_texrender_get_texture(target)) {
                obs_leave_graphics();
                return false;
            }
            auto *stage = gs_stagesurface_create(W, H, GS_RGBA_UNORM);
            CHECK(stage);
            gs_stage_texture(stage, gs_texrender_get_texture(target));
            uint8_t *data = nullptr;
            uint32_t stride = 0;
            CHECK(gs_stagesurface_map(stage, &data, &stride) && stride >= W * 4);
            for (unsigned y = 0; y < H; ++y)
                pixels.insert(pixels.end(), data + y * stride, data + y * stride + W * 4);
            gs_stagesurface_unmap(stage);
            gs_stagesurface_destroy(stage);
            obs_leave_graphics();
            return true;
        });
        std::ofstream out(file, std::ios::binary);
        out.write(reinterpret_cast<const char *>(pixels.data()), pixels.size());
        CHECK(out.good());
    }
    void unpause() {
        {
            std::lock_guard<std::mutex> lock(mutex);
            gate = 0;
        }
        cv.notify_all();
    }
};
static int concurrent_slots(const std::array<uint8_t, 16> &uuid, const std::string &dir) {
    ConcurrentProbe s;
    s.worker = std::thread([&] { s.run(uuid); });
    {
        std::unique_lock<std::mutex> lock(s.mutex);
        CHECK(s.cv.wait_for(lock, std::chrono::seconds(10), [&] { return s.initialized; }));
    }
    if (!s.supported) {
        s.worker.join();
        return 77;
    }
    obs_enter_graphics();
    for (size_t i = 0; i < 2; ++i)
        s.imports[i].import(s.exports[i]);
    s.target = gs_texrender_create(GS_RGBA_UNORM, GS_ZS_NONE);
    CHECK(s.target);
    obs_leave_graphics();
    obs_add_main_render_callback(ConcurrentProbe::callback, &s);
    s.until([&] { return s.ticks.load() > 0; });
    const auto initial = fixture(dir, 0), added = fixture(dir, 1), removed = fixture(dir, 2),
               clear = fixture(dir, 3);
    auto rev = s.admit(initial);
    CHECK(rev == 1);
    s.capture(rev, dir + "/concurrent-0.rgba");
    // Completed older GPU work is deliberately held before Ready publication.
    s.gate = 2;
    CHECK(s.admit(added) == 2);
    s.until([&] { return s.gate_reached.load() == 2; });
    CHECK(s.admit(clear) == 3);
    const auto before = s.ticks.load();
    s.until([&] { return s.ticks.load() >= before + 3; });
    s.capture(0, dir + "/concurrent-1.rgba"); // blank while worker held
    CHECK(s.gate_reached.load() == 2);
    s.unpause();
    s.capture(3, dir + "/concurrent-2.rgba");
    s.until([&] { return s.stale_returns.load() >= 1; });
    // A ready frame superseded before selection must also be returned.
    {
        std::lock_guard<std::mutex> lock(s.mutex);
        s.pause_selection = true;
    }
    CHECK(s.admit(added) == 4);
    s.until([&] {
        std::lock_guard<std::mutex> lock(s.mutex);
        for (auto &slot : s.p.slots)
            if (slot.phase == ConcurrentProbe::Phase::Ready && slot.revision == 4)
                return true;
        return false;
    });
    CHECK(s.admit(removed) == 5);
    s.until([&] { return s.stale_returns.load() >= 2; });
    {
        std::lock_guard<std::mutex> lock(s.mutex);
        s.pause_selection = false;
    }
    s.capture(5, dir + "/concurrent-3.rgba");
    // Invalid latest snapshot must blank instead of keeping old content.
    CHECK(s.admit("<div class=\"panel\">invalid</div></body></html>") == 6);
    s.until([&] { return s.invalid.load() == 1; });
    s.capture(0, dir + "/concurrent-4.rgba");
    CHECK(s.admit(initial) == 7);
    s.capture(7, dir + "/concurrent-5.rgba");
    // Deliberately hold the mailbox lock while actual callbacks run. They
    // must skip rather than block on it (no capture under the held lock).
    {
        std::lock_guard<std::mutex> lock(s.mutex);
        auto skips = s.busy_skips.load();
        s.until([&] { return s.busy_skips.load() >= skips + 2; });
    }
    // Coalesce ten admissions behind a real completed-but-unpublished export.
    s.gate = 8;
    CHECK(s.admit(added) == 8);
    s.until([&] { return s.gate_reached.load() == 8; });
    for (unsigned i = 0; i < 10; ++i)
        CHECK(s.admit(i == 9 ? clear : (i % 2 ? initial : removed)) == 9 + i);
    auto burst_tick = s.ticks.load();
    s.until([&] { return s.ticks.load() >= burst_tick + 3; });
    s.capture(0, dir + "/concurrent-6.rgba");
    s.unpause();
    s.capture(18, dir + "/concurrent-7.rgba");
    s.until([&] { return s.stale_returns.load() >= 3; });
    // Close while completed GPU work is held by the worker.
    s.gate = 19;
    CHECK(s.admit(added) == 19);
    s.until([&] { return s.gate_reached.load() == 19; });
    {
        std::lock_guard<std::mutex> lock(s.mutex);
        s.p.close();
    }
    CHECK(!s.admit(removed));
    s.unpause();
    s.until([&] {
        std::lock_guard<std::mutex> lock(s.mutex);
        return s.drained;
    });
    obs_remove_main_render_callback(ConcurrentProbe::callback, &s);
    obs_enter_graphics();
    for (auto &slot : s.imports)
        slot.destroy();
    gs_texrender_destroy(s.target);
    obs_leave_graphics();
    {
        std::lock_guard<std::mutex> lock(s.mutex);
        s.imports_destroyed = true;
    }
    s.cv.notify_all();
    s.worker.join();
    CHECK(s.worker_done);
    CHECK(s.stale_returns.load() >= 4);
    const uint64_t expected_mask = (uint64_t(1) << 1) | (uint64_t(1) << 3) | (uint64_t(1) << 5) |
                                   (uint64_t(1) << 7) | (uint64_t(1) << 18);
    CHECK(s.displayed_mask.load() == expected_mask);
    std::printf("Displayed revisions: 1,3,5,7,18 only; burst coalesced; no stale draw\n");
    std::printf("PASS: concurrent real OBS callback; ticks=%llu busy_skips=%llu stale_returns=%llu "
                "invalid=%llu max_callback_us=%llu; ordered close\n",
                (unsigned long long)s.ticks.load(), (unsigned long long)s.busy_skips.load(),
                (unsigned long long)s.stale_returns.load(), (unsigned long long)s.invalid.load(),
                (unsigned long long)s.callback_max_us.load());
    return 0;
}
