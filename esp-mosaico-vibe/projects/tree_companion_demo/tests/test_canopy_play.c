#include <assert.h>
#include "../components/app_game/include/app_game.h"
static void ticks(app_game_handle_t g,int n){while(n--)app_game_update(g);}
static void tap(app_game_handle_t g,int x,int y){app_game_set_pointer(g,x,y,true);app_game_set_pointer(g,x,y,false);}
int main(void){
 app_game_handle_t g=0;const app_game_config_t c={480,480};assert(app_game_create(&c,&g)==APP_GAME_OK);
 app_game_canopy(g,1,2,APP_GAME_CANOPY_READY_MS-1,2);tap(g,240,200);assert(app_game_read(g).canopy_play_id==0);
 assert(!app_game_read(g).canopy_touched);
 ticks(g,1);tap(g,400,200);assert(app_game_read(g).canopy_play_id==0);
 tap(g,310,150);assert(app_game_read(g).canopy_taps==1&&app_game_read(g).canopy_touched);
 ticks(g,20);tap(g,240,200);tap(g,240,200);
 assert(app_game_read(g).canopy_taps==3&&app_game_read(g).apple_ms== -600);
 const uint32_t id=app_game_read(g).canopy_play_id;tap(g,240,200);assert(app_game_read(g).canopy_play_id==id);
 assert(app_game_read(g).canopy_feedback_ms==650);
 ticks(g,3);assert(app_game_read(g).canopy_feedback_ms>0&&app_game_read(g).canopy_feedback_ms<650);
 tap(g,240,200);assert(app_game_read(g).canopy_feedback_ms==650&&app_game_read(g).canopy_play_id==id);
 ticks(g,30);const int ms=app_game_read(g).apple_ms;
 assert(app_game_read(g).canopy_feedback_ms==0);
 app_game_canopy_play(g,id,0,-600);assert(app_game_read(g).apple_ms==ms);
 app_game_canopy_play(g,id-1,0,-600);assert(app_game_read(g).apple_ms==ms);
 ticks(g,160);tap(g,240,200);assert(app_game_read(g).canopy_taps==1&&app_game_read(g).apple_ms==APP_GAME_NO_APPLE);
 // A heartbeat between pointer-down and pointer-up must not eat a tap.
 app_game_set_pointer(g,240,200,true);app_game_canopy(g,1,2,100,2);app_game_set_pointer(g,240,200,false);
 assert(app_game_read(g).canopy_taps==2);
 tap(g,340,445);assert(app_game_read(g).scene_mode==0&&app_game_read(g).canopy_play_id==0);
 app_game_canopy(g,2,2,12000,2);app_game_set_pointer(g,240,200,true);app_game_set_pointer(g,280,230,false);
 assert(!app_game_read(g).canopy_touched);
 assert(app_game_read(g).canopy_play_id==0);
 app_game_sync(g,1,9,true,0,0);tap(g,240,200);assert(app_game_read(g).action==APP_GAME_ACTION_CANOPY_TAP);
 assert(app_game_read(g).canopy_touched);
 assert(app_game_read(g).canopy_feedback_ms==650); // Respond before the host acknowledges.
 app_game_canopy_play(g,1,200,-400);ticks(g,151);assert(!app_game_read(g).online&&app_game_read(g).scene_mode==0);
 app_game_destroy(&g);
}
