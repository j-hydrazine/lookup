#include <assert.h>
#include <stddef.h>
#include "../components/app_game/include/app_game.h"

static void ticks(app_game_handle_t game, unsigned count)
{
    while (count--) app_game_update(game);
}

static void tap(app_game_handle_t game, int dx, int dy)
{
    app_game_set_pointer(game, 240, 240, true);
    app_game_set_pointer(game, 240 + dx, 240 + dy, true);
    app_game_set_pointer(game, 240 + dx, 240 + dy, false);
}

int main(void)
{
    const app_game_config_t config = {480, 480};
    app_game_handle_t game = NULL;
    assert(app_game_create(&config, &game) == APP_GAME_OK);
    const int wobble[][2] = {{7, 6}, {18, 0}, {16, 16}, {24, 0}, {-24, 0}};
    for (unsigned i = 0; i < sizeof(wobble) / sizeof(wobble[0]); ++i) {
        app_game_reset(game);
        tap(game, wobble[i][0], wobble[i][1]);
        ticks(game, APP_GAME_DOUBLE_TAP_TICKS - 1);
        assert(app_game_read(game).ambient_kind == 0);
        ticks(game, 1);
        assert(app_game_read(game).ambient_kind == 1);
    }
    const int drag[][2] = {{25, 0}, {18, 18}, {0, -30}};
    for (unsigned i = 0; i < sizeof(drag) / sizeof(drag[0]); ++i) {
        app_game_reset(game);
        tap(game, drag[i][0], drag[i][1]);
        ticks(game, APP_GAME_DOUBLE_TAP_TICKS);
        assert(app_game_read(game).ambient_kind == 0);
    }
    app_game_reset(game);
    app_game_set_pointer(game, 240, 240, true);
    app_game_set_pointer(game, 280, 240, true);
    app_game_set_pointer(game, 240, 240, false);
    ticks(game, APP_GAME_DOUBLE_TAP_TICKS);
    assert(app_game_read(game).ambient_kind == 0); /* Returning is still a drag. */

    app_game_reset(game);
    app_game_sync(game, 1, 7, true, 0, 0);
    tap(game, 7, 6);
    ticks(game, 3);
    tap(game, -7, -6);
    ticks(game, APP_GAME_DOUBLE_TAP_TICKS);
    assert(app_game_read(game).action == 1);
    assert(app_game_read(game).event_id == 1); /* Double tap emits only travel. */
    app_game_sync(game, 2, 7, true, 0, 1);
    ticks(game, APP_GAME_DOUBLE_TAP_TICKS);
    assert(app_game_read(game).event_id == 1); /* No queued ambient action. */

    app_game_reset(game);
    app_game_sync(game, 1, 7, true, 0, 0);
    tap(game, 7, 6);
    ticks(game, APP_GAME_DOUBLE_TAP_TICKS);
    assert(app_game_read(game).action == APP_GAME_ACTION_AMBIENT);
    assert(app_game_read(game).event_id == 1);
    app_game_sync(game, 2, 7, true, 0, 1);
    tap(game, 0, 48);
    ticks(game, APP_GAME_DOUBLE_TAP_TICKS);
    assert(app_game_read(game).action == APP_GAME_ACTION_DISMISS);
    assert(app_game_read(game).event_id == 2);

    app_game_reset(game);
    app_game_canopy(game, 1, 2, APP_GAME_CANOPY_READY_MS, 0);
    tap(game, 7, 6);
    assert(app_game_read(game).canopy_taps == 1);
    tap(game, 30, 0);
    assert(app_game_read(game).canopy_taps == 1);
    app_game_destroy(&game);
}
