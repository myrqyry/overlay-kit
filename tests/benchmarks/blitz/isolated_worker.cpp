// Renderer process owns all Vulkan/wgpu/Rust state. No GL imports or OBS link.
#include "isolated_wire.hpp"
#include "gpu_interop.hpp"
#include <sys/socket.h>
#include <sys/resource.h>
#include <sys/prctl.h>
#include <signal.h>
#include <unistd.h>
#include <cerrno>
#include <cstdlib>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>
#include <array>
#include <chrono>
extern "C" void *blitz_probe_session_new(uint32_t, uint32_t);
extern "C" int blitz_probe_session_render(void *, const uint8_t *, size_t, uint8_t *, size_t);
extern "C" void blitz_probe_session_free(void *);
static bool transfer(void *buf, size_t n, bool writing) {
    auto *p = static_cast<uint8_t *>(buf);
    while (n) {
        ssize_t r = writing ? send(0, p, n, MSG_NOSIGNAL) : recv(0, p, n, 0);
        if (r < 0 && errno == EINTR)
            continue;
        if (r <= 0)
            return false;
        p += r;
        n -= r;
    }
    return true;
}
int main(int argc, char **argv) {
    if (argc != 7)
        return 2;
    // Do not leave a renderer running after the supervising host exits.
    auto parent = static_cast<pid_t>(std::strtol(argv[3], nullptr, 10));
    if (prctl(PR_SET_PDEATHSIG, SIGKILL) != 0 || getppid() != parent)
        return 2;
    rlimit no_core{0, 0};
    setrlimit(RLIMIT_CORE, &no_core);
    std::array<uint8_t, 16> uuid{};
    bool gpu = std::strlen(argv[1]) == 32;
    if (gpu)
        for (unsigned i = 0; i < 16; ++i) {
            char byte[] = {argv[1][2 * i], argv[1][2 * i + 1], 0};
            char *end = nullptr;
            auto v = std::strtoul(byte, &end, 16);
            if (end != byte + 2)
                return 2;
            uuid[i] = uint8_t(v);
        }
    char *end = nullptr;
    auto w = std::strtoul(argv[4], &end, 10);
    if (*end || w > 1280)
        return 2;
    auto height = std::strtoul(argv[5], &end, 10);
    if (*end || height > 720 || !valid_size(w, height))
        return 2;
    const bool fresh = std::string(argv[6]) == "fresh";
    const auto bytes = frame_bytes(w, height);
    void *ctx =
        gpu ? blitz_gpu_open_sized(uuid.data(), w, height) : blitz_probe_session_new(w, height);
    if (!ctx)
        return 3;
    std::fprintf(stderr, "[blitz-isolated-worker] backend=%s pid=%d\n", gpu ? "gpu" : "cpu",
                 int(getpid()));
    std::fprintf(stderr, "[blitz-isolated-worker] document=%s\n",
                 gpu && fresh ? "fresh" : "retained");
    std::vector<uint8_t> pixels(bytes);
    unsigned count = 0;
    for (;;) {
        IsolatedHeader h{};
        if (!transfer(&h, sizeof(h), false))
            break;
        if (h.magic != isolated_magic || !h.revision || !h.size || h.size > 65536 || h.status ||
            h.reserved)
            return 4;
        std::string html(h.size, '\0');
        if (!transfer(html.data(), html.size(), false))
            return 4;
        if (++count == 2) {
            if (std::string(argv[2]) == "crash") {
                std::fprintf(stderr, "[blitz-isolated-worker] injected abort\n");
                std::abort();
            }
            if (std::string(argv[2]) == "hang") {
                std::fprintf(stderr, "[blitz-isolated-worker] injected hang\n");
                for (;;)
                    pause();
            }
        }
        const auto *data = reinterpret_cast<const uint8_t *>(html.data());
        const auto start = std::chrono::steady_clock::now();
        int rc =
            gpu ? (fresh ? blitz_gpu_reference_rgba : blitz_gpu_retained_rgba)(
                      ctx, data, html.size(), pixels.data(), pixels.size())
                : blitz_probe_session_render(ctx, data, html.size(), pixels.data(), pixels.size());
        if (rc == 2)
            return 5;
        auto us = std::chrono::duration_cast<std::chrono::microseconds>(
                      std::chrono::steady_clock::now() - start)
                      .count();
        std::fprintf(stderr, "[blitz-isolated-worker] render rev=%llu size=%lux%lu us=%lld\n",
                     (unsigned long long)h.revision, w, height, (long long)us);
        IsolatedHeader response{h.revision, isolated_magic, rc ? 0u : bytes, uint32_t(rc)};
        if (!transfer(&response, sizeof(response), true) ||
            (!rc && !transfer(pixels.data(), pixels.size(), true)))
            break;
    }
    if (gpu)
        blitz_gpu_close(ctx);
    else
        blitz_probe_session_free(ctx);
    return 0;
}
