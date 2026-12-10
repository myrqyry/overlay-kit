#pragma once
// Disposable test: no normal profile, no production source, no pixel upload.
#include <epoxy/gl.h>
#include <obs.h>
#include <graphics/vec4.h>
#include "gpu_interop.hpp"
#include <array>
#include <algorithm>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>
#include <unistd.h>
#define CHECK(x)                                                                                   \
    do {                                                                                           \
        if (!(x)) {                                                                                \
            std::fprintf(stderr, "FAIL %d: %s\n", __LINE__, #x);                                   \
            std::exit(1);                                                                          \
        }                                                                                          \
    } while (0)
constexpr unsigned W = 640, H = 360;
static void glcheck() {
    auto e = glGetError();
    if (e) {
        std::fprintf(stderr, "GL error 0x%x\n", e);
        std::exit(1);
    }
}
struct ImportedSlot {
    GLuint memory = 0, ready = 0, returned = 0, gltex = 0;
    gs_texture_t *texture = nullptr;
    uint64_t generation = 0;
    std::vector<uint8_t> pixels;
    // Only used before the producer may render. Successful imports consume
    // their descriptors. Failed/unused descriptors are still caller-owned.
    // Partial imports can be destroyed here: no external GPU work exists yet.
    bool try_import(BlitzGpuSlot &s, unsigned width, unsigned height,
                    bool inject_after_memory = false) {
        auto ok = [] {
            auto error = glGetError();
            if (error != GL_NO_ERROR)
                blog(LOG_WARNING, "[blitz-native-qualification] import GL error 0x%x", error);
            return error == GL_NO_ERROR;
        };
        if (!ok())
            return false;
        glCreateMemoryObjectsEXT(1, &memory);
        if (!ok() || !memory)
            return false;
        GLint yes = GL_TRUE;
        glMemoryObjectParameterivEXT(memory, GL_DEDICATED_MEMORY_OBJECT_EXT, &yes);
        if (!ok())
            return false;
        glImportMemoryFdEXT(memory, s.allocation_size, GL_HANDLE_TYPE_OPAQUE_FD_EXT, s.memory_fd);
        if (!ok())
            return false;
        s.memory_fd = -1;
        texture = gs_texture_create(width, height, GS_RGBA_UNORM, 1, nullptr, GS_GL_DUMMYTEX);
        if (!texture || !ok())
            return false;
        auto *object = static_cast<GLuint *>(gs_texture_get_obj(texture));
        if (!object || !*object)
            return false;
        gltex = *object;
        GLint previous = 0;
        glGetIntegerv(GL_TEXTURE_BINDING_2D, &previous);
        if (!ok())
            return false;
        glBindTexture(GL_TEXTURE_2D, gltex);
        // An invalid tiling enum deliberately triggers an actual GL error
        // after one complete slot and the second memory object were imported.
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_TILING_EXT,
                        inject_after_memory ? -1 : GL_OPTIMAL_TILING_EXT);
        bool valid = ok() && !inject_after_memory;
        if (valid) {
            glTexStorageMem2DEXT(GL_TEXTURE_2D, 1, GL_RGBA8, width, height, memory, 0);
            valid = ok();
        }
        glBindTexture(GL_TEXTURE_2D, static_cast<GLuint>(previous));
        if (!ok() || !valid)
            return false;
        glGenSemaphoresEXT(1, &ready);
        if (!ok() || !ready)
            return false;
        glImportSemaphoreFdEXT(ready, GL_HANDLE_TYPE_OPAQUE_FD_EXT, s.ready_fd);
        if (!ok())
            return false;
        s.ready_fd = -1;
        glGenSemaphoresEXT(1, &returned);
        if (!ok() || !returned)
            return false;
        glImportSemaphoreFdEXT(returned, GL_HANDLE_TYPE_OPAQUE_FD_EXT, s.returned_fd);
        if (!ok())
            return false;
        s.returned_fd = -1;
        return true;
    }
    void import(const BlitzGpuSlot &s, unsigned width = W, unsigned height = H) {
        auto descriptors = s;
        CHECK(try_import(descriptors, width, height));
    }
    // Never call this for an outstanding generation. Only startup rollback
    // or an already drained pool may delete imported objects.
    bool discard_unpublished() {
        if (texture)
            gs_texture_destroy(texture);
        if (ready)
            glDeleteSemaphoresEXT(1, &ready);
        if (returned)
            glDeleteSemaphoresEXT(1, &returned);
        if (memory)
            glDeleteMemoryObjectsEXT(1, &memory);
        texture = nullptr;
        gltex = memory = ready = returned = 0;
        return glGetError() == GL_NO_ERROR;
    }
    void wait_ready() {
        GLenum layout = GL_LAYOUT_SHADER_READ_ONLY_EXT;
        glWaitSemaphoreEXT(ready, 0, nullptr, 1, &gltex, &layout);
        glcheck();
    }
    void signal_return() {
        GLenum layout = GL_LAYOUT_SHADER_READ_ONLY_EXT;
        glSignalSemaphoreEXT(returned, 0, nullptr, 1, &gltex, &layout);
        glFlush();
        glcheck();
    }
    void destroy() {
        CHECK(!generation);
        gs_texture_destroy(texture);
        glDeleteSemaphoresEXT(1, &ready);
        glDeleteSemaphoresEXT(1, &returned);
        glDeleteMemoryObjectsEXT(1, &memory);
        glcheck();
    }
};
static std::string fixture(const std::string &dir, unsigned stage) {
    std::ifstream input(dir + "/stage-" + std::to_string(stage) + ".html", std::ios::binary);
    std::string html((std::istreambuf_iterator<char>(input)), {});
    CHECK(!html.empty());
    return html;
}
