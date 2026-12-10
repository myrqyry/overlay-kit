// Disposable integration gate: a bounded stdin stream of already normalized
// adapter snapshots. Not an installable transport or untrusted-wire parser.
#include <iostream>
#include <sstream>
namespace source_gate {
struct StreamFrame {
    uint64_t revision = 0;
    std::string html;
};
static StreamFrame read_frame() {
    std::string line;
    CHECK(std::getline(std::cin, line) && line.size() <= 64);
    std::istringstream header(line);
    StreamFrame frame;
    size_t size = 0;
    std::string trailing;
    CHECK((header >> frame.revision >> size) && !(header >> trailing));
    CHECK(frame.revision > 0 && size > 0 && size <= 65536);
    frame.html.resize(size);
    CHECK(std::cin.read(frame.html.data(), size));
    CHECK(std::cin.get() == '\n');
    return frame;
}
static int run_events(const std::array<uint8_t, 16> &id, const std::string &dir, bool capable) {
    uuid = id;
    gpu_capable = capable;
    register_type();
    auto *scene = obs_scene_create("Blitz normalized event scene");
    CHECK(scene);
    auto *ss = obs_scene_get_source(scene);
    obs_set_output_source(0, ss);
    auto first = read_frame();
    auto *s = make("Blitz normalized event source", first.html);
    auto observation = observe(s);
    auto *item = obs_scene_add(scene, s);
    CHECK(item);
    uint64_t transport_revision = first.revision, source_revision = 1;
    auto capture_stage = [&](unsigned i, unsigned rows) {
        save(ss, rows, dir + "/events-" + std::to_string(i) + ".rgba", source_revision,
             observation);
        CHECK(observation->revision == source_revision);
        std::cout << "EVENT_ACK " << i << " " << transport_revision << " " << source_revision
                  << std::endl;
    };
    capture_stage(0, 3);
    // Independent expected sequence. Stale and duplicate snapshots injected
    // after a moderation clear must not cross the source admission boundary.
    constexpr std::array<unsigned, 9> rows{4, 3, 0, 0, 0, 3, 2, 1, 0};
    unsigned rejected = 0;
    for (unsigned i = 0; i < rows.size(); ++i) {
        auto frame = read_frame();
        bool stale = frame.revision <= transport_revision;
        CHECK(stale == (i == 3 || i == 4));
        if (stale)
            ++rejected;
        else {
            transport_revision = frame.revision;
            ++source_revision;
            change(s, frame.html);
        }
        capture_stage(i + 1, rows[i]);
    }
    CHECK(std::cin.peek() == std::char_traits<char>::eof());
    CHECK(rejected == 2 && source_revision == 8 && observation->cpu == !capable);
    CHECK(observation->uploads == (!capable ? 8u : 0u));
    obs_sceneitem_remove(item);
    obs_source_release(s);
    obs_wait_for_destroy_queue();
    CHECK(observation->destroyed && observation->epochs == observation->retired);
    obs_set_output_source(0, nullptr);
    obs_scene_release(scene);
    obs_wait_for_destroy_queue();
    std::printf("PASS: streamed normalized adapter snapshots backend=%s accepted=%llu rejected=%u "
                "uploads=%u\n",
                capable ? "gpu" : "cpu", (unsigned long long)source_revision, rejected,
                observation->uploads.load());
    return 0;
}
} // namespace source_gate
