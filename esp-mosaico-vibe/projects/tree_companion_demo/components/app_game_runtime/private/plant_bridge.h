#pragma once
#include "../../app_game/include/app_game.h"
/* Mailbox: RPC task writes commands, only game loop mutates the model. */
int plant_bridge_start(void);
void plant_bridge_stop(void);
void plant_bridge_tick(app_game_handle_t game);
