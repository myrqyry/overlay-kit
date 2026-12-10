// Qualification-only source. Rendering happens in a child process; the host
// only accepts complete bounded pixel frames and uploads conventional textures.
#include <obs-module.h>
#include <epoxy/gl.h>
#include "isolated_wire.hpp"
#include "append_policy.hpp"
#include <obs-properties.h>
#include <algorithm>
#include <array>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <filesystem>
#include <mutex>
#include <memory>
#include <cstdlib>
#include <thread>
#include <vector>
#include <string>
#include <cstdio>
#include <cerrno>
#include <spawn.h>
#include <poll.h>
#include <signal.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>
extern char **environ;
OBS_DECLARE_MODULE()
namespace {
using Clock = std::chrono::steady_clock;
using namespace std::chrono_literals;
std::string worker_path, relay_path, gpu_uuid;
std::atomic<unsigned> created{0}, destroyed{0};
struct Child {
    pid_t pid = -1;
    int fd = -1;
    uint64_t size_key = 0;
    ~Child() { stop(); }
    bool start(const std::string &backend, const std::string &fault, uint64_t size, bool fresh) {
        if (pid != -1)
            return false;
        int pair[2];
        if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, pair) != 0)
            return false;
        // In an OBS host stdin/stdout/stderr are open. Reject rather than
        // accidentally remapping a low descriptor if the assumption fails.
        if (pair[0] < 3 || pair[1] < 3) {
            close(pair[0]);
            close(pair[1]);
            return false;
        }
        posix_spawn_file_actions_t actions;
        int rc = posix_spawn_file_actions_init(&actions);
        if (rc) {
            close(pair[0]);
            close(pair[1]);
            return false;
        }
        rc = posix_spawn_file_actions_adddup2(&actions, pair[1], 0);
        if (!rc)
            rc = posix_spawn_file_actions_addclosefrom_np(&actions, 3);
        std::string parent = std::to_string(getpid());
        std::string width = std::to_string(uint32_t(size >> 32)),
                    height = std::to_string(uint32_t(size));
        char *args[] = {worker_path.data(),
                        const_cast<char *>(backend.c_str()),
                        const_cast<char *>(fault.c_str()),
                        parent.data(),
                        width.data(),
                        height.data(),
                        const_cast<char *>(fresh ? "fresh" : "retained"),
                        nullptr};
        pid_t child = -1;
        if (!rc)
            rc = posix_spawn(&child, worker_path.c_str(), &actions, nullptr, args, environ);
        posix_spawn_file_actions_destroy(&actions);
        close(pair[1]);
        if (rc) {
            close(pair[0]);
            return false;
        }
        size_key = size;
        pid = child;
        fd = pair[0];
        blog(LOG_INFO, "[blitz-isolated] started %s pid=%d", backend == "cpu" ? "cpu" : "gpu",
             int(pid));
        return true;
    }
    bool start_relay(int port, const std::string &scopes, bool art, const std::string &style,
                     const std::string &safety, bool rolling) {
        if (pid != -1)
            return false;
        int pair[2];
        if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, pair) != 0)
            return false;
        if (pair[0] < 3 || pair[1] < 3) {
            close(pair[0]);
            close(pair[1]);
            return false;
        }
        posix_spawn_file_actions_t actions;
        int rc = posix_spawn_file_actions_init(&actions);
        if (rc) {
            close(pair[0]);
            close(pair[1]);
            return false;
        }
        rc = posix_spawn_file_actions_adddup2(&actions, pair[1], 0);
        if (!rc)
            rc = posix_spawn_file_actions_adddup2(&actions, pair[1], 1);
        if (!rc)
            rc = posix_spawn_file_actions_addclosefrom_np(&actions, 3);
        auto port_text = std::to_string(port);
        char *args[] = {const_cast<char *>(BLITZ_NODE_EXECUTABLE),
                        relay_path.data(),
                        port_text.data(),
                        const_cast<char *>(scopes.c_str()),
                        const_cast<char *>(art ? "png" : "off"),
                        const_cast<char *>(style.c_str()),
                        const_cast<char *>(safety.c_str()),
                        const_cast<char *>(rolling ? "rolling" : "strict"),
                        nullptr};
        pid_t child = -1;
        if (!rc)
            rc = posix_spawn(&child, BLITZ_NODE_EXECUTABLE, &actions, nullptr, args, environ);
        posix_spawn_file_actions_destroy(&actions);
        close(pair[1]);
        if (rc) {
            close(pair[0]);
            return false;
        }
        pid = child;
        fd = pair[0];
        blog(LOG_INFO, "[blitz-isolated] started relay pid=%d", int(pid));
        return true;
    }
    bool stop() {
        if (fd >= 0) {
            close(fd);
            fd = -1;
        }
        if (pid < 0)
            return true;
        // Only the exact unreaped child PID is signalled. Never kill a process
        // group or wait while holding a source/graphics lock.
        int status = 0;
        auto reap = [&] {
            pid_t r;
            do {
                r = waitpid(pid, &status, WNOHANG);
            } while (r < 0 && errno == EINTR);
            return r;
        };
        // EOF is a graceful shutdown request for a healthy child.
        pid_t done = reap();
        const auto grace = Clock::now() + 100ms;
        while (done == 0 && Clock::now() < grace) {
            std::this_thread::sleep_for(10ms);
            done = reap();
        }
        if (done == 0) {
            kill(pid, SIGKILL);
            auto until = Clock::now() + 1s;
            do {
                done = reap();
                if (done == 0)
                    std::this_thread::sleep_for(10ms);
            } while ((done == 0 || (done < 0 && errno == EINTR)) && Clock::now() < until);
        }
        if (done == pid || (done < 0 && errno == ECHILD)) {
            blog(LOG_INFO, "[blitz-isolated] reaped pid=%d status=%d", int(pid), status);
            pid = -1;
            return true;
        }
        blog(LOG_ERROR, "[blitz-isolated] child not reaped; no replacement permitted");
        return false;
    }
    bool io(void *data, size_t size, bool send_data, Clock::time_point deadline,
            const std::atomic<bool> &closing, const std::atomic<uint64_t> &epoch, uint64_t token) {
        auto *p = static_cast<uint8_t *>(data);
        while (size && !closing && epoch.load() == token) {
            auto left =
                std::chrono::duration_cast<std::chrono::milliseconds>(deadline - Clock::now())
                    .count();
            if (left <= 0)
                return false;
            pollfd f{fd, short(send_data ? POLLOUT : POLLIN), 0};
            int r = poll(&f, 1, int(std::min<int64_t>(left, 50)));
            if (r < 0 && errno == EINTR)
                continue;
            if (r < 0)
                return false;
            if (!r)
                continue;
            auto n = send_data ? send(fd, p, size, MSG_DONTWAIT | MSG_NOSIGNAL)
                               : recv(fd, p, size, MSG_DONTWAIT);
            if (n < 0 && (errno == EINTR || errno == EAGAIN))
                continue;
            if (n <= 0)
                return false;
            p += n;
            size -= n;
        }
        return size == 0;
    }
    int render(uint64_t rev, std::string &html, std::vector<uint8_t> &pixels,
               const std::atomic<bool> &closing, const std::atomic<uint64_t> &epoch,
               uint64_t token) {
        const auto start = Clock::now();
        const auto deadline = Clock::now() + 4s;
        IsolatedHeader req{rev, isolated_magic, uint32_t(html.size()), 0}, response{};
        if (!io(&req, sizeof(req), true, deadline, closing, epoch, token) ||
            !io(html.data(), html.size(), true, deadline, closing, epoch, token) ||
            !io(&response, sizeof(response), false, deadline, closing, epoch, token))
            return -1;
        if (response.magic != isolated_magic || response.revision != rev || response.reserved ||
            response.status > 1 || response.size != (response.status ? 0u : pixels.size()))
            return -1;
        if (response.status)
            return 1;
        const auto body_start = Clock::now();
        if (!io(pixels.data(), pixels.size(), false, deadline, closing, epoch, token))
            return -1;
        auto us = [](auto duration) {
            return (long long)std::chrono::duration_cast<std::chrono::microseconds>(duration)
                .count();
        };
        blog(LOG_INFO, "[blitz-isolated] frame rev=%llu bytes=%zu exchange_us=%lld receive_us=%lld",
             (unsigned long long)rev, pixels.size(), us(Clock::now() - start),
             us(Clock::now() - body_start));
        return 0;
    }
};
struct Source {
    std::mutex mutex;
    std::condition_variable cv;
    std::atomic<bool> closing{false};
    uint64_t requested = 0, settled = 0, uploaded = 0, texture_size = 0;
    std::atomic<uint64_t> size_key{uint64_t(isolated_w) << 32 | isolated_h}, size_epoch{0};
    std::string html, fault;
    std::vector<uint8_t> pixels = std::vector<uint8_t>(isolated_bytes);
    bool valid = false, fresh = false, live = false, hold_publication = false;
    int relay_port = 0;
    bool relay_art = false, relay_rolling = false;
    uint64_t presentation_epoch = 0;
    Clock::time_point last_frame_started{};
    std::string relay_scopes, relay_style = "0,4,18,8,50", relay_safety = "off";
    enum class RelayState { Disabled, Connecting, Connected, Failed };
    std::atomic<RelayState> relay_state{RelayState::Disabled};
    std::atomic<unsigned> last_backend{0};
    std::string status() const {
        const char *state = "Disabled";
        switch (relay_state.load()) {
        case RelayState::Connecting:
            state = "Connecting / reconnecting";
            break;
        case RelayState::Connected:
            state = "Local relay heartbeat received";
            break;
        case RelayState::Failed:
            state = "Relay helper failed; change settings to retry";
            break;
        default:
            break;
        }
        const auto backend = last_backend.load();
        return std::string("Local relay: ") + state + " | Last successful renderer: " +
               (backend == 1   ? "GPU"
                : backend == 2 ? "CPU"
                               : "none") +
               " (not provider health)";
    }
    std::atomic<uint64_t> relay_epoch{0};
    gs_texture_t *texture = nullptr;
    std::thread thread, relay_thread;
    // Caller holds mutex. Preserve old pixels for exact append, or explicitly
    // ordinary single-row eviction in opt-in rolling mode, at the same size.
    void admit_locked(std::string next, int64_t w, int64_t h, bool append = false,
                      bool force = false, bool ordinary = false) {
        if (next.empty() || next.size() > 65536)
            next = "invalid";
        const auto old = size_key.load();
        const auto size =
            w >= 1 && w <= 1280 && h >= 1 && h <= 720 ? (uint64_t(w) << 32 | uint64_t(h)) : old;
        if (closing || (!force && html == next && size == old))
            return;
        if (size != old) {
            size_key = size;
            ++size_epoch;
        }
        const bool safe = size == old && ((append && pure_append(html, next)) ||
                                          (relay_rolling && ordinary && pure_roll(html, next)));
        if (!safe)
            ++presentation_epoch;
        valid = valid && safe;
        html = std::move(next);
        ++requested;
        cv.notify_all();
    }
    void admit(std::string next, int64_t w, int64_t h) {
        std::lock_guard<std::mutex> lock(mutex);
        admit_locked(std::move(next), w, h);
    }
    void configure(obs_data_t *d) {
        auto port = obs_data_get_int(d, "relay_port");
        std::string scopes = obs_data_get_string(d, "relay_scopes");
        bool art = obs_data_get_bool(d, "relay_artwork");
        bool rolling = obs_data_get_bool(d, "rolling_frames");
        std::string safety = obs_data_get_string(d, "emote_safety");
        if (safety != "flagged" && safety != "static-only")
            safety = "off";
        auto value = [&](const char *name, int64_t low, int64_t high, int64_t fallback) {
            auto n = obs_data_get_int(d, name);
            return n >= low && n <= high ? n : fallback;
        };
        auto style = std::to_string(obs_data_get_bool(d, "responsive_width") ? 1 : 0) + "," +
                     std::to_string(value("max_rows", 1, 8, 4)) + "," +
                     std::to_string(value("font_size", 12, 24, 18)) + "," +
                     std::to_string(value("row_gap", 0, 24, 8)) + "," +
                     std::to_string(value("panel_opacity", 0, 100, 50));
        // Child validates canonical scope names using the existing TS normalizer.
        // This cheap outer bound also keeps the argv and spawn retry bounded.
        if (port < 1 || port > 65535 || scopes.empty() || scopes.size() > 1024 ||
            scopes.find_first_not_of(
                "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-: ,") !=
                std::string::npos) {
            port = 0;
            scopes.clear();
        }
        std::lock_guard<std::mutex> lock(mutex);
        if (closing)
            return;
        auto w = obs_data_get_int(d, "width"), h = obs_data_get_int(d, "height");
        if (relay_port != port || relay_scopes != scopes || relay_art != art ||
            relay_style != style || relay_safety != safety || relay_rolling != rolling ||
            requested == 0) {
            relay_port = int(port);
            relay_state = port ? RelayState::Connecting : RelayState::Disabled;
            relay_art = art;
            relay_rolling = rolling;
            relay_style = std::move(style);
            relay_safety = std::move(safety);
            relay_scopes = std::move(scopes);
            ++relay_epoch;
            admit_locked("invalid", w, h, false, true);
        } else
            admit_locked(html, w, h);
        cv.notify_all();
    }
    void relay_run() {
        try {
            Child child;
            uint64_t token = 0;
            unsigned failures = 0;
            while (!closing) {
                std::unique_lock<std::mutex> lock(mutex);
                cv.wait(lock, [&] { return closing || relay_epoch.load() != token; });
                if (closing)
                    break;
                token = relay_epoch.load();
                const auto port = relay_port;
                const auto scopes = relay_scopes;
                const bool art = relay_art;
                const auto style = relay_style;
                const auto safety = relay_safety;
                const bool rolling = relay_rolling;
                failures = 0;
                lock.unlock();
                while (!closing && relay_epoch.load() == token && port && failures < 3) {
                    uint64_t sequence = 0;
                    if (child.start_relay(port, scopes, art, style, safety, rolling)) {
                        while (!closing && relay_epoch.load() == token) {
                            IsolatedHeader header{};
                            const auto deadline = Clock::now() + 3s;
                            if (!child.io(&header, sizeof(header), false, deadline, closing,
                                          relay_epoch, token) ||
                                header.magic != isolated_magic || header.reserved ||
                                header.revision <= sequence || header.status > 5 ||
                                (header.status >= 4 && !rolling) || header.size > 65536 ||
                                ((header.status == 0 || header.status >= 4) ? header.size == 0
                                                                            : header.size != 0))
                                break;
                            sequence = header.revision;
                            if (header.status == 3) {
                                lock.lock();
                                if (!closing && relay_epoch.load() == token)
                                    relay_state = RelayState::Connected;
                                lock.unlock();
                                continue;
                            }
                            if (header.status == 2) {
                                failures = 0;
                                continue;
                            }
                            std::string next(header.size, '\0');
                            if (header.size && !child.io(next.data(), next.size(), false, deadline,
                                                         closing, relay_epoch, token))
                                break;
                            lock.lock();
                            if (!closing && relay_epoch.load() == token) {
                                if (header.status == 1)
                                    relay_state = RelayState::Connecting;
                                const auto size = size_key.load();
                                admit_locked(header.status == 1 ? "invalid" : std::move(next),
                                             uint32_t(size >> 32), uint32_t(size),
                                             header.status == 0 || header.status == 4,
                                             header.status == 5, header.status == 4);
                            }
                            lock.unlock();
                        }
                    }
                    lock.lock();
                    if (!closing && relay_epoch.load() == token) {
                        relay_state = RelayState::Connecting;
                        const auto size = size_key.load();
                        admit_locked("invalid", uint32_t(size >> 32), uint32_t(size));
                    }
                    lock.unlock();
                    if (!child.stop()) {
                        lock.lock();
                        if (!closing && relay_epoch.load() == token)
                            relay_state = RelayState::Failed;
                        lock.unlock();
                        break;
                    }
                    ++failures;
                    lock.lock();
                    if (failures >= 3 && !closing && relay_epoch.load() == token)
                        relay_state = RelayState::Failed;
                    cv.wait_for(lock, 500ms,
                                [&] { return closing || relay_epoch.load() != token; });
                    lock.unlock();
                }
            }
            child.stop();
        } catch (const std::exception &e) {
            blog(LOG_ERROR, "[blitz-isolated] relay worker failed: %s", e.what());
            relay_state = RelayState::Failed;
            std::lock_guard<std::mutex> lock(mutex);
            const auto size = size_key.load();
            admit_locked("invalid", uint32_t(size >> 32), uint32_t(size));
        }
    }
    void run() {
        try {
            Child child;
            bool gpu = !gpu_uuid.empty();
            std::vector<uint8_t> output;
            bool inject_used = false;
            for (;;) {
                std::unique_lock<std::mutex> lock(mutex);
                cv.wait(lock, [&] { return closing || requested != settled; });
                if (closing)
                    break;
                auto rev = requested;
                auto snapshot = html;
                const auto presentation_token = presentation_epoch;
                const auto render_started = Clock::now();
                const auto size = size_key.load(), token = size_epoch.load();
                lock.unlock();
                if (child.fd >= 0 && child.size_key != size) {
                    if (!child.stop()) {
                        lock.lock();
                        settled = requested;
                        valid = false;
                        continue;
                    }
                }
                output.resize(frame_bytes(uint32_t(size >> 32), uint32_t(size)));
                int rc = -1;
                if (child.fd < 0 && child.pid < 0) {
                    if (child.start(gpu ? gpu_uuid : "cpu", gpu && !inject_used ? fault : "none",
                                    size, fresh))
                        inject_used = true;
                }
                if (child.fd >= 0)
                    rc = child.render(rev, snapshot, output, closing, size_epoch, token);
                if (closing)
                    break;
                if (size_epoch.load() != token) {
                    // A resize cancels the old exchange even if the child is hung.
                    if (!child.stop()) {
                        lock.lock();
                        settled = requested;
                        valid = false;
                    }
                    continue;
                }
                if (rc < 0) {
                    blog(LOG_WARNING, "[blitz-isolated] renderer transport failed; rev=%llu",
                         (unsigned long long)rev);
                    lock.lock();
                    valid = false;
                    lock.unlock();
                    bool reaped = child.stop();
                    if (gpu && reaped) {
                        gpu = false;
                        continue;
                    } // retry latest, never stale work
                    // CPU failure or unreaped worker: fail closed, no respawn loop.
                    lock.lock();
                    settled = requested;
                    valid = false;
                    lock.unlock();
                    continue;
                }
                lock.lock();
                cv.wait(lock, [&] { return !hold_publication || closing || rev != requested; });
                const bool superseded_safe = relay_rolling && rc == 0 && !hold_publication &&
                                             presentation_token == presentation_epoch &&
                                             Clock::now() - render_started <= 500ms;
                if (!closing && (rev == requested || superseded_safe)) {
                    settled = rev;
                    valid = rc == 0;
                    if (valid) {
                        last_backend = gpu ? 1 : 2;
                        last_frame_started = render_started;
                        pixels.swap(output);
                        blog(LOG_INFO, "[blitz-isolated] settled rev=%llu size=%ux%u",
                             (unsigned long long)rev, uint32_t(size >> 32), uint32_t(size));
                    }
                }
            }
            child.stop();
        } catch (const std::exception &e) {
            blog(LOG_ERROR, "[blitz-isolated] worker exception: %s", e.what());
            std::lock_guard<std::mutex> lock(mutex);
            valid = false;
            settled = requested;
        }
    }
    void draw() {
        std::unique_lock<std::mutex> lock(mutex, std::try_to_lock);
        if (!lock.owns_lock() || !valid || closing ||
            (relay_rolling && requested != settled && Clock::now() - last_frame_started > 500ms))
            return;
        const auto size = size_key.load();
        const auto width = uint32_t(size >> 32), height = uint32_t(size);
        if (texture && texture_size != size) {
            gs_texture_destroy(texture);
            texture = nullptr;
        }
        if (!texture) {
            texture = gs_texture_create(width, height, GS_RGBA_UNORM, 1, nullptr, GS_DYNAMIC);
            texture_size = size;
            uploaded = 0;
        }
        if (!texture)
            return;
        if (uploaded != settled) {
            auto begin = Clock::now();
            gs_texture_set_image(texture, pixels.data(), width * 4, false);
            uploaded = settled;
            blog(LOG_INFO, "[blitz-isolated] upload rev=%llu us=%lld", (unsigned long long)settled,
                 (long long)std::chrono::duration_cast<std::chrono::microseconds>(Clock::now() -
                                                                                  begin)
                     .count());
        }
        auto *effect = obs_get_base_effect(OBS_EFFECT_DEFAULT);
        gs_blend_state_push();
        gs_blend_function_separate(GS_BLEND_SRCALPHA, GS_BLEND_INVSRCALPHA, GS_BLEND_ONE,
                                   GS_BLEND_INVSRCALPHA);
        gs_effect_set_texture(gs_effect_get_param_by_name(effect, "image"), texture);
        while (gs_effect_loop(effect, "Draw"))
            gs_draw_sprite(texture, 0, width, height);
        gs_blend_state_pop();
    }
    ~Source() {
        {
            std::lock_guard<std::mutex> lock(mutex);
            closing = true;
        }
        cv.notify_all();
        if (relay_thread.joinable())
            relay_thread.join();
        if (thread.joinable())
            thread.join();
        if (texture) {
            obs_enter_graphics();
            gs_texture_destroy(texture);
            obs_leave_graphics();
        }
    }
};
void update(void *p, obs_data_t *d) {
    auto *s = static_cast<Source *>(p);
    if (s->live)
        s->configure(d);
    else
        s->admit(obs_data_get_string(d, "html"), obs_data_get_int(d, "width"),
                 obs_data_get_int(d, "height"));
}
void *create_impl(obs_data_t *d, obs_source_t *source, bool live) {
    try {
        auto s = std::make_unique<Source>();
        s->live = live;
        s->fault = live ? "none" : obs_data_get_string(d, "test_isolated_fault");
        s->fresh = !live && obs_data_get_bool(d, "test_fresh_gpu");
        if (s->fault != "crash" && s->fault != "hang")
            s->fault = "none";
        update(s.get(), d);
        s->thread = std::thread([p = s.get()] { p->run(); });
        if (live)
            s->relay_thread = std::thread([p = s.get()] { p->relay_run(); });
        proc_handler_add(
            obs_source_get_proc_handler(source),
            "void qualification_status(out int requested, out int settled, out bool valid)",
            [](void *ptr, calldata_t *data) {
                auto *state = static_cast<Source *>(ptr);
                std::lock_guard<std::mutex> lock(state->mutex);
                calldata_set_int(data, "requested", state->requested);
                calldata_set_int(data, "settled", state->settled);
                calldata_set_bool(data, "valid", state->valid);
            },
            s.get());
        if (live)
            proc_handler_add(
                obs_source_get_proc_handler(source), "void qualification_hold(in bool enabled)",
                [](void *ptr, calldata_t *data) {
                    auto *state = static_cast<Source *>(ptr);
                    std::lock_guard<std::mutex> lock(state->mutex);
                    state->hold_publication = calldata_bool(data, "enabled");
                    state->cv.notify_all();
                },
                s.get());
        ++created;
        return s.release();
    } catch (const std::exception &e) {
        blog(LOG_ERROR, "[blitz-isolated] source creation failed: %s", e.what());
        return nullptr;
    }
}
void destroy(void *p) {
    delete static_cast<Source *>(p);
    ++destroyed;
}
} // namespace
MODULE_EXPORT const char *obs_module_name(void) { return "Blitz isolated qualification"; }
bool obs_module_load(void) {
    const char *e = std::getenv("BLITZ_OBS_QUALIFICATION");
    if (!e || std::string(e) != "1")
        return false;
    obs_video_info v{};
    if (!obs_get_video_info(&v))
        return false;
    worker_path =
        (std::filesystem::path(obs_get_module_binary_path(obs_current_module())).parent_path() /
         "lib/blitz-isolated-worker")
            .string();
    std::error_code ec;
    if (!std::filesystem::is_regular_file(worker_path, ec) || ec)
        return false;
    obs_enter_graphics();
    bool gl = gs_get_device_type() == GS_DEVICE_OPENGL;
    if (gl && epoxy_has_gl_extension("GL_EXT_memory_object")) {
        GLint count = 0;
        glGetIntegerv(GL_NUM_DEVICE_UUIDS_EXT, &count);
        if (glGetError() == GL_NO_ERROR && count == 1) {
            std::array<uint8_t, 16> uuid{};
            glGetUnsignedBytei_vEXT(GL_DEVICE_UUID_EXT, 0, uuid.data());
            if (glGetError() == GL_NO_ERROR)
                for (auto x : uuid) {
                    char b[3];
                    std::snprintf(b, sizeof(b), "%02x", x);
                    gpu_uuid += b;
                }
        }
    }
    obs_leave_graphics();
    if (!gl)
        return false;
    obs_source_info i{};
    i.id = "blitz_isolated_lifecycle_probe";
    i.type = OBS_SOURCE_TYPE_INPUT;
    i.output_flags = OBS_SOURCE_VIDEO | OBS_SOURCE_CUSTOM_DRAW;
    i.get_name = [](void *) { return "Blitz isolated renderer probe"; };
    i.create = [](obs_data_t *d, obs_source_t *s) { return create_impl(d, s, false); };
    i.update = update;
    i.destroy = destroy;
    i.get_width = [](void *p) -> uint32_t {
        return uint32_t(static_cast<Source *>(p)->size_key.load() >> 32);
    };
    i.get_height = [](void *p) -> uint32_t {
        return uint32_t(static_cast<Source *>(p)->size_key.load());
    };
    i.video_render = [](void *p, gs_effect_t *) { static_cast<Source *>(p)->draw(); };
    obs_register_source(&i);
    relay_path = (std::filesystem::path(worker_path).parent_path() / "relay-worker.cjs").string();
    if (std::filesystem::is_regular_file(relay_path, ec) && !ec) {
        i.id = "blitz_isolated_chat_probe";
        i.get_name = [](void *) { return "Blitz Native Chat (experimental)"; };
        i.create = [](obs_data_t *d, obs_source_t *s) { return create_impl(d, s, true); };
        i.get_defaults = [](obs_data_t *d) {
            obs_data_set_default_int(d, "relay_port", 5219);
            obs_data_set_default_string(d, "relay_scopes", "");
            obs_data_set_default_bool(d, "relay_artwork", false);
            obs_data_set_default_string(d, "emote_safety", "off");
            obs_data_set_default_bool(d, "rolling_frames", false);
            obs_data_set_default_bool(d, "responsive_width", false);
            obs_data_set_default_int(d, "max_rows", 4);
            obs_data_set_default_int(d, "font_size", 18);
            obs_data_set_default_int(d, "row_gap", 8);
            obs_data_set_default_int(d, "panel_opacity", 50);
            obs_data_set_default_int(d, "width", 640);
            obs_data_set_default_int(d, "height", 360);
        };
        i.get_properties = [](void *ptr) -> obs_properties_t * {
            auto *p = obs_properties_create();
            obs_properties_add_int(p, "relay_port", "Local Overlay Kit relay port", 1, 65535, 1);
            obs_properties_add_text(p, "relay_scopes", "Source scopes (twitch:room, kick:room)",
                                    OBS_TEXT_DEFAULT);
            obs_properties_add_bool(p, "relay_artwork",
                                    "Fetch small static PNG/WebP emotes and badges (provider CDNs)");
            auto *safety = obs_properties_add_list(p, "emote_safety", "Emote artwork filter",
                                                   OBS_COMBO_TYPE_LIST, OBS_COMBO_FORMAT_STRING);
            obs_property_list_add_string(safety, "Off", "off");
            obs_property_list_add_string(safety, "Hide flagged compositions", "flagged");
            obs_property_list_add_string(safety, "Known static only", "static-only");
            obs_properties_add_bool(p, "rolling_frames",
                                    "Smooth ordinary chat churn (up to 500 ms old frame)");
            obs_properties_add_bool(p, "responsive_width", "Responsive panel width");
            obs_properties_add_int_slider(p, "max_rows", "Maximum messages", 1, 8, 1);
            obs_properties_add_int_slider(p, "font_size", "Font size", 12, 24, 1);
            obs_properties_add_int_slider(p, "row_gap", "Row gap", 0, 24, 1);
            obs_properties_add_int_slider(p, "panel_opacity", "Panel opacity (%)", 0, 100, 1);
            obs_properties_add_int(p, "width", "Width", 1, 1280, 1);
            obs_properties_add_int(p, "height", "Height", 1, 720, 1);
            auto *state = static_cast<Source *>(ptr);
            auto status = state ? state->status() : std::string("Local relay: not initialized");
            obs_properties_add_text(p, "relay_status", status.c_str(), OBS_TEXT_INFO);
            obs_properties_add_button2(
                p, "refresh_status", "Refresh connection status",
                [](obs_properties_t *props, obs_property_t *, void *data) {
                    if (!data)
                        return false;
                    auto description = static_cast<Source *>(data)->status();
                    obs_property_set_description(obs_properties_get(props, "relay_status"),
                                                 description.c_str());
                    return true;
                },
                ptr);
            obs_properties_add_text(
                p, "info",
                "Read-only local relay. Bounded native layout and optional static raster artwork. "
                "Unsupported artwork remains text.",
                OBS_TEXT_INFO);
            return p;
        };
        obs_register_source(&i);
    }
    return true;
}
void obs_module_unload(void) {
    blog(LOG_INFO, "[blitz-isolated] unload created=%u destroyed=%u", created.load(),
         destroyed.load());
}
