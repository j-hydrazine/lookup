#pragma once

/* One palette for introduction and daily activity controls. */
static const Color tree_button_fill = {198, 255, 53, 255};
static const Color tree_button_pressed = {184, 239, 36, 255};
static const Color tree_button_ink = {48, 57, 40, 255};
static const Color tree_button_border = {56, 66, 44, 255};
static const Color tree_button_shadow = {165, 176, 142, 255};

static void draw_tree_button(int x, int y, int width, int height, bool pressed)
{
    if (!pressed) DrawRectangle(x + 3, y + 3, width, height, tree_button_shadow);
    const int top = y + (pressed ? 2 : 0);
    DrawRectangle(x, top, width, height, tree_button_border);
    DrawRectangle(x + 2, top + 2, width - 4, height - 4,
                  pressed ? tree_button_pressed : tree_button_fill);
}
