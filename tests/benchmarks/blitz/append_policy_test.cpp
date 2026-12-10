#include "append_policy.hpp"
#include <cstdlib>
#include <string>
#define CHECK(v)                                                                                   \
    do {                                                                                           \
        if (!(v))                                                                                  \
            std::abort();                                                                          \
    } while (0)
int main() {
    const std::string shell = "<html><div class=\"panel\">", tail = "</div></body></html>";
    const std::string a = "<div class=\"row\" data-id=\"a\">A</div>",
                      b = "<div class=\"row\" data-id=\"b\">B</div>";
    CHECK(pure_append(shell + a + tail, shell + a + b + tail));
    CHECK(!pure_append(shell + a + b + tail, shell + b + tail));
    CHECK(!pure_append(shell + a + tail, shell + b + a + tail));
    CHECK(!pure_append(shell + a + tail, shell + a + tail));
    CHECK(!pure_append(shell + a + tail, shell + a + "<script>" + tail));
    CHECK(!pure_append("invalid", shell + a + tail));
    CHECK(!pure_append(shell + a + tail, "invalid"));
    CHECK(!pure_append(shell + a + tail, shell + a + b));
    CHECK(!pure_append(shell + a + tail, shell + a.substr(0, a.size() - 6) + "X</div>" + b + tail));
    const std::string c = "<div class=\"row\" data-id=\"c\">C</div>";
    CHECK(pure_roll(shell + a + b + tail, shell + b + c + tail));
    CHECK(pure_roll(shell + a + tail, shell + b + tail));
    CHECK(!pure_roll(shell + a + b + tail, shell + c + tail));
    CHECK(!pure_roll(shell + a + b + tail, shell + c + b + tail));
    CHECK(!pure_roll(shell + a + b + tail, shell + b + b + tail));
    CHECK(!pure_roll(shell + a + b + tail, shell + b + c + a + tail));
    CHECK(
        !pure_roll(shell + a + b + tail, shell + b.substr(0, b.size() - 6) + "X</div>" + c + tail));
    CHECK(!pure_roll(shell + a + b + tail, "invalid"));
}
