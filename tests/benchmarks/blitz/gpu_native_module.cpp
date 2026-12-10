// Explicitly gated disposable qualification module. Not production-safe:
// the underlying hardware probe still terminates on violated driver invariants.
#include <obs-module.h>
#include "gpu_obs_support.hpp"
#include "gpu_concurrent.hpp"
#include "gpu_native_source.hpp"
OBS_DECLARE_MODULE()
MODULE_EXPORT const char *obs_module_name(void) { return "Blitz native qualification"; }
MODULE_EXPORT const char *obs_module_description(void) {
    return "Isolated retained Blitz renderer qualification (not for production use)";
}
bool obs_module_load(void) {
    const char *enabled = std::getenv("BLITZ_OBS_QUALIFICATION");
    if (!enabled || std::string(enabled) != "1") {
        blog(LOG_WARNING,
             "[blitz-native-qualification] disabled outside explicitly opted-in test process");
        return false;
    }
    obs_video_info video{};
    if (!obs_get_video_info(&video)) {
        blog(LOG_ERROR,
             "[blitz-native-qualification] video must be initialized before module load");
        return false;
    }
    obs_enter_graphics();
    const bool gl = gs_get_device_type() == GS_DEVICE_OPENGL;
    bool capable = gl && epoxy_has_gl_extension("GL_EXT_memory_object_fd") &&
                   epoxy_has_gl_extension("GL_EXT_semaphore_fd");
    if (capable) {
        GLint count = 0;
        glGetIntegerv(GL_NUM_DEVICE_UUIDS_EXT, &count);
        capable = glGetError() == GL_NO_ERROR && count == 1;
        if (capable) {
            glGetUnsignedBytei_vEXT(GL_DEVICE_UUID_EXT, 0, source_gate::uuid.data());
            capable = glGetError() == GL_NO_ERROR;
        }
    }
    obs_leave_graphics();
    if (!gl) {
        blog(LOG_ERROR, "[blitz-native-qualification] OpenGL required");
        return false;
    }
    source_gate::gpu_capable = capable;
    source_gate::register_type();
    blog(LOG_INFO,
         "[blitz-native-qualification] registered isolated source, external FD capability=%d",
         int(capable));
    return true;
}
void obs_module_unload(void) {
    blog(LOG_INFO, "[blitz-native-qualification] unload created=%u destroyed=%u",
         source_gate::created.load(), source_gate::destroyed.load());
}
