#pragma once
#include <stdint.h>

// Out-of-place quarter-turns counter-clockwise, preserving all three channels.
static inline void presence_rotate_bgr(const uint8_t *src, uint8_t *dst,
                                      unsigned width, unsigned height, unsigned turns)
{
    turns %= 4;
    const unsigned out_width = turns % 2 ? height : width;
    for (unsigned y = 0; y < height; ++y) {
        for (unsigned x = 0; x < width; ++x) {
            const unsigned ox = turns == 1 ? y : turns == 2 ? width - 1 - x :
                                turns == 3 ? height - 1 - y : x;
            const unsigned oy = turns == 1 ? width - 1 - x : turns == 2 ? height - 1 - y :
                                turns == 3 ? x : y;
            for (unsigned c = 0; c < 3; ++c) {
                dst[(oy * out_width + ox) * 3 + c] = src[(y * width + x) * 3 + c];
            }
        }
    }
}
