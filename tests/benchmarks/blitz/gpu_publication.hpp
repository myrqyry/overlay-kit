#pragma once
#include <array>
#include <cstdint>
#include <optional>
#include <string>
#include <utility>

// Test-only protocol; caller serializes state with a short mutex. Never wait
// on the producer while owning OBS graphics. GPU ownership is separate from
// snapshot revision: even a stale Ready slot must consume its forward signal
// and queue a reverse signal before it can be recycled.
class GpuPublication {
  public:
    enum class Phase { Free, Rendering, Ready, Displayed, Returned, Retiring };
    struct Slot {
        Phase phase = Phase::Free;
        uint64_t revision = 0, generation = 0;
    };
    struct Work {
        size_t slot;
        uint64_t revision;
        std::string html;
    };
    struct Return {
        size_t slot;
        uint64_t generation;
    };
    std::array<Slot, 2> slots{};
    uint64_t latest() const { return revision_; }
    bool closed() const { return closed_; }
    uint64_t admit(std::string html) {
        if (closed_ || html.empty() || html.size() > 65536 || html_ == html)
            return 0;
        html_ = std::move(html);
        return ++revision_;
    }
    bool has_work() const {
        if (closed_ || attempted_ == revision_)
            return false;
        for (const auto &s : slots)
            if (s.phase == Phase::Free)
                return true;
        return false;
    }
    std::optional<Work> next() {
        if (!has_work())
            return {};
        for (size_t i = 0; i < slots.size(); ++i)
            if (slots[i].phase == Phase::Free) {
                auto work = Work{i, revision_, html_};
                attempted_ = revision_;
                slots[i] = {Phase::Rendering, revision_, 0};
                return work;
            }
        return {};
    }
    bool complete(const Work &w, uint64_t generation) {
        if (w.slot >= slots.size())
            return false;
        auto &s = slots[w.slot];
        if (s.phase != Phase::Rendering || s.revision != w.revision)
            return false;
        // A failed (non-fatal validation) render has no exported generation.
        if (!generation) {
            s = {};
            return true;
        }
        s.phase = Phase::Ready;
        s.generation = generation;
        return true;
    }
    bool current(size_t i) const {
        if (i >= slots.size() || closed_)
            return false;
        const auto &s = slots[i];
        return (s.phase == Phase::Ready || s.phase == Phase::Displayed) && s.revision == revision_;
    }
    bool display(size_t i) {
        if (!current(i) || slots[i].phase != Phase::Ready)
            return false;
        for (const auto &s : slots)
            if (s.phase == Phase::Displayed)
                return false;
        slots[i].phase = Phase::Displayed;
        return true;
    }
    bool returned(size_t i, uint64_t g) {
        if (i >= slots.size() || !g)
            return false;
        auto &s = slots[i];
        if ((s.phase != Phase::Ready && s.phase != Phase::Displayed) || s.generation != g)
            return false;
        s.phase = Phase::Returned;
        return true;
    }
    bool has_return() const {
        for (const auto &s : slots)
            if (s.phase == Phase::Returned)
                return true;
        return false;
    }
    std::optional<Return> next_return() {
        for (size_t i = 0; i < slots.size(); ++i)
            if (slots[i].phase == Phase::Returned) {
                slots[i].phase = Phase::Retiring;
                return Return{i, slots[i].generation};
            }
        return {};
    }
    bool recycle(Return r) {
        if (r.slot >= slots.size())
            return false;
        auto &s = slots[r.slot];
        if (s.phase != Phase::Retiring || s.generation != r.generation)
            return false;
        s = {};
        return true;
    }
    bool drained() const {
        if (!closed_)
            return false;
        for (const auto &s : slots)
            if (s.phase != Phase::Free)
                return false;
        return true;
    }
    void close() { closed_ = true; }

  private:
    std::string html_;
    uint64_t revision_ = 0, attempted_ = 0;
    bool closed_ = false;
};
