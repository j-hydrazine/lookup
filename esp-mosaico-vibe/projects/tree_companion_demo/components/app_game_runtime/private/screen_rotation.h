#pragma once
#include <stdint.h>
#include <stddef.h>
/* Native framebuffer and touch must use mutually inverse transforms. */
static inline void tree_touch_unrotate(int32_t *x, int32_t *y, int32_t size)
{
    const int32_t physical_x = *x;
    *x = *y;
    *y = size - 1 - physical_x;
}
static inline void tree_rotate_clockwise(uint16_t *pixels, unsigned size, size_t stride)
{
    for (unsigned layer = 0; layer < size / 2; ++layer) {
        const unsigned last = size - 1 - layer;
        for (unsigned i = layer; i < last; ++i) {
            const unsigned offset = i - layer;
            const uint16_t top = pixels[layer * stride + i];
            pixels[layer * stride + i] = pixels[(last - offset) * stride + layer];
            pixels[(last - offset) * stride + layer] = pixels[last * stride + last - offset];
            pixels[last * stride + last - offset] = pixels[i * stride + last];
            pixels[i * stride + last] = top;
        }
    }
}
