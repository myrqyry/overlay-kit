#ifdef NDEBUG
#undef NDEBUG
#endif
#include "snapshot_mailbox.hpp"
#include <cassert>
#include <iostream>
#include <atomic>
#include <future>
#include <thread>
int main(){
    SnapshotMailbox box;SnapshotMailbox::Work first,second;
    assert(!box.admit(""));assert(!box.admit(std::string(65537,'a')));
    assert(box.admit("first"));assert(!box.admit("first"));assert(box.wait(first));
    assert(box.admit("second"));assert(box.admit("clear"));
    int published=0;assert(!box.publish(first.revision,[&]{++published;}));assert(published==0);
    assert(box.wait(second));assert(second.html=="clear"&&second.revision>first.revision);
    assert(box.publish(second.revision,[&]{++published;}));assert(published==1);
    assert(!box.publish(second.revision,[&]{++published;}));
    box.close();assert(!box.admit("after close"));assert(!box.wait(first));assert(!box.publish(second.revision,[&]{++published;}));assert(published==1);
    // Publication and admission are serialized, even if the submit callback
    // is in progress while the next revision arrives.
    SnapshotMailbox concurrent;assert(concurrent.admit("before"));SnapshotMailbox::Work work;assert(concurrent.wait(work));
    std::promise<void> entered,attempted,release;auto release_future=release.get_future();
    std::atomic<int> order{0};int submitted=0,admitted=0;
    std::thread publisher([&]{assert(concurrent.publish(work.revision,[&]{entered.set_value();release_future.wait();submitted=++order;}));});
    entered.get_future().wait();
    std::thread writer([&]{attempted.set_value();assert(concurrent.admit("after"));admitted=++order;});
    attempted.get_future().wait();release.set_value();publisher.join();writer.join();
    assert(submitted==1&&admitted==2);assert(concurrent.wait(work));assert(work.html=="after");
    concurrent.close();assert(!concurrent.publish(work.revision,[]{assert(false);}));
    std::cout<<"PASS: bounded latest mailbox, stale/duplicate publish rejection, close fence\n";
}
