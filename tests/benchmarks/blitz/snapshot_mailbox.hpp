#pragma once
#include <condition_variable>
#include <cstdint>
#include <mutex>
#include <string>
#include <utility>

// Test-only latest-work mailbox. Admission and publication linearize under
// the same short lock. Rendering stays outside the lock; the bounded work copy and admission
// use the lock. The publisher must be bounded, non-reentrant, and must not wait for graphics.
class SnapshotMailbox {
public:
    struct Work { std::uint64_t revision=0; std::string html; };
    bool admit(std::string html) {
        if(html.empty()||html.size()>65536)return false;
        {std::lock_guard<std::mutex> lock(mutex_);
         if(closed_||html_==html)return false;
         html_=std::move(html);++revision_;}
        ready_.notify_one();return true;
    }
    bool wait(Work &work) {
        std::unique_lock<std::mutex> lock(mutex_);
        ready_.wait(lock,[&]{return closed_||revision_!=settled_;});
        if(closed_)return false;
        work={revision_,html_};return true;
    }
    template<class Publish> bool publish(std::uint64_t revision,Publish &&submit) {
        std::lock_guard<std::mutex> lock(mutex_);
        if(closed_||revision!=revision_||revision==settled_)return false;
        std::forward<Publish>(submit)();settled_=revision;return true;
    }
    void close(){
        {std::lock_guard<std::mutex> lock(mutex_);closed_=true;}
        ready_.notify_all();
    }
private:
    std::mutex mutex_;std::condition_variable ready_;std::string html_;
    std::uint64_t revision_=0,settled_=0;bool closed_=false;
};
