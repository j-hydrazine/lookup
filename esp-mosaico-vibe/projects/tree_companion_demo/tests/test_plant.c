#include <assert.h>
#include "../components/app_game/include/app_game.h"

static void ticks(app_game_handle_t game, unsigned count) { while (count--) app_game_update(game); }
static void tap(app_game_handle_t game, int x, int y) {
    app_game_set_pointer(game, x, y, true);
    app_game_set_pointer(game, x, y, false);
}
int main(void) {
    app_game_handle_t game = 0;
    const app_game_config_t config = {480,480};
    assert(app_game_create(&config,&game) == APP_GAME_OK);
    for (unsigned kind = 1; kind <= 7; ++kind) {
        tap(game,240,240);
        ticks(game,APP_GAME_DOUBLE_TAP_TICKS-1);
        assert(app_game_read(game).ambient_kind == kind-1);
        ticks(game,1);
        assert(app_game_read(game).ambient_kind == kind%7);
        assert(app_game_read(game).growth == 0);
    }
    tap(game,240,240); ticks(game,2); tap(game,240,240); ticks(game,20);
    assert(app_game_read(game).ambient_kind == 0);
    assert(!app_game_read(game).visible); /* Host preview shows it on the desktop. */
    app_game_sync(game,1,5,true,0,0);
    tap(game,240,240);ticks(game,3);tap(game,240,240);ticks(game,12);
    assert(app_game_read(game).event_id == 1 && app_game_read(game).action == 1);
    tap(game,240,240);ticks(game,12); /* Queue a single while RPC is awaiting ack. */
    assert(app_game_read(game).event_id == 1);
    app_game_sync(game,2,5,true,0,1);ticks(game,1);
    assert(app_game_read(game).event_id == 2 && app_game_read(game).action == APP_GAME_ACTION_AMBIENT);
    app_game_sync(game,2,5,true,0,2);
    app_game_set_pointer(game,240,240,true);
    app_game_set_pointer(game,280,240,true);
    app_game_set_pointer(game,280,240,false);ticks(game,20);
    assert(app_game_read(game).event_id == 2); /* Drag is not a tap. */
    tap(game,240,240);
    app_game_sync(game,3,5,false,0,2);ticks(game,12);
    assert(app_game_read(game).event_id == 2); /* Ownership change cancels pending tap. */
    tap(game,240,240);ticks(game,12);assert(app_game_read(game).event_id == 2);
    app_game_sync(game,4,5,true,0,2);
    tap(game,120,445);assert(app_game_read(game).action == APP_GAME_ACTION_REST);
    app_game_sync(game,5,6,true,0,3);
    app_game_ambient(game,5,10900,true);ticks(game,10);
    assert(app_game_read(game).ambient_kind == 5 && app_game_read(game).ambient_ms < 1000);
    app_game_ambient(game,5,10900,false);ticks(game,10);assert(app_game_read(game).ambient_kind == 0);
    app_game_canopy(game,42,1,0,2);ticks(game,1);assert(app_game_read(game).scene_ms == 0);
    app_game_canopy(game,42,2,1200,2);ticks(game,1);assert(app_game_read(game).scene_ms > 1200);
    ticks(game,151);assert(!app_game_read(game).online && app_game_read(game).scene_mode == 0);
    app_game_canopy(game,43,2,0,2);assert(app_game_read(game).scene_mode == 2);
    tap(game,240,240);assert(app_game_read(game).scene_mode == 2); /* Tree tap never exits. */
    tap(game,340,445);assert(app_game_read(game).scene_mode == 0);
    app_game_reset(game);ticks(game,20);assert(app_game_read(game).ambient_kind == 0);
    app_game_sync(game,6,5,true,0,0);
    app_game_set_pointer(game,240,220,true);
    app_game_set_pointer(game,240,290,true);
    app_game_set_pointer(game,240,290,false);ticks(game,15);
    assert(app_game_read(game).action == APP_GAME_ACTION_DISMISS);
    assert(app_game_read(game).event_id == 1); /* Swipe never queues a single tap. */
    app_game_destroy(&game);assert(game == 0);
}
