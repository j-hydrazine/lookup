#pragma once
#include "generated/intro_art.h"
#include "button_theme.h"
static const intro_sprite_t *const intro_trees[] = {&tree_pink, &tree_green, &tree_gold};
static const intro_sprite_t *const intro_names[] = {&label_pink, &label_green, &label_gold};
static void intro_sprite(const intro_sprite_t *sprite, float x, float y, float scale, float alpha)
{
    for (uint32_t i = 0; i < sprite->count; ++i) {
        const intro_run_t *run = &sprite->runs[i];
        const uint32_t rgb = sprite->palette[run->color];
        const Color color = {(uint8_t)(250 + ((int)(rgb >> 16) - 250) * alpha),
            (uint8_t)(249 + ((int)((rgb >> 8) & 255) - 249) * alpha),
            (uint8_t)(242 + ((int)(rgb & 255) - 242) * alpha), 255};
        const int left = (int)(x + run->x * scale), top = (int)(y + run->y * scale);
        DrawRectangle(left, top, (int)(x + (run->x + run->width) * scale) - left,
                      (int)(y + (run->y + 1) * scale) - top, color);
    }
}
static void intro_label(const intro_sprite_t *sprite, int top, int scale)
{
    intro_sprite(sprite, (480 - sprite->width * scale) / 2, top, scale, 1);
}
static void intro_arrow(int x, int y, int direction, int size, Color color)
{
    for (int i = 0; i < size; ++i) {
        const int dx = i < size / 2 ? i : size - 1 - i;
        DrawRectangle(x + direction * dx * 2, y + i * 2, 2, 2, color);
    }
}
static void render_intro(const app_game_snapshot_t *state, bool save_error)
{
    const Color ink = {52,58,48,255}, neon = tree_button_fill;
    if (state->intro_step < APP_INTRO_CHOOSE) {
        if (state->intro_step == APP_INTRO_SPLASH) intro_label(&label_title, 194, 5);
        else {
            DrawRectangle(85, 212, 310, 8, neon);
            intro_label(&label_hello, 184, 3);
            intro_label(&label_copy, 252, 1);
        }
        DrawRectangle(204, 350, 72, 64, neon);
        DrawRectangle(222, 381, 32, 3, ink);
        intro_arrow(245, 368, 1, 15, ink);
        return;
    }
    intro_arrow(63, 42, -1, 9, ink);
    intro_label(&label_question, 51, 2);
    for (int i = 0; i < 3; ++i) {
        const int distance = i - state->tree_choice;
        if (distance < -1 || distance > 1) continue;
        const float scale = distance ? .66f : 1;
        intro_sprite(intro_trees[i], 240 + distance * 157 - 66 * scale, 299 - 180 * scale, scale, distance ? .4f : 1);
    }
    if (state->tree_choice) intro_arrow(52, 213, -1, 10, ink);
    if (state->tree_choice < 2) intro_arrow(426, 213, 1, 10, ink);
    const intro_sprite_t *name = intro_names[state->tree_choice];
    DrawRectangle(240 - name->width - 5, 332, name->width * 2 + 10, 8, neon);
    intro_label(name, 314, 2);
    draw_tree_button(110, 378, 260, 54, false);
    intro_sprite(&label_plant, 166, 394, 2, 1);
    DrawRectangle(310, 403, 24, 2, ink);intro_arrow(327, 395, 1, 9, ink);
    if (save_error) intro_label(&label_error, 448, 1);
}
