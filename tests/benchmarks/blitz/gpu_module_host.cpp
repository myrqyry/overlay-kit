// Independent libobs loader; deliberately does not link the Rust renderer or
// the source implementation. Only the installed-layout module supplies them.
#include <obs.h>
#include <graphics/vec4.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdlib>
#include <cstdio>
#include <fstream>
#include <iterator>
#include <iostream>
#include <sstream>
#include <string>
#include <thread>
#include <tuple>
#include <obs-properties.h>
#include <vector>
#define CHECK(x)                                                                                   \
    do {                                                                                           \
        if (!(x)) {                                                                                \
            std::fprintf(stderr, "FAIL %d: %s\n", __LINE__, #x);                                   \
            std::exit(1);                                                                          \
        }                                                                                          \
    } while (0)
constexpr unsigned W = 640, H = 360;
static const char *kind = "blitz_native_gpu_lifecycle_probe";
static bool registered() {
    const char *id = nullptr;
    for (size_t i = 0; obs_enum_input_types(i, &id); ++i)
        if (std::string(id) == kind)
            return true;
    return false;
}
static std::string fixture(const std::string &dir, unsigned n) {
    std::ifstream in(dir + "/stage-" + std::to_string(n) + ".html");
    std::string html((std::istreambuf_iterator<char>(in)), {});
    CHECK(!html.empty());
    return html;
}
static obs_data_t *settings(const std::string &html, unsigned width = W, unsigned height = H) {
    auto *d = obs_data_create();
    obs_data_set_string(d, "html", html.c_str());
    obs_data_set_int(d, "width", width);
    obs_data_set_int(d, "height", height);
    return d;
}
static std::vector<uint8_t> capture(obs_source_t *s, unsigned width = W, unsigned height = H) {
    obs_enter_graphics();
    auto *t = gs_texrender_create(GS_RGBA_UNORM, GS_ZS_NONE);
    auto *stage = gs_stagesurface_create(width, height, GS_RGBA_UNORM);
    CHECK(t && stage);
    CHECK(gs_texrender_begin(t, width, height));
    gs_ortho(0, width, 0, height, -100, 100);
    vec4 blank;
    vec4_set(&blank, 0, 0, 0, 0);
    gs_clear(GS_CLEAR_COLOR, &blank, 0, 0);
    obs_source_video_render(s);
    gs_texrender_end(t);
    gs_stage_texture(stage, gs_texrender_get_texture(t));
    uint8_t *data = nullptr;
    uint32_t stride = 0;
    CHECK(gs_stagesurface_map(stage, &data, &stride) && stride >= width * 4);
    std::vector<uint8_t> result;
    for (unsigned y = 0; y < height; ++y)
        result.insert(result.end(), data + y * stride, data + y * stride + width * 4);
    gs_stagesurface_unmap(stage);
    gs_stagesurface_destroy(stage);
    gs_texrender_destroy(t);
    obs_leave_graphics();
    return result;
}
struct RelayFrame {
    uint64_t revision = 0;
    std::string html;
};
static RelayFrame read_relay_frame() {
    std::string line, extra;
    CHECK(std::getline(std::cin, line) && line.size() <= 64);
    std::istringstream header(line);
    RelayFrame result;
    size_t size = 0;
    CHECK((header >> result.revision >> size) && !(header >> extra) && result.revision &&
          size > 0 && size <= 65536);
    result.html.resize(size);
    CHECK(std::cin.read(result.html.data(), size));
    CHECK(std::cin.get() == '\n');
    return result;
}
static bool acknowledged(obs_source_t *s, uint64_t revision, bool valid = true) {
    calldata_t data;
    calldata_init(&data);
    bool ok = proc_handler_call(obs_source_get_proc_handler(s), "qualification_status", &data) &&
              uint64_t(calldata_int(&data, "requested")) == revision &&
              uint64_t(calldata_int(&data, "settled")) == revision &&
              calldata_bool(&data, "valid") == valid;
    calldata_free(&data);
    return ok;
}
static bool matches(const std::vector<uint8_t> &p, unsigned stage) {
    const unsigned rows = stage == 3 ? 0 : stage == 1 ? 4 : 3;
    for (unsigned i = 0; i < 4; ++i) {
        auto offset = (size_t(52 + 72 * i) * W + 445) * 4;
        if (p[offset + 3] != (i < rows ? 128 : 0))
            return false;
    }
    if (!rows)
        return std::all_of(p.begin(), p.end(), [](uint8_t x) { return !x; });
    // Distinguish same-row-count stage 2 from stage 0 via name color.
    unsigned y = 92, hits = 0;
    const int r = stage == 2 ? 185 : 245, g = stage == 2 ? 170 : 176, b = stage == 2 ? 255 : 112;
    for (unsigned yy = y; yy < y + 35; ++yy)
        for (unsigned x = 70; x < 260; ++x) {
            auto k = (size_t(yy) * W + x) * 4;
            if (p[k + 3] > 240 && std::abs(int(p[k]) - r) < 30 &&
                std::abs(int(p[k + 1]) - g) < 30 && std::abs(int(p[k + 2]) - b) < 30)
                ++hits;
        }
    return hits > 8;
}
int main(int argc, char **argv) {
    CHECK(argc == 3 || argc == 4);
    const std::string package = argv[1], dir = argv[2];
    const bool disabled = argc == 4 && (std::string(argv[3]) == "--disabled" ||
                                        std::string(argv[3]) == "--isolated-disabled");
    const bool fail_import = argc == 4 && std::string(argv[3]) == "--fail-import";
    const bool fail_pool = argc == 4 && std::string(argv[3]) == "--fail-pool";
    const bool fail_forward = argc == 4 && std::string(argv[3]) == "--fail-forward";
    const bool fail_reverse = argc == 4 && std::string(argv[3]) == "--fail-reverse";
    const bool retry_fence = argc == 4 && std::string(argv[3]) == "--retry-fence";
    const std::string mode = argc == 4 ? argv[3] : "";
    const bool isolated = mode == "--isolated-normal" || mode == "--isolated-crash" ||
                          mode == "--isolated-hang" || mode == "--isolated-disabled" ||
                          mode == "--isolated-burst" || mode == "--isolated-resize" ||
                          mode == "--isolated-remove" || mode == "--isolated-resize-hang" ||
                          mode == "--isolated-benchmark" || mode == "--isolated-benchmark-fresh" ||
                          mode == "--isolated-events" || mode == "--isolated-live";
    if (isolated)
        kind = "blitz_isolated_lifecycle_probe";
    if (mode == "--isolated-live")
        kind = "blitz_isolated_chat_probe";
    CHECK(argc == 3 || disabled || fail_import || fail_pool || fail_forward || fail_reverse ||
          retry_fence || isolated);
    if (disabled)
        unsetenv("BLITZ_OBS_QUALIFICATION");
    else
        setenv("BLITZ_OBS_QUALIFICATION", "1", 1);
    CHECK(obs_startup("en-US", nullptr, nullptr));
    obs_video_info v{};
    v.graphics_module = "libobs-opengl";
    v.base_width = v.output_width = W;
    v.base_height = v.output_height = H;
    v.fps_num = 30;
    v.fps_den = 1;
    v.output_format = VIDEO_FORMAT_BGRA;
    v.colorspace = VIDEO_CS_709;
    v.range = VIDEO_RANGE_FULL;
    v.scale_type = OBS_SCALE_BILINEAR;
    CHECK(obs_reset_video(&v) == OBS_VIDEO_SUCCESS);
    obs_audio_info a{};
    a.samples_per_sec = 48000;
    a.speakers = SPEAKERS_STEREO;
    CHECK(obs_reset_audio(&a));
    CHECK(!registered());
    obs_module_t *module = nullptr;
    const auto binary = package + (isolated ? "/bin/64bit/blitz-isolated-qualification.so"
                                            : "/bin/64bit/blitz-native-qualification.so"),
               data = package + "/data";
    CHECK(obs_open_module(&module, binary.c_str(), data.c_str()) == MODULE_SUCCESS && module);
    CHECK(obs_init_module(module) != disabled);
    CHECK(registered() != disabled);
    if (disabled) {
        obs_shutdown();
        std::puts("PASS: module opt-in gate refused registration");
        return 0;
    }
    unsigned live_port = 0;
    if (mode == "--isolated-live") {
        std::string line;
        CHECK(std::getline(std::cin, line));
        live_port = std::stoul(line);
        CHECK(live_port > 0 && live_port <= 65535);
    }
    RelayFrame first;
    if (mode == "--isolated-events")
        first = read_relay_frame();
    auto initial = mode == "--isolated-live"     ? std::string{}
                   : mode == "--isolated-events" ? first.html
                                                 : fixture(dir, 0);
    if (mode == "--isolated-resize" || mode == "--isolated-resize-hang") {
        auto pos = initial.find("width:440px");
        CHECK(pos != std::string::npos);
        initial.replace(pos, 11, "width:calc(100% - 40px)");
    }
    auto *d = settings(initial);
    if (mode == "--isolated-live") {
        obs_data_set_int(d, "relay_port", live_port);
        obs_data_set_string(d, "relay_scopes", "twitch:room, kick:room");
    }
    obs_data_set_bool(d, "test_fail_import", fail_import);
    obs_data_set_bool(d, "test_fail_pool", fail_pool);
    obs_data_set_bool(d, "test_fresh_gpu", mode == "--isolated-benchmark-fresh");
    obs_data_set_string(d, "test_isolated_fault",
                        mode == "--isolated-crash" ? "crash"
                        : (mode == "--isolated-hang" || mode == "--isolated-burst" ||
                           mode == "--isolated-remove" || mode == "--isolated-resize-hang")
                            ? "hang"
                            : "none");
    obs_data_set_int(d, "test_submit_fault",
                     fail_forward   ? 1
                     : fail_reverse ? 2
                     : retry_fence  ? 3
                                    : 0);
    auto *s = obs_source_create(kind, "Packaged Blitz source", d, nullptr);
    obs_data_release(d);
    CHECK(s);
    auto *scene = obs_scene_create("Packaged Blitz scene");
    CHECK(scene);
    auto *ss = obs_scene_get_source(scene);
    auto *item = obs_scene_add(scene, s);
    CHECK(item);
    obs_set_output_source(0, ss);
    if (mode == "--isolated-live") {
        auto *props = obs_source_properties(s);
        CHECK(props);
        CHECK(obs_properties_get(props, "relay_port") &&
              obs_properties_get(props, "relay_scopes") &&
              obs_properties_get(props, "relay_status") &&
              obs_properties_get(props, "refresh_status") &&
              obs_properties_get(props, "relay_artwork") &&
              obs_properties_get(props, "emote_safety") &&
              obs_properties_get(props, "rolling_frames") &&
              obs_properties_get(props, "responsive_width") &&
              obs_properties_get(props, "max_rows") && obs_properties_get(props, "font_size") &&
              obs_properties_get(props, "row_gap") && obs_properties_get(props, "panel_opacity") &&
              obs_properties_get(props, "width") && obs_properties_get(props, "height") &&
              !obs_properties_get(props, "html"));
        obs_properties_destroy(props);
        auto hold = [&](bool enabled) {
            calldata_t data;
            calldata_init(&data);
            calldata_set_bool(&data, "enabled", enabled);
            CHECK(proc_handler_call(obs_source_get_proc_handler(s), "qualification_hold", &data));
            calldata_free(&data);
        };
        auto configure = [&](unsigned port, const char *scopes) {
            auto *d = obs_data_create();
            obs_data_set_int(d, "relay_port", port);
            obs_data_set_string(d, "relay_scopes", scopes);
            obs_data_set_int(d, "width", W);
            obs_data_set_int(d, "height", H);
            obs_source_update(s, d);
            obs_data_release(d);
        };
        auto state = [&]() {
            calldata_t data;
            calldata_init(&data);
            CHECK(proc_handler_call(obs_source_get_proc_handler(s), "qualification_status", &data));
            auto r = uint64_t(calldata_int(&data, "requested")),
                 done = uint64_t(calldata_int(&data, "settled"));
            bool valid = calldata_bool(&data, "valid");
            calldata_free(&data);
            return std::make_tuple(r, done, valid);
        };
        auto check_rows = [&](const std::vector<uint8_t> &pixels, unsigned rows) {
            for (unsigned i = 0; i < 4; ++i)
                if (pixels[(size_t(52 + 72 * i) * W + 445) * 4 + 3] != (i < rows ? 128 : 0))
                    return false;
            return rows ||
                   std::all_of(pixels.begin(), pixels.end(), [](uint8_t x) { return x == 0; });
        };
        auto capture_until = [&](unsigned rows, bool settled, bool pending = false,
                                 unsigned art = 0) {
            const auto end = std::chrono::steady_clock::now() + std::chrono::seconds(12);
            for (;;) {
                CHECK(std::chrono::steady_clock::now() < end);
                auto [req, done, valid] = state();
                if ((!settled || (req == done && valid)) && (!pending || req > done)) {
                    auto pixels = capture(ss);
                    bool art_ok = true;
                    if (art >= 10) {
                        unsigned mask = 0;
                        for (unsigned i = 0; i < rows; ++i) {
                            unsigned colored = 0;
                            for (unsigned y = 20 + 72 * i; y < 84 + 72 * i; ++y)
                                for (unsigned x = 65; x < 440; ++x) {
                                    auto k = (size_t(y) * W + x) * 4;
                                    colored += pixels[k] == 240 && pixels[k + 1] == 40 &&
                                               pixels[k + 2] == 180 && pixels[k + 3] == 255;
                                }
                            if (colored > 100)
                                mask |= 1u << i;
                            auto k = (size_t(52 + 72 * i) * W + 40) * 4;
                            art_ok = art_ok && pixels[k] == 25 && pixels[k + 1] == 205 &&
                                     pixels[k + 2] == 185 && pixels[k + 3] == 255;
                        }
                        art_ok = art_ok && mask == art - 10;
                    } else if (art == 3) {
                        bool ok = true;
                        for (unsigned i = 0; i < 4; ++i) {
                            auto k = (size_t(52 + 68 * i) * W + 600) * 4;
                            ok = ok && pixels[k + 3] == (i < rows ? 64 : 0);
                        }
                        if (ok)
                            return pixels;
                    } else if (art) {
                        for (unsigned i = 0; i < rows; ++i) {
                            auto k = (size_t(52 + 72 * i) * W + 40) * 4;
                            bool present = pixels[k] == 25 && pixels[k + 1] == 205 &&
                                           pixels[k + 2] == 185 && pixels[k + 3] == 255;
                            art_ok = art_ok && (present == (art == 1));
                        }
                    }
                    if (art != 3 && art_ok && check_rows(pixels, rows))
                        return pixels;
                }
                std::this_thread::sleep_for(std::chrono::milliseconds(20));
            }
        };
        auto save = [&](unsigned index, unsigned rows, bool settled, bool pending = false,
                        unsigned art = 0) {
            auto pixels = capture_until(rows, settled, pending, art);
            std::ofstream out(dir + "/live-" + std::to_string(index) + ".rgba", std::ios::binary);
            out.write(reinterpret_cast<const char *>(pixels.data()), pixels.size());
            CHECK(out.good());
        };
        // Commands are synchronization only: no HTML or chat data crosses stdin.
        std::string command;
        unsigned index = 0;
        std::cout << "LIVE_READY" << std::endl;
        while (std::getline(std::cin, command)) {
            if (command == "hold")
                hold(true);
            else if (command == "release")
                hold(false);
            else if (command == "disable")
                configure(0, "");
            else if (command == "enable")
                configure(live_port, "twitch:room, kick:room");
            else if (command == "kick")
                configure(live_port, "kick:room");
            else if (command == "status-connected" || command == "status-reconnecting" ||
                     command == "status-disabled") {
                auto *props = obs_source_properties(s);
                CHECK(props);
                auto *refresh = obs_properties_get(props, "refresh_status");
                auto *status = obs_properties_get(props, "relay_status");
                const char *expected = command == "status-connected" ? "heartbeat received"
                                       : command == "status-reconnecting"
                                           ? "Connecting / reconnecting"
                                           : "Disabled";
                auto end = std::chrono::steady_clock::now() + std::chrono::seconds(5);
                for (;;) {
                    CHECK(obs_property_button_clicked(refresh, s));
                    std::string desc = obs_property_description(status);
                    if (desc.find(expected) != std::string::npos) {
                        std::printf("STATUS %s\n", desc.c_str());
                        break;
                    }
                    CHECK(std::chrono::steady_clock::now() < end);
                    std::this_thread::sleep_for(std::chrono::milliseconds(30));
                }
                obs_properties_destroy(props);
            } else if (command == "expect-invalid-pending") {
                auto end = std::chrono::steady_clock::now() + std::chrono::seconds(5);
                for (;;) {
                    auto [req, done, valid] = state();
                    if (req > done && !valid)
                        break;
                    CHECK(std::chrono::steady_clock::now() < end);
                    std::this_thread::sleep_for(std::chrono::milliseconds(5));
                }
                CHECK(check_rows(capture(ss), 0));
            } else if (command == "rolling-on") {
                auto *d = obs_data_create();
                obs_data_set_bool(d, "rolling_frames", true);
                obs_source_update(s, d);
                obs_data_release(d);
            } else if (command == "sample-rolling") {
                auto end = std::chrono::steady_clock::now() + std::chrono::seconds(15);
                unsigned samples = 0, visible = 0;
                while (std::chrono::steady_clock::now() < end) {
                    auto px = capture(ss);
                    ++samples;
                    if (px[(size_t(52) * W + 445) * 4 + 3] == 128)
                        ++visible;
                    std::this_thread::sleep_for(std::chrono::milliseconds(90));
                }
                std::printf("ROLLING visible=%u samples=%u\n", visible, samples);
            } else if (command == "policy-off" || command == "policy-flagged" ||
                       command == "policy-static") {
                auto *d = obs_data_create();
                obs_data_set_string(d, "emote_safety",
                                    command == "policy-off"       ? "off"
                                    : command == "policy-flagged" ? "flagged"
                                                                  : "static-only");
                obs_source_update(s, d);
                obs_data_release(d);
            } else if (command == "style" || command == "classic") {
                bool style = command == "style";
                auto *d = obs_data_create();
                obs_data_set_bool(d, "responsive_width", style);
                obs_data_set_int(d, "max_rows", style ? 2 : 4);
                obs_data_set_int(d, "font_size", style ? 20 : 18);
                obs_data_set_int(d, "row_gap", style ? 4 : 8);
                obs_data_set_int(d, "panel_opacity", style ? 25 : 50);
                obs_source_update(s, d);
                obs_data_release(d);
            } else if (command == "art-on" || command == "art-off") {
                auto *d = obs_data_create();
                obs_data_set_bool(d, "relay_artwork", command == "art-on");
                obs_source_update(s, d);
                obs_data_release(d);
            } else if (command == "reset") {
                obs_video_info changed = v;
                changed.output_width = 800;
                changed.output_height = 480;
                CHECK(obs_reset_video(&changed) == OBS_VIDEO_SUCCESS);
                obs_video_info verified{};
                CHECK(obs_get_video_info(&verified));
                CHECK(verified.output_width == 800 && verified.output_height == 480);
                std::puts("PASS: controlled OBS video output reset with live source retained");
            } else {
                std::istringstream in(command);
                unsigned rows = 0, settled = 0, pending = 0, art = 0;
                CHECK(in >> rows >> settled >> pending);
                in >> art;
                save(index++, rows, settled, pending, art);
            }
            std::cout << "LIVE_ACK " << command << std::endl;
        }
        obs_sceneitem_remove(item);
        obs_source_release(s);
        obs_wait_for_destroy_queue();
        obs_set_output_source(0, nullptr);
        obs_scene_release(scene);
        obs_wait_for_destroy_queue();
        obs_shutdown();
        std::puts("PASS: configurable live source properties, captures and teardown");
        return 0;
    }
    if (mode == "--isolated-events") {
        uint64_t wire = first.revision, revision = 1;
        unsigned rejected = 0;
        constexpr std::array<unsigned, 10> rows{3, 4, 3, 0, 0, 0, 3, 2, 1, 0};
        for (unsigned i = 0; i < rows.size(); ++i) {
            if (i) {
                auto frame = read_relay_frame();
                const bool stale = frame.revision <= wire;
                CHECK(stale == (i == 4 || i == 5));
                if (stale)
                    ++rejected;
                else {
                    wire = frame.revision;
                    ++revision;
                    d = settings(frame.html);
                    obs_source_update(s, d);
                    obs_data_release(d);
                }
            }
            auto end = std::chrono::steady_clock::now() + std::chrono::seconds(12);
            std::vector<uint8_t> pixels;
            for (;;) {
                CHECK(std::chrono::steady_clock::now() < end);
                if (acknowledged(s, revision)) {
                    pixels = capture(ss);
                    bool ok = true;
                    for (unsigned row = 0; row < 4; ++row)
                        ok = ok && pixels[(size_t(52 + 72 * row) * W + 445) * 4 + 3] ==
                                       (row < rows[i] ? 128 : 0);
                    if (ok)
                        break;
                }
                std::this_thread::sleep_for(std::chrono::milliseconds(20));
            }
            std::ofstream out(dir + "/events-" + std::to_string(i) + ".rgba", std::ios::binary);
            out.write(reinterpret_cast<const char *>(pixels.data()), pixels.size());
            CHECK(out.good());
            out.close();
            std::cout << "EVENT_ACK " << i << " " << wire << " " << revision << std::endl;
        }
        CHECK(std::cin.peek() == std::char_traits<char>::eof() && revision == 8 && rejected == 2);
        obs_sceneitem_remove(item);
        obs_source_release(s);
        obs_wait_for_destroy_queue();
        obs_set_output_source(0, nullptr);
        obs_scene_release(scene);
        obs_wait_for_destroy_queue();
        obs_shutdown();
        std::puts(
            "PASS: isolated module accepted eight relay snapshots, rejected two stale revisions");
        return 0;
    }
    if (mode == "--isolated-resize" || mode == "--isolated-resize-hang") {
        auto responsive = [&](unsigned stage) {
            auto html = fixture(dir, stage);
            auto pos = html.find("width:440px");
            CHECK(pos != std::string::npos);
            html.replace(pos, 11, "width:calc(100% - 40px)");
            return html;
        };
        auto apply = [&](unsigned stage, unsigned w, unsigned h) {
            auto *data = settings(responsive(stage), w, h);
            obs_source_update(s, data);
            obs_data_release(data);
        };
        auto save = [&](unsigned index, unsigned w, unsigned h, unsigned stage) {
            auto end = std::chrono::steady_clock::now() + std::chrono::seconds(12);
            std::vector<uint8_t> pixels;
            for (;;) {
                CHECK(std::chrono::steady_clock::now() < end);
                const std::array<uint64_t, 7> revisions{1, 2, 3, 3, 4, 5, 6};
                const auto expected =
                    revisions[index] + (mode == "--isolated-resize-hang" && index > 0 ? 1 : 0);
                if (obs_source_get_width(s) == w && obs_source_get_height(s) == h &&
                    acknowledged(s, expected)) {
                    pixels = capture(ss, w, h);
                    if (stage == 3 ? std::all_of(pixels.begin(), pixels.end(),
                                                 [](uint8_t x) { return x == 0; })
                                   : pixels[(52 * w + w - 35) * 4 + 3] == 128 &&
                                         pixels[(52 * w + w - 5) * 4 + 3] == 0)
                        break;
                }
                std::this_thread::sleep_for(std::chrono::milliseconds(20));
            }
            std::ofstream out(dir + "/resize-" + std::to_string(index) + ".rgba", std::ios::binary);
            out.write(reinterpret_cast<const char *>(pixels.data()), pixels.size());
            CHECK(out.good());
        };
        apply(0, W, H);
        save(0, W, H, 0);
        if (mode == "--isolated-resize-hang") {
            apply(1, W, H);
            auto end = std::chrono::steady_clock::now() + std::chrono::seconds(2);
            while (!matches(capture(ss), 3)) {
                CHECK(std::chrono::steady_clock::now() < end);
                std::this_thread::sleep_for(std::chrono::milliseconds(20));
            }
            std::this_thread::sleep_for(std::chrono::milliseconds(250));
        }
        auto start = std::chrono::steady_clock::now();
        apply(0, 513, 320);
        save(1, 513, 320, 0);
        auto resize_ms = std::chrono::duration_cast<std::chrono::milliseconds>(
                             std::chrono::steady_clock::now() - start)
                             .count();
        if (mode == "--isolated-resize-hang")
            CHECK(resize_ms < 3500);
        std::printf("RESIZE_LATENCY_MS %lld\n", (long long)resize_ms);
        apply(1, 801, 420);
        save(2, 801, 420, 1);
        apply(1, 0, 420);
        save(3, 801, 420, 1);
        apply(3, 0, 420);
        save(4, 801, 420, 3);
        apply(3, 704, 400);
        save(5, 704, 400, 3);
        apply(0, 640, 360);
        save(6, 640, 360, 0);
        obs_sceneitem_remove(item);
        obs_source_release(s);
        obs_wait_for_destroy_queue();
        obs_set_output_source(0, nullptr);
        obs_scene_release(scene);
        obs_wait_for_destroy_queue();
        obs_shutdown();
        std::puts("PASS: isolated resize scene and teardown");
        return 0;
    }
    unsigned index = 0;
    std::vector<unsigned> schedule = mode == "--isolated-burst"
                                         ? std::vector<unsigned>{0, 3, 2, 3, 0}
                                         : std::vector<unsigned>{0, 1, 2, 3, 0};
    if (mode == "--isolated-benchmark" || mode == "--isolated-benchmark-fresh") {
        schedule.clear();
        for (unsigned i = 0; i < 13; ++i)
            schedule.push_back(i % 4);
    }
    for (unsigned n : schedule) {
        if (mode == "--isolated-burst" && index == 1) {
            d = settings(fixture(dir, 1));
            obs_source_update(s, d);
            obs_data_release(d);
            auto until = std::chrono::steady_clock::now() + std::chrono::seconds(2);
            while (!matches(capture(ss), 3)) {
                CHECK(std::chrono::steady_clock::now() < until);
                std::this_thread::sleep_for(std::chrono::milliseconds(20));
            }
            // The hung request has been admitted; supersede it with clear.
            std::this_thread::sleep_for(std::chrono::milliseconds(200));
            d = settings(fixture(dir, 3));
            obs_source_update(s, d);
            obs_data_release(d);
            auto end = std::chrono::steady_clock::now() + std::chrono::milliseconds(4700);
            while (std::chrono::steady_clock::now() < end) {
                CHECK(matches(capture(ss), 3));
                std::this_thread::sleep_for(std::chrono::milliseconds(100));
            }
            std::puts("PASS: no stale pixels during hung render and superseding clear");
        }
        if (mode == "--isolated-remove" && index == 1) {
            d = settings(fixture(dir, 1));
            obs_source_update(s, d);
            obs_data_release(d);
            auto end = std::chrono::steady_clock::now() + std::chrono::seconds(2);
            while (!matches(capture(ss), 3)) {
                CHECK(std::chrono::steady_clock::now() < end);
                std::this_thread::sleep_for(std::chrono::milliseconds(20));
            }
            std::this_thread::sleep_for(std::chrono::milliseconds(250));
            auto start = std::chrono::steady_clock::now();
            obs_sceneitem_remove(item);
            obs_source_release(s);
            obs_wait_for_destroy_queue();
            auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(
                          std::chrono::steady_clock::now() - start)
                          .count();
            CHECK(ms < 2000);
            CHECK(matches(capture(ss), 3));
            obs_set_output_source(0, nullptr);
            obs_scene_release(scene);
            obs_wait_for_destroy_queue();
            obs_shutdown();
            std::printf("PASS: removed pending hung source in %lld ms\n", (long long)ms);
            return 0;
        }
        if (index) {
            d = settings(fixture(dir, n));
            obs_source_update(s, d);
            obs_data_release(d);
        }
        const auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(12);
        std::vector<uint8_t> p;
        do {
            CHECK(std::chrono::steady_clock::now() < deadline);
            p = capture(ss);
            const bool ready =
                !isolated || mode == "--isolated-burst" || acknowledged(s, index + 1);
            if (ready && matches(p, n))
                break;
            std::this_thread::sleep_for(std::chrono::milliseconds(20));
        } while (true);
        std::ofstream out(dir + "/module-" + std::to_string(index++) + ".rgba", std::ios::binary);
        out.write(reinterpret_cast<const char *>(p.data()), p.size());
        CHECK(out.good());
    }
    if (isolated) {
        // Host must not retain the prior scene after rejecting malformed HTML.
        d = settings("invalid");
        obs_source_update(s, d);
        obs_data_release(d);
        auto end = std::chrono::steady_clock::now() + std::chrono::seconds(3);
        while (!matches(capture(ss), 3)) {
            CHECK(std::chrono::steady_clock::now() < end);
            std::this_thread::sleep_for(std::chrono::milliseconds(20));
        }
        for (unsigned i = 0; i < 5; ++i) {
            std::this_thread::sleep_for(std::chrono::milliseconds(100));
            CHECK(matches(capture(ss), 3));
        }
        std::puts("PASS: malformed snapshot blanked, no stale pixels");
    }
    obs_sceneitem_remove(item);
    obs_source_release(s);
    obs_wait_for_destroy_queue();
    obs_set_output_source(0, nullptr);
    obs_scene_release(scene);
    obs_wait_for_destroy_queue();
    obs_shutdown();
    std::puts("PASS: independently loaded staged module, rendered scene and shut down");
    return 0;
}
