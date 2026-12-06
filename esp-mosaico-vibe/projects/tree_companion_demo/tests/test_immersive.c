#include <assert.h>
#include "../components/app_game/include/app_game.h"
static void ticks(app_game_handle_t g,int n){while(n--)app_game_update(g);}
static void tap(app_game_handle_t g,int x,int y){app_game_set_pointer(g,x,y,true);app_game_set_pointer(g,x,y,false);}
int main(void){
 app_game_handle_t g=0;const app_game_config_t c={480,480};assert(app_game_create(&c,&g)==APP_GAME_OK);
 app_game_canopy(g,42,2,12000,2);tap(g,133,444);assert(!app_game_read(g).immersive);
 tap(g,240,200);tap(g,240,200);tap(g,240,200);tap(g,133,444);assert(!app_game_read(g).immersive);
 ticks(g,180);app_game_snapshot_t s=app_game_read(g);assert(app_game_can_immerse(&s));
 ticks(g,1800);assert(app_game_read(g).scene_mode==2); // no one-minute timeout while waiting
 tap(g,133,444);s=app_game_read(g);assert(s.immersive&&!app_game_can_immerse(&s));
 ticks(g,30);const int32_t elapsed=app_game_read(g).immersive_ms;tap(g,133,444);assert(app_game_read(g).immersive_ms==elapsed);
 const uint32_t id=app_game_read(g).canopy_play_id;tap(g,240,200);assert(app_game_read(g).canopy_play_id==id);
 ticks(g,880);assert(app_game_read(g).scene_mode==0);
 app_game_canopy(g,43,2,12000,2);s=app_game_read(g);assert(!s.immersive&&!app_game_can_immerse(&s));
 tap(g,347,444);assert(app_game_read(g).scene_mode==0);app_game_destroy(&g);
}
