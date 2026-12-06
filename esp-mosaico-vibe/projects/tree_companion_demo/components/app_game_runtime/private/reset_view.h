#pragma once

static bool reset_button_down(const app_game_snapshot_t *state, int x, int y, int width, int height)
{
    return state->pointer_down && state->pointer_x >= x && state->pointer_x < x + width &&
           state->pointer_y >= y && state->pointer_y < y + height;
}

static void render_reset(const app_game_snapshot_t *state)
{
    if (!app_game_can_reset(state)) return;
    const bool pressed = reset_button_down(state, APP_GAME_RESET_X, APP_GAME_RESET_Y,
                                          APP_GAME_RESET_W, APP_GAME_RESET_H);
    /* A small unboxed circular arrow; the invisible touch target stays generous. */
    const float cx = APP_GAME_RESET_X + APP_GAME_RESET_W / 2;
    const float cy = APP_GAME_RESET_Y + APP_GAME_RESET_H / 2;
    const Color ink = pressed ? (Color){72, 90, 55, 255} : (Color){125, 137, 111, 255};
    Vector2 previous = {cx + cosf(-2.36f) * 8, cy + sinf(-2.36f) * 8};
    const Vector2 tip = previous;
    for (int i = 1; i <= 16; ++i) {
        const float angle = -2.36f + i * 5.1f / 16;
        const Vector2 next = {cx + cosf(angle) * 8, cy + sinf(angle) * 8};
        DrawLineEx(previous, next, 1.6f, ink);
        previous = next;
    }
    DrawLineEx(tip, (Vector2){tip.x + 5, tip.y - 1}, 1.6f, ink);
    DrawLineEx(tip, (Vector2){tip.x + 1, tip.y - 5}, 1.6f, ink);
    if (!state->reset_confirm) return;
    DrawRectangle(0, 0, 480, 480, (Color){48, 57, 40, 155});
    DrawRectangle(48, 144, 384, 190, tree_button_border);
    DrawRectangle(50, 146, 380, 186, (Color){250, 249, 242, 255});
    intro_label(&label_reset_title, 166, 2);
    intro_label(&label_reset_copy, 209, 1);
    intro_label(&label_reset_note, 233, 1);
    const bool cancel = reset_button_down(state, APP_GAME_RESET_CANCEL_X, APP_GAME_RESET_DIALOG_Y,
                                         APP_GAME_RESET_DIALOG_W, APP_GAME_RESET_DIALOG_H);
    const bool accept = reset_button_down(state, APP_GAME_RESET_ACCEPT_X, APP_GAME_RESET_DIALOG_Y,
                                         APP_GAME_RESET_DIALOG_W, APP_GAME_RESET_DIALOG_H);
    draw_tree_button(APP_GAME_RESET_CANCEL_X, APP_GAME_RESET_DIALOG_Y, APP_GAME_RESET_DIALOG_W, APP_GAME_RESET_DIALOG_H, cancel);
    draw_tree_button(APP_GAME_RESET_ACCEPT_X, APP_GAME_RESET_DIALOG_Y, APP_GAME_RESET_DIALOG_W, APP_GAME_RESET_DIALOG_H, accept);
    intro_sprite(&label_reset_cancel, APP_GAME_RESET_CANCEL_X + (APP_GAME_RESET_DIALOG_W - label_reset_cancel.width * 1.5f) / 2,
                 APP_GAME_RESET_DIALOG_Y + 13 + (cancel ? 2 : 0), 1.5f, 1);
    intro_sprite(&label_reset_accept, APP_GAME_RESET_ACCEPT_X + (APP_GAME_RESET_DIALOG_W - label_reset_accept.width * 1.5f) / 2,
                 APP_GAME_RESET_DIALOG_Y + 13 + (accept ? 2 : 0), 1.5f, 1);
}
