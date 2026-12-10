#pragma once
#include <cstddef>
#include <cstdint>
// One-shot test ABI. Caller owns returned FDs; successful GL import consumes
// them. Retire only after GL has finished sampling and destroyed its imports.
struct BlitzGpuFrame {
    uint64_t allocation_size;
    int32_t memory_fd, semaphore_fd;
};
extern "C" void *blitz_gpu_open(const uint8_t *uuid);
extern "C" void *blitz_gpu_open_sized(const uint8_t *, uint32_t, uint32_t);
extern "C" int blitz_gpu_render(void *, const uint8_t *, size_t, BlitzGpuFrame *);
extern "C" int blitz_gpu_retire(void *);
extern "C" void blitz_gpu_close(void *);

extern "C" int blitz_gpu_reference_rgba(void *, const uint8_t *, size_t, uint8_t *, size_t);
extern "C" int blitz_gpu_retained_rgba(void *, const uint8_t *, size_t, uint8_t *, size_t);

// Two persistent image imports; each has a forward and reverse binary semaphore.
// All API calls are owner-thread only. A returned notification requires a queued
// GL reverse signal and flush, not merely a decision to stop drawing.
struct BlitzGpuSlot {
    uint64_t allocation_size;
    int32_t memory_fd, ready_fd, returned_fd;
    uint32_t reserved;
};
extern "C" int blitz_gpu_slots_init(void *, BlitzGpuSlot *, size_t);
extern "C" int blitz_gpu_slots_init_checked(void *, BlitzGpuSlot *, size_t, bool);
extern "C" int blitz_gpu_slot_render(void *, size_t, const uint8_t *, size_t, uint64_t *);
extern "C" int blitz_gpu_slot_returned(void *, size_t, uint64_t);
extern "C" int blitz_gpu_slots_drain(void *);
// After drain, destroy all GL imports, then release Vulkan allocations.
extern "C" int blitz_gpu_slots_destroy(void *);
// Select producer document policy before initializing the slot pool.
extern "C" int blitz_gpu_set_retained(void *, bool);

extern "C" int blitz_gpu_set_submit_fault(void *, uint32_t);
