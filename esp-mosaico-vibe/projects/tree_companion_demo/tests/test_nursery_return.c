#include <assert.h>
#include "../components/app_game/include/app_game.h"
static void tap(app_game_handle_t g,int x,int y){app_game_set_pointer(g,x,y,true);app_game_set_pointer(g,x,y,false);}
static void ticks(app_game_handle_t g,int n){while(n--)app_game_update(g);}
int main(void){
 app_game_handle_t g=0;const app_game_config_t c={480,480};assert(app_game_create(&c,&g)==APP_GAME_OK);
 app_game_new_tree(g,42,1);
 app_game_sync(g,1,0,true,0,0);
 tap(g,240,230);ticks(g,2);tap(g,240,230);assert(app_game_read(g).event_id==0);
 app_game_canopy(g,1,2,0,0);assert(app_game_read(g).scene_mode==0);
 app_game_new_tree(g,42,1);
 tap(g,130,445);assert(app_game_read(g).growth==2&&app_game_read(g).effect==1);
 tap(g,350,445);assert(app_game_read(g).growth==2); /* Do not skip an animation. */
 ticks(g,APP_GAME_CARE_TICKS-1);tap(g,350,445);assert(app_game_read(g).growth==2);
 ticks(g,1);
 tap(g,350,445);assert(app_game_read(g).growth==4&&app_game_read(g).effect==3);
 ticks(g,APP_GAME_CARE_TICKS);tap(g,130,445);assert(app_game_read(g).growth==6);
 app_game_snapshot_t pending=app_game_read(g);assert(app_game_nursery(&pending));
 ticks(g,APP_GAME_CARE_TICKS);
 app_game_snapshot_t s=app_game_read(g);assert(!app_game_nursery(&s));
 app_game_sync(g,1,6,true,0,0);tap(g,130,445);assert(app_game_read(g).action==APP_GAME_ACTION_REST);
 app_game_sync(g,2,6,true,0,1);tap(g,350,445);assert(app_game_read(g).action==1);
 app_game_new_tree(g,43,0);app_game_sync(g,3,6,true,0,0);
 tap(g,240,230);ticks(g,2);tap(g,240,230);
 assert(app_game_read(g).event_id==1&&app_game_read(g).action==1);
 app_game_sync(g,4,6,false,0,1); /* The tree has left the small screen. */
 tap(g,240,230);ticks(g,2);app_game_sync(g,4,6,false,0,1); /* Heartbeat between taps. */
 tap(g,240,230);assert(app_game_read(g).event_id==2&&app_game_read(g).action==1);
 app_game_sync(g,5,6,false,0,2);tap(g,240,230);ticks(g,12);
 assert(app_game_read(g).event_id==2&&app_game_read(g).growth==6);
 app_game_sync(g,6,6,true,0,2);assert(app_game_read(g).visible);
 app_game_new_tree(g,44,1);app_game_sync(g,7,6,true,0,0);ticks(g,151);
 tap(g,350,445);assert(!app_game_read(g).visible && app_game_read(g).scene_mode==0);
 tap(g,240,230);ticks(g,2);tap(g,240,230);assert(app_game_read(g).visible);
 app_game_destroy(&g);
}
