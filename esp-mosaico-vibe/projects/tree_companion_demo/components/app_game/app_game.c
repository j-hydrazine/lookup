// SPDX-License-Identifier: Apache-2.0
#include <stdlib.h>
#include "include/app_game.h"

enum { ACTION_QUEUE_CAPACITY = 32, TAP_SLOP_PX = 24 };

struct app_game {
    app_game_config_t config;
    app_game_snapshot_t state;
    bool tap_pending, pointer_candidate, dismiss_candidate;
    uint32_t tap_tick, intro_guard_tick;
    uint8_t actions[ACTION_QUEUE_CAPACITY], action_head, action_count;
    int32_t press_x, press_y;
    uint8_t reset_press;
    bool reset_tracking;
};

app_game_err_t app_game_create(const app_game_config_t *config, app_game_handle_t *ret_handle)
{
    if (!ret_handle) {
        return APP_GAME_INVALID_ARGUMENT;
    }
    *ret_handle = NULL;
    if (!config || !config->width || !config->height) {
        return APP_GAME_INVALID_ARGUMENT;
    }
    app_game_handle_t game = calloc(1, sizeof(*game));
    if (!game) {
        return APP_GAME_NO_MEMORY;
    }
    game->config = *config;
    game->state.visible = true;
    game->state.apple_ms = APP_GAME_NO_APPLE;
    game->state.intro_step = APP_INTRO_DONE;
    game->state.tree_choice = 255;
    *ret_handle = game;
    return APP_GAME_OK;
}

void app_game_destroy(app_game_handle_t *handle)
{
    if (handle) {
        free(*handle);
        *handle = NULL;
    }
}

void app_game_reset(app_game_handle_t game)
{
    if (game) {
        game->state = (app_game_snapshot_t) {
            .visible = true, .intro_step = APP_INTRO_DONE, .tree_choice = 255, .apple_ms = APP_GAME_NO_APPLE
        };
        game->tap_pending = game->pointer_candidate = game->dismiss_candidate = false;
        game->action_head = game->action_count = 0;
        game->reset_press = 0;
        game->reset_tracking = false;
    }
}

void app_game_set_paused(app_game_handle_t game, bool paused)
{
    if (game) {
        game->state.paused = paused;
        if (paused) {
            game->tap_pending = game->pointer_candidate = game->dismiss_candidate = false;
            game->state.reset_confirm = game->reset_tracking = false;
        }
    }
}

bool app_game_nursery(const app_game_snapshot_t *state)
{
    return state && state->tree_choice < 3 && (state->growth < APP_GAME_NURSERY_GROWTH || (state->tree_choice == 1 && state->care_kind));
}

bool app_game_can_reset(const app_game_snapshot_t *state)
{
    return state && state->intro_step == APP_INTRO_DONE && state->growth >= APP_GAME_NURSERY_GROWTH &&
           state->visible && !state->paused && !state->care_kind && !state->scene_mode && !state->bird_id;
}

bool app_game_can_immerse(const app_game_snapshot_t *state)
{
    return state && state->scene_mode==2 && !state->immersive &&
           (state->rest_unlocked || (state->apple_ms!=APP_GAME_NO_APPLE && state->apple_ms>=APP_GAME_APPLE_END_MS));
}

static void perform_action(app_game_handle_t game, uint8_t action)
{
    if(action==APP_GAME_ACTION_IMMERSIVE && !app_game_can_immerse(&game->state))return;
    if(action==APP_GAME_ACTION_CANOPY_TAP && (game->state.immersive || game->state.scene_mode!=2 || game->state.scene_ms<APP_GAME_CANOPY_READY_MS ||
       (game->state.apple_ms!=APP_GAME_NO_APPLE && game->state.apple_ms<APP_GAME_APPLE_END_MS)))return;
    if(action==APP_GAME_ACTION_CANOPY_TAP)game->state.canopy_touched=true;
    if (game->state.tree_choice == 1) {
        if (app_game_nursery(&game->state) && (action == 1 || action == 4 || action == APP_GAME_ACTION_REST || action == APP_GAME_ACTION_AMBIENT)) return;
        if (action == 2 || action == APP_GAME_ACTION_FERTILIZE) {
            if (game->state.care_kind || game->state.growth >= APP_GAME_NURSERY_GROWTH) return;
            game->state.care_kind = action == 2 ? 1 : 3;
            game->state.care_tick = game->state.tick;
        }
    }
    if (game->state.online) {
        /* Reset supersedes older input: introduction rejects host snapshots,
         * so a reset queued behind an unacknowledged tap could never drain. */
        if (action == APP_GAME_ACTION_RESET || game->state.event_id == game->state.acknowledged) {
            game->state.action = action;
            game->state.event_id++;
        } else if (game->action_count < ACTION_QUEUE_CAPACITY) {
            game->actions[(game->action_head + game->action_count++) % ACTION_QUEUE_CAPACITY] = action;
        }
        return;
    }
    if(action==APP_GAME_ACTION_CANOPY_TAP){
        const uint8_t count=game->state.apple_ms!=APP_GAME_NO_APPLE?1:game->state.canopy_taps+1;
        app_game_canopy_play(game,game->state.canopy_play_id+1,0,count==3?-600:APP_GAME_NO_APPLE);
        game->state.canopy_taps=count;
    }
    else if (action == APP_GAME_ACTION_IMMERSIVE) app_game_immersive(game,true);
    else if (action == 4) app_game_canopy(game, game->state.scene_id + 1, 2, -600, 0);
    else if (action == 5) app_game_canopy(game, 0, 0, 0, 0);
    else if (action == APP_GAME_ACTION_AMBIENT) {
        app_game_ambient(game, (game->state.ambient_kind + 1) % 7, 0, true);
    } else if (action == 2 || action == 3 || action == APP_GAME_ACTION_FERTILIZE) {
        app_game_ambient(game, 0, 0, false);
        if ((action == 2 || action == APP_GAME_ACTION_FERTILIZE) && app_game_nursery(&game->state)) {
            const unsigned next = game->state.growth + 2;
            game->state.growth = next > APP_GAME_NURSERY_GROWTH ? APP_GAME_NURSERY_GROWTH : next;
        } else if (action == 2 && game->state.growth < 12) game->state.growth++;
        game->state.effect = action == 3 ? 2 : action == APP_GAME_ACTION_FERTILIZE ? 3 : 1;
        game->state.effect_tick = game->state.tick;
    }
#ifndef ESP_PLATFORM
    /* Host preview supplies a desktop surface; physical offline trees stay home. */
    if (action == 1) game->state.visible = !game->state.visible;
#endif
}

void app_game_intro(app_game_handle_t game, uint8_t step, uint8_t choice)
{
    if (!game || step > APP_INTRO_DONE || choice > 2) return;
    game->state.intro_step = step;
    game->state.reset_confirm = game->reset_tracking = false;
    game->state.tree_choice = choice;
    game->state.scene_mode = 0;
    app_game_bird(game,0,0,0);
    game->tap_pending = game->pointer_candidate = game->dismiss_candidate = false;
    game->intro_guard_tick = game->state.tick + 16;
}

void app_game_new_tree(app_game_handle_t game, uint32_t session, uint8_t choice)
{
    if (!game || !session || choice > 2) return;
    app_game_reset(game);
    game->state.plant_session = session;
    game->state.tree_choice = choice;
}

bool app_game_accept_session(app_game_handle_t game, uint32_t session)
{
    return game && game->state.intro_step == APP_INTRO_DONE && game->state.plant_session == session;
}

static void intro_pointer(app_game_handle_t game, int32_t x, int32_t y, bool tapped, bool released)
{
    if (tapped) { game->press_x = x; game->press_y = y; }
    if (!released || game->state.tick < game->intro_guard_tick) return;
    const int32_t dx = x - game->press_x, dy = y - game->press_y;
    const bool click = abs(dx) + abs(dy) < 20;
    uint8_t step = game->state.intro_step, choice = game->state.tree_choice;
    if (step < APP_INTRO_CHOOSE) {
        if (click && x >= 204 && x < 276 && y >= 350 && y < 414) ++step;
    } else if (click && x >= 36 && x < 84 && y >= 26 && y < 74) step = APP_INTRO_HELLO;
    else if (y >= 109 && y < 307 && game->press_y >= 109 && game->press_y < 307) {
        const int direction = abs(dx) > 40 && abs(dx) > abs(dy) ? (dx < 0 ? 1 : -1) : click ? (x < 145 ? -1 : x > 335 ? 1 : 0) : 0;
        if (direction < 0 && choice > 0) --choice;
        if (direction > 0 && choice < 2) ++choice;
    } else if (click && x >= 110 && x < 370 && y >= 378 && y < 432) step = APP_INTRO_DONE;
    if (step != game->state.intro_step || choice != game->state.tree_choice) app_game_intro(game, step, choice);
}

static bool pointer_moved(app_game_handle_t game, int32_t x, int32_t y)
{
    /* Finger contact shifts as it lifts. Use a radius rather than adding X/Y
     * movement, which rejected even a 7-by-6 pixel wobble as a drag. */
    const int64_t dx = (int64_t)x - game->press_x;
    const int64_t dy = (int64_t)y - game->press_y;
    if (dx < -TAP_SLOP_PX || dx > TAP_SLOP_PX || dy < -TAP_SLOP_PX || dy > TAP_SLOP_PX) return true;
    return dx * dx + dy * dy > TAP_SLOP_PX * TAP_SLOP_PX;
}

static uint8_t reset_target(const app_game_snapshot_t *state, int32_t x, int32_t y)
{
    if (!app_game_can_reset(state)) return 0;
    if (!state->reset_confirm) {
        return x >= APP_GAME_RESET_X && x < APP_GAME_RESET_X + APP_GAME_RESET_W &&
               y >= APP_GAME_RESET_Y && y < APP_GAME_RESET_Y + APP_GAME_RESET_H ? 1 : 0;
    }
    if (y < APP_GAME_RESET_DIALOG_Y || y >= APP_GAME_RESET_DIALOG_Y + APP_GAME_RESET_DIALOG_H) return 0;
    if (x >= APP_GAME_RESET_CANCEL_X && x < APP_GAME_RESET_CANCEL_X + APP_GAME_RESET_DIALOG_W) return 2;
    if (x >= APP_GAME_RESET_ACCEPT_X && x < APP_GAME_RESET_ACCEPT_X + APP_GAME_RESET_DIALOG_W) return 3;
    return 0;
}

static bool reset_pointer(app_game_handle_t game, int32_t x, int32_t y, bool tapped, bool released)
{
    const uint8_t target = reset_target(&game->state, x, y);
    if (!game->state.reset_confirm && !game->reset_tracking && !(tapped && target)) return false;
    if (tapped) {
        game->reset_tracking = true;
        game->reset_press = target;
        game->press_x = x;
        game->press_y = y;
        game->tap_pending = game->pointer_candidate = game->dismiss_candidate = false;
    }
    if (game->reset_tracking && pointer_moved(game, x, y)) game->reset_press = 0;
    if (released && game->reset_tracking) {
        game->reset_tracking = false;
        const uint8_t action = game->reset_press;
        game->reset_press = 0;
        if (action && action == target) {
            if (action == 1) game->state.reset_confirm = true;
            else if (action == 2) game->state.reset_confirm = false;
            else {
                /* Keep the current event/session until the host sees reset.
                 * Selecting a new tree later creates a new planting session. */
                game->action_head = game->action_count = 0;
                perform_action(game, APP_GAME_ACTION_RESET);
                game->state.growth = game->state.effect = game->state.care_kind = 0;
                app_game_ambient(game, 0, 0, false);
                app_game_intro(game, APP_INTRO_SPLASH, game->state.tree_choice < 3 ? game->state.tree_choice : 1);
            }
        }
    }
    return true;
}

void app_game_set_pointer(app_game_handle_t game, int32_t x, int32_t y, bool pressed)
{
    if (!game) {
        return;
    }
    game->state.pointer_x = x < 0 ? 0 : (x >= game->config.width ? game->config.width - 1 : x);
    game->state.pointer_y = y < 0 ? 0 : (y >= game->config.height ? game->config.height - 1 : y);
    const bool tapped = pressed && !game->state.pointer_down;
    const bool released = !pressed && game->state.pointer_down;
    game->state.pointer_down = pressed;
    if (game->state.paused) return;
    if (game->state.intro_step != APP_INTRO_DONE) { intro_pointer(game, x, y, tapped, released); return; }
    if (reset_pointer(game, x, y, tapped, released)) return;
    if (game->state.bird_id && !game->state.scene_mode) return;
    if(game->state.scene_mode){
        if(tapped){game->press_x=x;game->press_y=y;game->pointer_candidate=true;}
        if(game->pointer_candidate && pointer_moved(game,x,y))game->pointer_candidate=false;
        if(released && game->pointer_candidate){
            game->pointer_candidate=false;
            const bool prompt=game->state.scene_mode==2 && game->state.scene_ms>=APP_GAME_CANOPY_READY_MS && !game->state.canopy_touched && !game->state.immersive;
            if((x>=175&&x<=275&&y>=20&&y<=375)||(prompt&&x>=276&&x<=444&&y>=120&&y<=184)){
                if(game->state.scene_mode==2)game->state.canopy_feedback_ms=650;
                perform_action(game,APP_GAME_ACTION_CANOPY_TAP);
            }
            else if(x>=36&&x<230&&y>=424&&y<464)perform_action(game,APP_GAME_ACTION_IMMERSIVE);
            else if(x>=250&&x<444&&y>=424&&y<464)perform_action(game,5);
        }
        return;
    }
    if (tapped) {
        const bool nursery = app_game_nursery(&game->state);
        const uint8_t action = game->state.scene_mode ? 5 :
                               (y >= 424 && y < 464 ? (x >= 36 && x < 230 ? (nursery ? 2 : APP_GAME_ACTION_REST) :
                                x >= 250 && x < 444 ? (nursery ? APP_GAME_ACTION_FERTILIZE : 1) : 0) : 0);
        game->pointer_candidate = !action;
        game->dismiss_candidate = !action && game->state.visible;
        game->press_x = x; game->press_y = y;
        if (action) {
            game->tap_pending = false;
            perform_action(game, action);
        }
    }
    if (game->pointer_candidate && pointer_moved(game, x, y)) {
        game->pointer_candidate = game->tap_pending = false;
    }
    if (released && game->dismiss_candidate) {
        game->dismiss_candidate = false;
        const int32_t dx = x - game->press_x, dy = y - game->press_y;
        if (dy >= 48 && dy > abs(dx)) {
            game->tap_pending = game->pointer_candidate = false;
            perform_action(game, APP_GAME_ACTION_DISMISS);
            return;
        }
    }
    if (released && game->pointer_candidate) {
        game->pointer_candidate = false;
        if (game->tap_pending && game->state.tick - game->tap_tick < APP_GAME_DOUBLE_TAP_TICKS) {
            game->tap_pending = false;
            perform_action(game, 1);
        } else {
            game->tap_pending = true;
            game->tap_tick = game->state.tick;
        }
    }
}

void app_game_update(app_game_handle_t game)
{
    if (!game || game->state.paused) {
        return;
    }
    ++game->state.tick;
    const unsigned feedback_step=game->state.tick%3==0?34:33;
    game->state.canopy_feedback_ms=game->state.canopy_feedback_ms>feedback_step?game->state.canopy_feedback_ms-feedback_step:0;
    if (!app_game_can_reset(&game->state)) game->state.reset_confirm = game->reset_tracking = false;
    if(game->state.scene_mode==2&&game->state.canopy_play_id){
        const int step=game->state.tick%3==0?34:33;
        if(game->state.canopy_shake_ms<3600000)game->state.canopy_shake_ms+=step;
        if(game->state.apple_ms!=APP_GAME_NO_APPLE&&game->state.apple_ms<3600000)game->state.apple_ms+=step;
    }
    if(game->state.bird_id && game->state.bird_ms<60000)game->state.bird_ms += game->state.tick%3==0?34:33;
    if (game->state.care_kind && game->state.tick - game->state.care_tick >= APP_GAME_CARE_TICKS) game->state.care_kind = 0;
    if (game->state.online && game->action_count && game->state.event_id == game->state.acknowledged) {
        const uint8_t action = game->actions[game->action_head];
        game->action_head = (game->action_head + 1) % ACTION_QUEUE_CAPACITY;
        --game->action_count;
        perform_action(game, action);
    }
    if (game->tap_pending && game->state.tick - game->tap_tick >= APP_GAME_DOUBLE_TAP_TICKS) {
        game->tap_pending = false;
        if (game->state.visible && !game->state.scene_mode) perform_action(game, APP_GAME_ACTION_AMBIENT);
    }
    if (game->state.ambient_kind) {
        static const uint32_t durations[] = {0, 5600, 4800, 4200, 7200, 11000, 6000};
        game->state.ambient_ms += game->state.tick % 3 == 0 ? 34 : 33;
        const uint32_t duration = durations[game->state.ambient_kind];
        if (game->state.ambient_ms >= duration) {
            if (game->state.ambient_manual) game->state.ambient_ms %= duration;
            else game->state.ambient_kind = 0;
        }
    }
    if (game->state.tick - game->state.last_sync_tick > 150) {
        if (game->state.online) {
            game->state.scene_mode = 0;
            game->state.canopy_play_id=0;game->state.apple_ms=APP_GAME_NO_APPLE;
            game->state.bird_id = 0;game->state.bird_landed=false;
        }
        game->state.online = false;
        game->action_head = game->action_count = 0;
    }
    if (game->state.scene_mode >= 2) {
        if(game->state.scene_ms<3600000)game->state.scene_ms += game->state.tick % 3 == 0 ? 34 : 33;
        if(game->state.apple_ms!=APP_GAME_NO_APPLE&&game->state.apple_ms>=APP_GAME_APPLE_END_MS)game->state.rest_unlocked=true;
        if(game->state.scene_mode==2&&game->state.immersive){
            game->state.immersive_ms+=game->state.tick%3==0?34:33;
            if(!game->state.online&&game->state.immersive_ms>=APP_GAME_IMMERSIVE_MS-2200)
                app_game_canopy(game,game->state.scene_id,3,0,game->state.scene_edge);
        }
        if(!game->state.online&&game->state.scene_mode==3&&game->state.scene_ms>=2200)
            app_game_canopy(game,0,0,0,0);
    }
}

void app_game_canopy(app_game_handle_t game, uint32_t id, uint8_t mode,
                     int32_t elapsed_ms, uint8_t edge)
{
    if (!game || game->state.intro_step != APP_INTRO_DONE || mode > 3 || edge > 2 || elapsed_ms < -5000 || elapsed_ms > 3600000) {
        return;
    }
    if (mode && game->state.tree_choice == 1 && app_game_nursery(&game->state)) return;
    const bool changed=game->state.scene_id!=id||game->state.scene_mode!=mode;
    if(changed){
        game->state.rest_unlocked=false;game->state.immersive=false;game->state.immersive_ms=0;
        game->state.canopy_play_id=game->state.canopy_taps=0;
        game->state.canopy_touched=false;
        game->state.canopy_feedback_ms=0;
        game->state.apple_ms=APP_GAME_NO_APPLE;
        game->action_head=game->action_count=0;
    }
    if (mode == 3 && game->state.scene_mode != 3) {
        game->state.scene_return_from_ms = game->state.scene_ms;
    }
    /* Anchor once per phase. Reapplying delayed host timestamps on every
     * heartbeat rewinds visible motion; the owning loop advances continuously. */
    if (game->state.scene_id != id || game->state.scene_mode != mode || mode < 2)
        game->state.scene_ms = elapsed_ms;
    game->state.scene_id = id;
    game->state.scene_mode = mode;
    game->state.scene_edge = edge;
    if (mode) { game->tap_pending = game->dismiss_candidate = false; if(changed)game->pointer_candidate=false; app_game_ambient(game, 0, 0, false); }
    if (mode) game->state.reset_confirm = game->reset_tracking = false;
}

void app_game_immersive(app_game_handle_t game,bool active)
{
    if(!game)return;
    active=active&&game->state.scene_mode==2;
    if(active&&!game->state.immersive)game->state.immersive_ms=0;
    game->state.immersive=active;
}

void app_game_canopy_play(app_game_handle_t game,uint32_t id,int32_t shake_ms,int32_t apple_ms)
{
    if(!game||game->state.scene_mode!=2||!id||shake_ms<0||shake_ms>3600000||
       (apple_ms!=APP_GAME_NO_APPLE&&(apple_ms< -5000||apple_ms>3600000)))return;
    if(id<=game->state.canopy_play_id)return;
    if(game->state.apple_ms!=APP_GAME_NO_APPLE&&game->state.apple_ms>=APP_GAME_APPLE_END_MS)game->state.rest_unlocked=true;
    game->state.canopy_play_id=id;
    game->state.canopy_touched=true;
    game->state.canopy_shake_ms=shake_ms;
    game->state.apple_ms=apple_ms;
    if(apple_ms!=APP_GAME_NO_APPLE)game->action_head=game->action_count=0;
}

void app_game_ambient(app_game_handle_t game, uint8_t kind, uint32_t elapsed_ms, bool manual)
{
    if (!game || kind > 6 || elapsed_ms > 3600000) return;
    game->state.ambient_kind = game->state.scene_mode || !game->state.visible ? 0 : kind;
    game->state.ambient_ms = elapsed_ms;
    game->state.ambient_manual = manual;
}

void app_game_sync(app_game_handle_t game, uint32_t revision, uint8_t growth,
                   bool visible, uint8_t effect, uint32_t ack)
{
    if (!game) {
        return;
    }
    game->state.online = true;
    game->state.last_sync_tick = game->state.tick;
    /* Start the reveal when the host accepts this care action. */
    if (game->state.care_kind && growth > game->state.growth) game->state.care_tick = game->state.tick;
    game->state.growth = growth > 12 ? 12 : growth;
    const bool leaving = game->state.visible && !visible;
    game->state.visible = (game->state.tree_choice == 1 && app_game_nursery(&game->state)) || visible;
    if (!app_game_can_reset(&game->state)) game->state.reset_confirm = game->reset_tracking = false;
    if (leaving) { game->action_head = game->action_count = 0; game->tap_pending = game->pointer_candidate = game->dismiss_candidate = false; app_game_ambient(game, 0, 0, false); }
    if (revision != game->state.revision || effect != game->state.effect) {
        game->state.effect_tick = game->state.tick;
    }
    game->state.effect = effect;
    game->state.revision = revision;
    if (ack == game->state.event_id) {
        game->state.acknowledged = ack;
    }
}

app_game_snapshot_t app_game_read(app_game_handle_t game)
{
    return game ? game->state : (app_game_snapshot_t) {
        0
    };
}

void app_game_bird(app_game_handle_t game,uint32_t id,int32_t elapsed_ms,uint8_t edge)
{
    if(!game||elapsed_ms< -5000||elapsed_ms>3600000||edge>2)return;
    if(id && (game->state.intro_step!=APP_INTRO_DONE||app_game_nursery(&game->state)))return;
    if(id!=game->state.bird_id){
        game->state.bird_landed=false;game->state.bird_ms=elapsed_ms;
        game->tap_pending=game->pointer_candidate=game->dismiss_candidate=false;
    }
    else if(elapsed_ms>game->state.bird_ms)game->state.bird_ms=elapsed_ms;
    game->state.bird_id=id;game->state.bird_edge=edge;
    if(id)game->state.reset_confirm = game->reset_tracking = false;
    if(id)game->state.visible=true;
    if(!id){game->state.bird_ms=0;game->state.bird_landed=false;}
}
void app_game_bird_presented(app_game_handle_t game,uint32_t id)
{
    if(game && id && game->state.bird_id==id && game->state.bird_ms>=5400)game->state.bird_landed=true;
}
