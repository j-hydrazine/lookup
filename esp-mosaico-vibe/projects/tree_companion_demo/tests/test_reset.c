#include <assert.h>
#include "../components/app_game/include/app_game.h"

static void tap(app_game_handle_t game, int x, int y)
{
    app_game_set_pointer(game, x, y, true);
    app_game_set_pointer(game, x, y, false);
}
static void ticks(app_game_handle_t game, int count)
{
    while (count--) app_game_update(game);
}
static bool available(app_game_handle_t game)
{
    const app_game_snapshot_t state = app_game_read(game);
    return app_game_can_reset(&state);
}
int main(void)
{
    app_game_handle_t game = 0;
    const app_game_config_t config = {480, 480};
    assert(app_game_create(&config, &game) == APP_GAME_OK);
    app_game_new_tree(game, 42, 1);
    assert(!available(game));
    tap(game, 422, 50);ticks(game, 12);
    assert(!app_game_read(game).reset_confirm);
    assert(app_game_read(game).intro_step == APP_INTRO_DONE);
    app_game_sync(game, 1, 6, true, 0, 0);
    assert(available(game));
    tap(game, 240, 240); /* Opening reset cancels an unresolved single tap. */
    tap(game, 422, 50);
    assert(app_game_read(game).reset_confirm);
    tap(game, 240, 240);tap(game, 120, 445);ticks(game, 12);
    assert(app_game_read(game).event_id == 0); /* Modal consumes background controls. */
    tap(game, 130, 286);
    assert(!app_game_read(game).reset_confirm && app_game_read(game).growth == 6);
    app_game_set_pointer(game, 422, 50, true);
    app_game_set_pointer(game, 462, 50, true);
    app_game_set_pointer(game, 422, 50, false);
    assert(!app_game_read(game).reset_confirm); /* A drag back is not an activation. */
    tap(game, 422, 50);
    app_game_set_pointer(game, 330, 286, true);
    assert(app_game_read(game).intro_step == APP_INTRO_DONE); /* Release to confirm. */
    app_game_set_pointer(game, 337, 292, false);
    assert(app_game_read(game).intro_step == APP_INTRO_SPLASH);
    assert(app_game_read(game).growth == 0 && !app_game_read(game).reset_confirm);
    assert(app_game_read(game).action == APP_GAME_ACTION_RESET && app_game_read(game).event_id == 1);
    assert(!app_game_accept_session(game, 42)); /* Old host state cannot restore the mature tree. */
    ticks(game, 20);assert(app_game_read(game).event_id == 1);

    app_game_new_tree(game, 45, 1);app_game_sync(game, 1, 6, true, 0, 0);
    tap(game, 240, 240);ticks(game, 12);
    assert(app_game_read(game).event_id == 1);
    tap(game, 422, 50);tap(game, 330, 286);
    assert(app_game_read(game).event_id == 2 && app_game_read(game).action == APP_GAME_ACTION_RESET);
    assert(app_game_read(game).intro_step == APP_INTRO_SPLASH); /* Reset never waits behind old taps. */

    app_game_new_tree(game, 43, 1);
    for (int i = 0; i < 3; ++i) {
        tap(game, 120, 445);
        assert(!available(game)); /* Final watering animation must finish first. */
        ticks(game, APP_GAME_CARE_TICKS);
    }
    assert(available(game));
    tap(game, 422, 50);tap(game, 330, 286);
    assert(app_game_read(game).intro_step == APP_INTRO_SPLASH && app_game_read(game).growth == 0);
    assert(!app_game_read(game).online); /* Offline reset works without the desktop. */

    app_game_new_tree(game, 44, 1);app_game_sync(game, 2, 6, true, 0, 0);
    tap(game, 422, 50);app_game_sync(game, 3, 6, false, 0, 0);
    assert(!available(game) && !app_game_read(game).reset_confirm);
    app_game_sync(game, 4, 6, true, 0, 0);app_game_canopy(game, 1, 2, 12000, 0);
    assert(!available(game));
    app_game_canopy(game, 0, 0, 0, 0);app_game_bird(game, 2, 0, 0);
    assert(!available(game));
    app_game_destroy(&game);
}
