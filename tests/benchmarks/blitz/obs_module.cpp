// Temporary test module; never installed in the user's OBS profile.
#include <obs-module.h>
#include <util/platform.h>
#include "snapshot_mailbox.hpp"
#include <algorithm>
#include <string>
#include <thread>
#include <vector>
#include <cstdint>
#include <memory>
extern "C" void *blitz_probe_session_new(uint32_t,uint32_t);
extern "C" int blitz_probe_session_render(void *,const unsigned char *,size_t,unsigned char *,size_t);
extern "C" void blitz_probe_session_free(void *);
OBS_DECLARE_MODULE()
extern "C" int blitz_probe_snapshot_rgba(const unsigned char *, size_t, unsigned char *, size_t, uint32_t, uint32_t);
namespace {
struct Source {
    obs_source_t *source;
    SnapshotMailbox mailbox;
    bool retained=true;
    std::thread worker;
    explicit Source(obs_source_t *s):source(s) {}
    void run() {
        constexpr unsigned W=640,H=360;
        std::unique_ptr<void,decltype(&blitz_probe_session_free)> session(retained?blitz_probe_session_new(W,H):nullptr,blitz_probe_session_free);
        if(retained&&!session){blog(LOG_ERROR,"[blitz-probe] session allocation failed");return;}
        std::vector<unsigned char> pixels(W*H*4);
        SnapshotMailbox::Work work;
        while(mailbox.wait(work)) {
            const auto start=os_gettime_ns();
            const auto *bytes=reinterpret_cast<const unsigned char *>(work.html.data());
            int rc=retained?blitz_probe_session_render(session.get(),bytes,work.html.size(),pixels.data(),pixels.size()):blitz_probe_snapshot_rgba(bytes,work.html.size(),pixels.data(),pixels.size(),W,H);
            // A failed newest render must not leave moderated pixels visible forever.
            if(rc)std::fill(pixels.begin(),pixels.end(),0);
            if(!mailbox.publish(work.revision,[&]{
                obs_source_frame frame{};frame.data[0]=pixels.data();frame.linesize[0]=W*4;frame.width=W;frame.height=H;
                frame.format=VIDEO_FORMAT_RGBA;frame.timestamp=os_gettime_ns();frame.full_range=true;
                // libobs synchronously copies the frame into its async cache.
                obs_source_output_video(source,&frame);
            }))continue;
            if(rc)blog(LOG_ERROR,"[blitz-probe] snapshot rejected %d; published transparent frame",rc);
            blog(LOG_INFO,"[blitz-probe] settled=%llu render_publish_ms=%.3f",(unsigned long long)work.revision,(os_gettime_ns()-start)/1e6);
        }
    }
};
const char *name(void *) {return "Blitz temporary snapshot probe";}
void update(void *data,obs_data_t *settings){auto &s=*static_cast<Source *>(data);
    const char *html=obs_data_get_string(settings,"html");std::string value(html?html:"");
    if(value.empty()||value.size()>65536)return;
    s.mailbox.admit(std::move(value));
}
void *create(obs_data_t *settings,obs_source_t *source){auto *s=new Source(source);s->retained=obs_data_get_bool(settings,"retained");obs_source_set_async_unbuffered(source,true);update(s,settings);s->worker=std::thread([s]{s->run();});return s;}
void destroy(void *data){auto *s=static_cast<Source *>(data);s->mailbox.close();s->worker.join();delete s;}
}
bool obs_module_load(void){obs_source_info i{};i.id="blitz_snapshot_probe";i.type=OBS_SOURCE_TYPE_INPUT;i.output_flags=OBS_SOURCE_ASYNC_VIDEO;i.get_name=name;i.create=create;i.update=update;i.destroy=destroy;obs_register_source(&i);return true;}
