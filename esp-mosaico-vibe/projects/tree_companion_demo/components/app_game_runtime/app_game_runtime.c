// SPDX-License-Identifier: Apache-2.0
#include <stdio.h>
#include <math.h>
#include "include/app_game_runtime.h"
/* Engine Host accepts source lists, not component include paths. Reference only
 * the model's public header so these translation units work on both targets. */
#include "../app_game/include/app_game.h"
#include "private/game_config.h"
#include "private/generated/plant_shapes.h"
#include "private/generated/seated_companion.h"
#include "private/plant_bridge.h"
#include "raylib_lite_raylib.h"
#include "private/screen_rotation.h"
#include "private/intro_view.h"
#include "private/reset_view.h"
#ifdef ESP_PLATFORM
#include "app_motion.h"
#include "nvs.h"
#include "esp_log.h"
#include "esp_random.h"
#endif

typedef struct {
    app_game_handle_t game;
    bool save_error;
    uint32_t planting_serial;
    float rendered_growth;
} host_state_t;

static int initialize(void *value, const char *asset_root)
{
    (void)asset_root;
    host_state_t *state = value;
    const app_game_config_t config = {GAME_WIDTH, GAME_HEIGHT};
    if (app_game_create(&config, &state->game) != APP_GAME_OK) {
        return -1;
    }
    app_game_intro(state->game, APP_INTRO_SPLASH, 1);
#ifdef ESP_PLATFORM
    nvs_handle_t storage;
    const esp_err_t loaded = nvs_open("tree_intro", NVS_READONLY, &storage);
    if (loaded == ESP_OK) {
        uint8_t choice;
        if (nvs_get_u8(storage, "choice", &choice) == ESP_OK && choice < 3)
            /* Remember the species, but always open the requested introduction. */
            app_game_intro(state->game, APP_INTRO_SPLASH, choice);
        nvs_close(storage);
    } else if (loaded != ESP_ERR_NVS_NOT_FOUND) {
        ESP_LOGW("tree_intro", "Could not read selection: %s", esp_err_to_name(loaded));
    }
#endif
    InitWindow(GAME_WIDTH, GAME_HEIGHT, GAME_NAME);
    SetTargetFPS(GAME_TICK_HZ);
    if (plant_bridge_start() != 0) {
        app_game_destroy(&state->game);
        return -1;
    }
    return 0;
}

static void shutdown(void *value)
{
    host_state_t *state = value;
    plant_bridge_stop();
    app_game_destroy(&state->game);
}

static void input(void *value, const raylib_lite_game_input_v1_t *event)
{
    host_state_t *state = value;
    if (!event) {
        return;
    }
    if (event->type == RAYLIB_LITE_GAME_INPUT_POINTER) {
        int32_t x = event->x, y = event->y;
        tree_touch_unrotate(&x, &y, GAME_WIDTH);
        const uint8_t before = app_game_read(state->game).intro_step;
        app_game_set_pointer(state->game, x, y, event->pressed);
        const app_game_snapshot_t after = app_game_read(state->game);
#ifndef ESP_PLATFORM
        /* Standalone simulator has no desktop bridge: REST previews its return. */
        if (event->pressed && before == APP_INTRO_DONE && !after.reset_confirm && !app_game_nursery(&after) &&
            !after.scene_mode && !after.bird_id && x>=36 && x<230 && y>=424 && y<464)
            app_game_bird(state->game, ++state->planting_serial, 0, 0);
#endif
        if (before != APP_INTRO_DONE && after.intro_step == APP_INTRO_DONE) {
#ifdef ESP_PLATFORM
            nvs_handle_t storage;
            esp_err_t result = nvs_open("tree_intro", NVS_READWRITE, &storage);
            if (result == ESP_OK) {
                result = nvs_set_u8(storage, "choice", after.tree_choice);
                if (result == ESP_OK) result = nvs_commit(storage);
                nvs_close(storage);
            }
            state->save_error = result != ESP_OK;
            if (state->save_error) app_game_intro(state->game, APP_INTRO_CHOOSE, after.tree_choice);
#else
            (void)after;
#endif
            if (!state->save_error) {
#ifdef ESP_PLATFORM
                do { state->planting_serial = esp_random(); } while (!state->planting_serial);
#else
                if (!++state->planting_serial) ++state->planting_serial;
#endif
                app_game_new_tree(state->game, state->planting_serial, after.tree_choice);
                state->rendered_growth = 0;
            }
        }
    } else if (event->type == RAYLIB_LITE_GAME_INPUT_CONTROL) {
        switch (event->code) {
        case RAYLIB_LITE_GAME_CONTROL_PAUSE: app_game_set_paused(state->game, true); break;
        case RAYLIB_LITE_GAME_CONTROL_RESUME: app_game_set_paused(state->game, false); break;
        case RAYLIB_LITE_GAME_CONTROL_RESET: app_game_intro(state->game, APP_INTRO_SPLASH, 1); break;
        default: break;
        }
    } else if (event->type == RAYLIB_LITE_GAME_INPUT_ACTION && event->pressed) {
        if (event->code == GAME_ACTION_RESET) {
            app_game_reset(state->game);
        }
        if (event->code == GAME_ACTION_PAUSE) {
            app_game_set_paused(state->game, !app_game_read(state->game).paused);
        }
    }
}

static void update(void *value)
{
    app_game_update(((host_state_t *)value)->game);
    plant_bridge_tick(((host_state_t *)value)->game);
    host_state_t *state = value;
    const app_game_snapshot_t current=app_game_read(state->game);
#ifndef ESP_PLATFORM
    if(current.bird_landed && !current.scene_mode){
        app_game_canopy(state->game,current.bird_id,2,-600,2);
        app_game_bird(state->game,0,0,0);
    }
#endif
    if (!current.care_kind || current.tick-current.care_tick>24) {
        const bool care_tail=current.care_kind && current.tick-current.care_tick>=APP_GAME_CARE_TAIL_TICKS;
        const float rate=care_tail?.08135f:.055f; /* 1 - (1 - .055)^1.5 */
        state->rendered_growth += (current.growth-state->rendered_growth)*rate;
    }
}

static float smooth(float value)
{
    const float t = value < 0 ? 0 : (value > 1 ? 1 : value);
    return t * t * (3 - 2 * t);
}

#include "private/ambient_pose.h"
#include "private/green_care.h"
#include "private/bird_view.h"
#include "private/canopy_motion.h"
#include "private/canopy_apple.h"
#include "private/canopy_guidance.h"

/* Both views consume the same vector triangles at 1/100 of a 96-unit canvas. */
static Vector2 plant_vertex(int16_t x, int16_t y, float scale, float cosine,
                            float sine, float origin_x, float origin_y, float extension,
                            float crown, float join, const ambient_pose_t *pose, bool leaf)
{
    float px = (x / 100.0f - 48) * scale;
    float py = (y / 100.0f - 85) * scale;
    /* Raise the crown intact; only the bare trunk between crown and root extends. */
    if (py < crown) py -= extension;
    else if (py < join) py += (py - join) * extension / (join - crown);
    if (pose) {
        px = (px + py * pose->shear) * pose->scale_x;
        py *= pose->scale_y;
        if (leaf) px += pose->leaf * sinf(y / 700.0f) * 3;
    }
    return (Vector2) {origin_x + px * cosine - py * sine,
                     origin_y + px * sine + py * cosine};
}

static void draw_plant(unsigned level, float origin_x, float origin_y,
                       float scale, float angle, float fade, float extension, const ambient_pose_t *pose)
{
    if (level > 12) level = 12;
    const float cosine = cosf(angle), sine = sinf(angle);
    const float leaf_bottom = level >= 9 ? 288 : level >= 6 ? 314 : level >= 3 ? 377 : 372;
    const float crown = ceilf((leaf_bottom - 425) * scale / 5 + 4);
    const float join = fmaxf(-50, crown + 12);
    for (unsigned i = 0; i < plant_shape_sizes[level]; ++i) {
        const plant_triangle_t *triangle = &plant_shapes[level][i];
        const uint32_t rgb = plant_palette[triangle->color];
        const Color color = {
            (uint8_t)(250 + ((int)(rgb >> 16) - 250) * fade),
            (uint8_t)(249 + ((int)((rgb >> 8) & 255) - 249) * fade),
            (uint8_t)(242 + ((int)(rgb & 255) - 242) * fade), 255
        };
        DrawTriangle(plant_vertex(triangle->x1, triangle->y1, scale, cosine, sine, origin_x, origin_y, extension, crown, join, pose, triangle->color == 0),
                     plant_vertex(triangle->x2, triangle->y2, scale, cosine, sine, origin_x, origin_y, extension, crown, join, pose, triangle->color == 0),
                     plant_vertex(triangle->x3, triangle->y3, scale, cosine, sine, origin_x, origin_y, extension, crown, join, pose, triangle->color == 0), color);
    }
}

/* Artist-provided sapling, young tree and mature tree, with a common root. */
static void draw_green_stage(unsigned stage, float alpha, float shift, float lift)
{
    if(alpha<.005f)return;
    if(stage==0)intro_sprite(&tree_green,240-66*1.2f+shift,365-180*1.2f-lift,1.2f,alpha);
    else draw_plant(stage==3?9:6,240+shift,365-lift,(stage==1?360.0f:stage==2?400.0f:390.0f)/96,0,alpha,0,NULL);
}
static void draw_green(float growth, const app_game_snapshot_t *state, const ambient_pose_t *pose)
{
    if(state->growth>=12){draw_plant(12,240+pose->shift,365-pose->lift,390.0f/96,pose->angle,1,0,pose);return;}
    const float stage=fminf(growth/2,3);const unsigned from=(unsigned)floorf(stage);
    const float blend=smooth(stage-from);
    draw_green_stage(from,1-blend,pose->shift*.65f,pose->lift*.65f);
    if(from<3)draw_green_stage(from+1,blend,pose->shift*.65f,pose->lift*.65f);
}

static void render_canopy(const app_game_snapshot_t *state)
{
    const int32_t elapsed = state->scene_mode == 1 ? 0 :
                            (state->scene_mode == 3 ? state->scene_return_from_ms : state->scene_ms);
    const float fade = state->scene_mode == 3 ? 1 - smooth(state->scene_ms / 2200.0f) : 1;
    const float extension = canopy_extension(elapsed);
    const float size = state->tree_choice==1 && state->growth>=6 ? 390.0f : 330.0f;
    const float response=state->canopy_feedback_ms/650.0f,progress=1-response;
    const ambient_pose_t tap_pose={.scale_x=1,.scale_y=1,.shear=sinf(progress*3.14159265f*4)*.045f*response};
    draw_plant(state->tree_choice==1&&state->growth>=6?(state->growth>=12?12:9):state->growth, 240, 365, size / 96.0f, 0, fade, extension, &tap_pose);
    const float seated = smooth((elapsed - 4800 - 2200 * .55f) / 1400.0f);
    const float companion_scale = 1.6f;
    const int companion_top = (int)(365 - 90 * companion_scale - (1 - seated) * 10);
    const float dip=canopy_hit_dip(state);
    for (unsigned i = 0; seated > 0 && i < sizeof(companion_runs) / sizeof(companion_runs[0]); ++i) {
        const companion_run_t *run = &companion_runs[i];
        const uint32_t rgb = companion_palette[run->color];
        const float alpha = seated * fade;
        const Color color = {
            (uint8_t)(250 + ((int)(rgb >> 16) - 250) * alpha),
            (uint8_t)(249 + ((int)((rgb >> 8) & 255) - 249) * alpha),
            (uint8_t)(242 + ((int)(rgb & 255) - 242) * alpha), 255
        };
        const int left = (int)(run->x * companion_scale);
        const int top = (int)(run->y * companion_scale);
        DrawRectangle(238 + left + (int)((325-companion_top-top)*.045f*dip), companion_top + top + (int)((325-companion_top-top)*.035f*dip),
                      (int)((run->x + run->width) * companion_scale) - left,
                      (int)((run->y + 1) * companion_scale) - top, color);
    }
    draw_canopy_apple(state);
    if(state->canopy_feedback_ms){
        const float distance=30+24*progress,alpha=response*fade;
        const Color color={(uint8_t)(250+(141-250)*alpha),(uint8_t)(249+(163-249)*alpha),(uint8_t)(242+(94-242)*alpha),255};
        const Vector2 directions[]={{-1,-.6f},{1,-.8f},{-.8f,.7f},{1,.5f}};
        for(unsigned i=0;i<4;i++){
            const float x=240+directions[i].x*distance,y=190+directions[i].y*distance;
            DrawTriangle((Vector2){x-6,y},(Vector2){x,y-4},(Vector2){x+6,y},color);
            DrawTriangle((Vector2){x-6,y},(Vector2){x+6,y},(Vector2){x,y+4},color);
        }
    }
    if(state->scene_mode==2)draw_canopy_look_up(elapsed);
    draw_canopy_touch_prompt(state);
    // A separate exit replaces the former full-screen tap-to-dismiss gesture.
    if(app_game_can_immerse(state)){
        const bool pressed=state->pointer_down&&state->pointer_y>=424&&state->pointer_y<464&&state->pointer_x>=36&&state->pointer_x<230;
        draw_tree_button(36,424,194,40,pressed);
        intro_sprite(&label_immersive,133-label_immersive.width,432+(pressed?2:0),2,1);
    }
    draw_tree_button(250,424,194,40,state->pointer_down&&state->pointer_y>=424&&state->pointer_x>=250);
    DrawText("EXIT",326,435,16,(Color){88,104,56,255});
}

static void finish_frame(void)
{
    int width, height; size_t stride;
    uint16_t *pixels = raylib_lite_raylib_get_framebuffer(&width, &height, &stride);
    if (pixels && width == GAME_WIDTH && height == width) tree_rotate_clockwise(pixels, (unsigned)width, stride);
    EndDrawing();
}

static int render(void *value)
{
    if (!((host_state_t *)value)->game) {
        return -1;
    }
    BeginDrawing();
    if (!raylib_lite_raylib_frame_available()) {
        EndDrawing();
        return -1;
    }
    const app_game_snapshot_t state = app_game_read(((host_state_t *)value)->game);
    const Color background = {250, 249, 242, 255};
    ClearBackground(background);
    if (state.intro_step != APP_INTRO_DONE) {
        render_intro(&state, ((host_state_t *)value)->save_error);
        finish_frame();
        return 0;
    }
    if (state.scene_mode) {
        render_canopy(&state);
        finish_frame();
        return 0;
    }
    if (state.visible || state.bird_id) {
        const ambient_pose_t pose = state.bird_id ? (ambient_pose_t){.scale_x=1,.scale_y=1} : ambient_pose(&state);
        const float sway = pose.angle + sinf(state.tick / 25.0f) *
                           (state.effect == 2 && state.tick - state.effect_tick < 150 ? .055f : .014f);
        /* Keep the root and crown aligned with the desktop preview. */
        if (state.tree_choice < 3) {
            const float growth = fminf(((host_state_t *)value)->rendered_growth, APP_GAME_NURSERY_GROWTH);
            const float scale = (1.2f + growth * .075f) * pose.scale_y;
            if(state.tree_choice==1){draw_green(growth,&state,&pose);green_care(&state);}
            else intro_sprite(intro_trees[state.tree_choice], 240 - 66 * scale + pose.shift * .65f,
                         365 - 180 * scale - pose.lift * .65f, scale, 1);
        }
        else draw_plant(state.growth, 240 + pose.shift * 330 / 480, 365 - pose.lift * 330 / 480, 330.0f / 96.0f, sway, 1, 0, &pose);
        ambient_accessories(state.growth, &pose, sway);
        if (state.ambient_kind == 6) {
            for (int i = 0; i < 9; ++i) {
                const int x = 240 + (int)(sinf(i * 5.3f) * 99);
                const int y = 101 + (int)(fmodf(state.ambient_ms / 2000.0f + i * .13f, 1) * 231);
                DrawRectangle(x, y, 4, 7, (Color){141, 190, 189, 255});
            }
        }
    } else {
        intro_label(&label_return, 230, 2);
    }
    if(state.tree_choice==1 && state.visible)intro_label(app_game_nursery(&state)?&label_growing:&label_mature,393,1);
    const bool button_row_pressed = (state.care_kind || state.pointer_down) && state.pointer_y >= 424 && state.pointer_y < 464;
    const bool rest_pressed = button_row_pressed && state.pointer_x >= 36 && state.pointer_x < 230;
    const bool canopy_pressed = button_row_pressed && state.pointer_x >= 250 && state.pointer_x < 444;
    draw_tree_button(36, 424, 194, 40, rest_pressed);
    draw_tree_button(250, 424, 194, 40, canopy_pressed);
    if (app_game_nursery(&state)) {
        intro_sprite(&label_water, 133 - label_water.width, 433 + (rest_pressed ? 2 : 0), 2, 1);
        intro_sprite(&label_feed, 347 - label_feed.width, 433 + (canopy_pressed ? 2 : 0), 2, 1);
    } else {
        intro_sprite(&label_rest,133-label_rest.width*.75f,435+(rest_pressed?2:0),1.5f,1);
        intro_sprite(&label_travel,347-label_travel.width*.75f,435+(canopy_pressed?2:0),1.5f,1);
    }
    if (state.bird_id) {
        /* This strip contains only the daily caption and controls, below the root. */
        const float opacity = bird_controls_opacity(state.bird_ms);
        DrawRectangle(0, 387, 480, 93, (Color){250,249,242,(uint8_t)((1-opacity)*255)});
    }
    const bool landed = render_bird(&state);
    render_reset(&state);
    finish_frame();
    if (landed) app_game_bird_presented(((host_state_t *)value)->game,state.bird_id);
    return 0;
}

static uint32_t state_hash(const void *value)
{
    const app_game_snapshot_t state = app_game_read(((const host_state_t *)value)->game);
    /* Hash named fields, avoiding platform-dependent struct padding. */
    uint32_t hash = state.tick;
    hash = hash * 31U + (uint32_t)state.pointer_x;
    hash = hash * 31U + (uint32_t)state.pointer_y;
    hash = hash * 31U + state.pointer_down;
    hash = hash * 31U + state.reset_confirm;
    return hash * 31U + state.paused;
}

static int state_json(const void *value, char *output, size_t capacity)
{
    if (!output || !capacity) {
        return -1;
    }
    const app_game_snapshot_t state = app_game_read(((const host_state_t *)value)->game);
    int size = snprintf(output, capacity,
                        "{\"intro_step\":%u,\"tree_choice\":%u,\"rotation\":90,\"phase\":\"%s\",\"tick\":%lu,\"pointer_x\":%ld,\"pointer_y\":%ld,"
                        "\"pointer_down\":%s,\"reset_available\":%s,\"reset_confirm\":%s,\"growth\":%u,\"visible\":%u,\"event\":%lu,"
                        "\"action\":%u,\"ambient_kind\":%u,\"ambient_ms\":%lu,\"scene_mode\":%u,\"scene_ms\":%ld,\"canopy_play_id\":%lu,\"canopy_taps\":%u,\"apple_ms\":%ld,\"rest_ready\":%u,\"immersive\":%u,\"state_hash\":\"%08lx\"}",
                        state.intro_step, state.tree_choice, state.paused ? "paused" : "running", (unsigned long)state.tick,
                        (long)state.pointer_x, (long)state.pointer_y,
                        state.pointer_down ? "true" : "false", app_game_can_reset(&state) ? "true" : "false",
                        state.reset_confirm ? "true" : "false", state.growth, state.visible,
                        (unsigned long)state.event_id, state.action, state.ambient_kind, (unsigned long)state.ambient_ms, state.scene_mode, (long)state.scene_ms,(unsigned long)state.canopy_play_id,state.canopy_taps,(long)state.apple_ms,
                        app_game_can_immerse(&state),state.immersive,(unsigned long)state_hash(value));
    return size < 0 || (size_t)size >= capacity ? -1 : size;
}

static const raylib_lite_game_module_v1_t s_module = {
    .descriptor = {
        RAYLIB_LITE_GAME_MODULE_ABI_V1, GAME_NAME, GAME_NAME,
        GAME_WIDTH, GAME_HEIGHT, GAME_TICK_HZ, 1
    },
    .state_size = sizeof(host_state_t),
    .initialize = initialize, .shutdown = shutdown, .input = input,
    .update = update, .render = render,
    .state_hash = state_hash, .state_json = state_json,
};

const raylib_lite_game_module_v1_t *app_game_runtime_module(void)
{
    return &s_module;
}
