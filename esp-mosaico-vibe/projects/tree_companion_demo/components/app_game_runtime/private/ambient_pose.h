/* Native ambient poses share the desktop's ordering and durations. */
#pragma once

typedef struct {
    float scale_x, scale_y, shear, angle, shift, lift, leaf, time, envelope;
    unsigned kind;
} ambient_pose_t;

static ambient_pose_t ambient_pose(const app_game_snapshot_t *state)
{
    ambient_pose_t p = {.scale_x = 1, .scale_y = 1, .kind = state->ambient_kind};
    static const float durations[] = {1, 5600, 4800, 4200, 7200, 11000, 6000};
    const float age = state->ambient_ms, duration = durations[p.kind];
    if (!p.kind || age >= duration) return p;
    p.time = age / 1000;
    p.envelope = smooth(age / 650) * smooth((duration - age) / 950);
    const float t = p.time, e = p.envelope, progress = age / duration;
    if (p.kind == 1) p.leaf = sinf(t * 25) * e * (1 - smooth((t - 2) / 2));
    if (p.kind == 2) {
        const float reach = smooth(progress / .4f) * (1 - smooth((progress - .65f) / .35f));
        p.scale_y += .19f * reach; p.scale_x -= .045f * reach;
    }
    if (p.kind == 3) p.shear = -.22f * sinf(progress * 6.283185f) * e;
    if (p.kind == 4) {
        p.lift = 34 * fmaxf(0, sinf(t * 4.65f)) * e;
        p.shift = 24 * sinf(t * 2.327f) * e;
        p.angle = .065f * sinf(t * 4.65f) * e;
    }
    if (p.kind == 5) { p.angle = .023f * sinf(t * 3.6f) * e; p.scale_y += .009f * sinf(t * 7.2f) * e; }
    return p;
}

static Vector2 ambient_point(float x, float y, const ambient_pose_t *p, float scale, float angle)
{
    const float px = (x + y * p->shear) * p->scale_x * scale;
    const float py = y * p->scale_y * scale;
    return (Vector2){240 + p->shift * scale + px * cosf(angle) - py * sinf(angle),
                     365 - p->lift * scale + px * sinf(angle) + py * cosf(angle)};
}

static void ambient_line(float x1, float y1, float x2, float y2, const ambient_pose_t *p,
                         float scale, float angle, float width, Color color)
{
    color.r = (uint8_t)(250 + (color.r - 250) * p->envelope);
    color.g = (uint8_t)(249 + (color.g - 249) * p->envelope);
    color.b = (uint8_t)(242 + (color.b - 242) * p->envelope);
    DrawLineEx(ambient_point(x1, y1, p, scale, angle), ambient_point(x2, y2, p, scale, angle), width * scale, color);
}

static void ambient_accessories(unsigned growth, const ambient_pose_t *p, float angle)
{
    if ((p->kind != 4 && p->kind != 5) || p->envelope <= 0) return;
    const float y = growth >= 9 ? -255 : growth >= 6 ? -250 : growth >= 3 ? -148 : -70;
    const float unit = (growth >= 9 ? 348 : growth >= 6 ? 298 : growth >= 3 ? 134 : 72) / 300.0f;
    const float scale = 330.0f / 480;
    const Color brown = {125, 96, 63, 255}, green = {145, 166, 79, 255};
    if (p->kind == 4) {
        for (int side = -1; side <= 1; side += 2) {
            for (int i = 0; i < 5; ++i) {
                const float x = side * (165 + i * 5 + sinf(p->time * 3.2f - i) * 9) * unit;
                const float nx = side * (170 + i * 5 + sinf(p->time * 3.2f - i - 1) * 9) * unit;
                ambient_line(x, y + i * 8 * unit, nx, y + (i + 1) * 8 * unit, p, scale, angle, 5, green);
            }
        }
        return;
    }
    static const int16_t band[][2] = {{-151,17},{-153,-55},{-116,-113},{-52,-143},{39,-146},{110,-113},{151,-54},{153,17}};
    for (unsigned i = 1; i < sizeof(band) / sizeof(band[0]); ++i)
        ambient_line(band[i-1][0]*unit, y+band[i-1][1]*unit, band[i][0]*unit, y+band[i][1]*unit, p, scale, angle, 6*unit, brown);
    static const int16_t cup[][2] = {{-13,-32},{8,-39},{26,-19},{25,21},{8,37},{-13,28},{-13,-32}};
    for (int side = -1; side <= 1; side += 2)
        for (unsigned i = 1; i < sizeof(cup) / sizeof(cup[0]); ++i)
            ambient_line(side*(148+cup[i-1][0])*unit, y+cup[i-1][1]*unit, side*(148+cup[i][0])*unit, y+cup[i][1]*unit, p, scale, angle, 5*unit, brown);
    for (int i = 0; i < 3; ++i) {
        const float travel = fmodf(p->time * .29f + i / 3.0f, 1);
        const float x = (i % 2 ? -1 : 1) * (175 + travel * 22) * unit;
        const float ny = y - (38 + travel * 106) * unit;
        ambient_line(x, ny+5*unit, x+2*unit, ny-20*unit, p, scale, angle, 4*unit, green);
        ambient_line(x+2*unit, ny-20*unit, x+16*unit, ny-12*unit, p, scale, angle, 4*unit, green);
        ambient_line(x-10*unit, ny+5*unit, x, ny+5*unit, p, scale, angle, 6*unit, green);
    }
}
