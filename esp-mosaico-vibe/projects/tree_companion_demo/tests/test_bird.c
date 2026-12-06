#include <assert.h>
#include "../components/app_game/include/app_game.h"
int main(void) {
 app_game_handle_t g=0;const app_game_config_t c={480,480};assert(app_game_create(&c,&g)==APP_GAME_OK);
 app_game_new_tree(g,42,1);
 app_game_bird(g,7,4700,0);assert(app_game_read(g).bird_id==0);
 app_game_sync(g,1,6,true,0,0);
 app_game_bird(g,7,4700,0);assert(app_game_read(g).bird_id==7);
 app_game_bird_presented(g,7);assert(!app_game_read(g).bird_landed);
 app_game_bird(g,7,5400,0);assert(!app_game_read(g).bird_landed);
 app_game_bird_presented(g,6);assert(!app_game_read(g).bird_landed);
 app_game_bird_presented(g,7);assert(app_game_read(g).bird_landed);
 app_game_bird(g,7,5000,0);assert(app_game_read(g).bird_ms==5400);
 app_game_bird(g,8,0,1);assert(!app_game_read(g).bird_landed);
 app_game_set_pointer(g,130,445,true);assert(app_game_read(g).event_id==0);
 app_game_bird(g,0,0,0);assert(app_game_read(g).bird_id==0);
 app_game_bird(g,8,6000,0);app_game_new_tree(g,43,1);assert(!app_game_read(g).bird_id);
 app_game_destroy(&g);
}
