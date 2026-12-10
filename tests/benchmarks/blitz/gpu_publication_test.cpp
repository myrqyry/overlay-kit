#ifdef NDEBUG
#undef NDEBUG
#endif
#include "gpu_publication.hpp"
#include <cassert>
#include <iostream>
int main() {
    GpuPublication p;
    assert(p.admit("initial") == 1);
    auto a = p.next();
    assert(a && a->revision == 1 && a->slot == 0);
    assert(p.admit("clear") == 2);
    assert(p.complete(*a, 11));
    assert(!p.current(0)); // completed, but stale: must return without drawing
    assert(p.returned(0, 11));
    auto r = p.next_return();
    assert(r && r->generation == 11 && r->slot == 0);
    assert(p.recycle(*r));
    auto b = p.next();
    assert(b && b->revision == 2);
    assert(p.complete(*b, 12));
    assert(p.current(b->slot));
    assert(p.display(b->slot));
    assert(p.current(b->slot));
    assert(p.admit("new") == 3);
    assert(!p.current(b->slot));
    auto c = p.next();
    assert(c && c->slot != b->slot);
    assert(p.complete(*c, 13));
    assert(p.current(c->slot));
    assert(!p.returned(b->slot, 13));
    assert(p.returned(b->slot, 12));
    assert(p.display(c->slot));
    p.close();
    assert(!p.admit("late"));
    assert(!p.current(c->slot));
    assert(!p.next());
    assert(p.returned(c->slot, 13));
    assert(!p.drained());
    while (auto t = p.next_return())
        assert(p.recycle(*t));
    assert(p.drained());
    std::cout << "PASS: stale completion, held slot, revision fence, ordered close\n";
}
