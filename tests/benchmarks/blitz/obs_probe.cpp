// Test-only native libobs source: no plugin installation or browser module.
#include <obs.h>
#include <util/platform.h>
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <thread>
#include <vector>
#define CHECK(x) do { if (!(x)) { std::fprintf(stderr,"FAILED line %d: %s\n",__LINE__,#x); std::exit(1); } } while (0)
extern "C" int blitz_probe_render_rgba(const unsigned char *, size_t, unsigned char *, size_t, int);
constexpr unsigned W=320,H=240;
static const char *name(void *) { return "Blitz native qualification fixture"; }
static void *create(obs_data_t *,obs_source_t *s) { return s; }
static void destroy(void *) {}
struct Observation { std::atomic<unsigned> stage{0}, count{0}; };
static void output(void *data, video_data *f) {
    auto &o=*static_cast<Observation *>(data);
    if(!f->data[0])return;
    auto pixel=[&](unsigned x,unsigned y){return f->data[0]+y*f->linesize[0]+x*4;};
    auto top=pixel(40,52), bottom=pixel(40,196), clear=pixel(0,0), panel=pixel(280,52);
    auto badge=[](const unsigned char *p){return p[2]>210&&p[1]>100&&p[1]<160&&p[0]<65;};
    auto black=[](const unsigned char *p){return p[0]<5&&p[1]<5&&p[2]<5;};
    if(badge(top)&&black(clear)&&panel[0]>panel[2]+15) {
        if(badge(bottom)) o.stage.fetch_or(1);
        if(black(bottom)) o.stage.fetch_or(2);
    }
    ++o.count;
}
int main(int argc,char **argv) {
    CHECK(argc==2);std::ifstream input(argv[1]);CHECK(input.good());
    std::string html((std::istreambuf_iterator<char>(input)),{});CHECK(!html.empty());
    std::vector<unsigned char> invalid(W*H*4, 77);
    const unsigned char bad_utf8[] = {0xff};
    CHECK(blitz_probe_render_rgba(nullptr,1,invalid.data(),invalid.size(),0)==1);
    CHECK(blitz_probe_render_rgba(bad_utf8,1,invalid.data(),invalid.size(),0)==1);
    CHECK(blitz_probe_render_rgba(bad_utf8,1,invalid.data(),invalid.size()-1,0)==1);
    CHECK(invalid.front()==77&&invalid.back()==77);
    CHECK(obs_startup("en-US",nullptr,nullptr));
    obs_video_info v{};v.graphics_module="libobs-opengl";v.fps_num=30;v.fps_den=1;
    v.base_width=v.output_width=W;v.base_height=v.output_height=H;v.output_format=VIDEO_FORMAT_BGRA;
    v.colorspace=VIDEO_CS_709;v.range=VIDEO_RANGE_FULL;v.scale_type=OBS_SCALE_BILINEAR;
    CHECK(obs_reset_video(&v)==OBS_VIDEO_SUCCESS);
    obs_audio_info a{};a.samples_per_sec=48000;a.speakers=SPEAKERS_STEREO;CHECK(obs_reset_audio(&a));
    obs_source_info info{};info.id="blitz_native_probe";info.type=OBS_SOURCE_TYPE_INPUT;
    info.output_flags=OBS_SOURCE_ASYNC_VIDEO;info.get_name=name;info.create=create;info.destroy=destroy;
    obs_register_source(&info);
    auto *source=obs_source_create("blitz_native_probe","Native Blitz fixture",nullptr,nullptr);CHECK(source);
    obs_source_set_async_unbuffered(source,true);obs_set_output_source(0,source);
    Observation o;obs_add_raw_video_callback(nullptr,output,&o);
    std::atomic<bool> stop{false};std::atomic<int> requested{0},error{0};
    std::thread worker([&]{
        std::vector<unsigned char> pixels(W*H*4);int rendered=-1;
        while(!stop.load()) {
            int next=requested.load();
            if(next!=rendered){
                int rc=blitz_probe_render_rgba(reinterpret_cast<const unsigned char *>(html.data()),html.size(),pixels.data(),pixels.size(),next);
                if(rc){error=rc;return;}rendered=next;
            }
            obs_source_frame frame{};frame.data[0]=pixels.data();frame.linesize[0]=W*4;frame.width=W;frame.height=H;
            frame.format=VIDEO_FORMAT_RGBA;frame.timestamp=os_gettime_ns();frame.full_range=true;
            obs_source_output_video(source,&frame);
            std::this_thread::sleep_for(std::chrono::milliseconds(33));
        }
    });
    auto wait=[&](unsigned bit){auto until=std::chrono::steady_clock::now()+std::chrono::seconds(6);
        while(!(o.stage.load()&bit)&&!error.load()&&std::chrono::steady_clock::now()<until)
            std::this_thread::sleep_for(std::chrono::milliseconds(10));
        return bool(o.stage.load()&bit);};
    bool initial=wait(1);requested=1;bool removed=initial&&wait(2);
    stop=true;worker.join();obs_remove_raw_video_callback(output,&o);obs_set_output_source(0,nullptr);
    obs_source_release(source);obs_wait_for_destroy_queue();obs_shutdown();
    std::printf("Native OBS output: initial=%d removal=%d frames=%u error=%d\n",initial,removed,o.count.load(),error.load());
    CHECK(initial&&removed&&!error.load());return 0;
}
