#pragma once
#include <cstdint>
constexpr uint32_t isolated_magic = 0x425a4931;
constexpr unsigned isolated_w = 640, isolated_h = 360;
constexpr uint32_t isolated_bytes = isolated_w * isolated_h * 4;
constexpr bool valid_size(uint32_t w, uint32_t h) {
    return w >= 1 && w <= 1280 && h >= 1 && h <= 720;
}
constexpr uint32_t frame_bytes(uint32_t w, uint32_t h) { return w * h * 4; }
struct IsolatedHeader {
    uint64_t revision;
    uint32_t magic, size, status;
    uint32_t reserved = 0;
};
static_assert(sizeof(IsolatedHeader) == 24);
