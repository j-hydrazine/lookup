#pragma once
/* Match the browser's continuous 637 px rise over the full seven seconds. */
static inline float canopy_extension(int32_t elapsed_ms)
{
    if (elapsed_ms <= 0) return 0;
    if (elapsed_ms >= 7000) return 637;
    return 637.0f * elapsed_ms / 7000.0f;
}
static inline float bird_controls_opacity(int32_t elapsed_ms)
{
    float t = (elapsed_ms - 3400) / 1400.0f;
    if (t <= 0) return 1;
    if (t >= 1) return 0;
    return 1 - t*t*(3-2*t);
}
