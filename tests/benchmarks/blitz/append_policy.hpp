#pragma once
#include <string_view>
// Input is canonical escaped snapshot HTML from the bundled serializer only.
// Old visible rows must be byte-for-byte the prefix, including shell/layout.
// This is not an HTML parser or a validation boundary for arbitrary HTML.
inline bool pure_append(std::string_view old, std::string_view next) {
    constexpr std::string_view tail = "</div></body></html>", row = "<div class=\"row\" data-id=\"";
    auto ends = [&](auto s) {
        return s.size() >= tail.size() && s.substr(s.size() - tail.size()) == tail;
    };
    if (!ends(old) || !ends(next) || next.size() <= old.size())
        return false;
    const auto prefix = old.substr(0, old.size() - tail.size());
    return prefix.find("<div class=\"panel\">") != std::string_view::npos &&
           next.substr(0, prefix.size()) == prefix && next.substr(prefix.size(), row.size()) == row;
}

// A trusted, explicitly ordinary single-message admission may evict exactly
// one oldest row. Every remaining row must be unchanged and in order, with
// one new, distinct row appended. Never infer this for moderation packets.
inline bool pure_roll(std::string_view old, std::string_view next) {
    constexpr std::string_view panel = "<div class=\"panel\">",
                               row = "<div class=\"row\" data-id=\"", tail = "</div></body></html>";
    const auto pos = old.find(panel);
    if (pos == std::string_view::npos ||
        next.substr(0, pos + panel.size()) != old.substr(0, pos + panel.size()))
        return false;
    old.remove_prefix(pos + panel.size());
    next.remove_prefix(pos + panel.size());
    auto trim = [&](std::string_view &s) {
        if (s.size() < tail.size() || s.substr(s.size() - tail.size()) != tail)
            return false;
        s.remove_suffix(tail.size());
        return s.substr(0, row.size()) == row;
    };
    if (!trim(old) || !trim(next))
        return false;
    const auto first_end = old.find(row, row.size());
    const auto remaining =
        first_end == std::string_view::npos ? std::string_view{} : old.substr(first_end);
    if (next.substr(0, remaining.size()) != remaining)
        return false;
    const auto added = next.substr(remaining.size());
    if (added.substr(0, row.size()) != row || added.find(row, row.size()) != std::string_view::npos)
        return false;
    const auto end = added.find("\">", row.size());
    if (end == std::string_view::npos || end == row.size())
        return false;
    const auto key = added.substr(0, end + 2);
    // The new identity must not already occur in the prior canonical rows.
    return old.find(key) == std::string_view::npos;
}
