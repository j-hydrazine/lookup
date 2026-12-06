#include <assert.h>
#include "../components/app_game/include/app_game.h"
#include "../components/app_game_runtime/private/screen_rotation.h"
static void tap(app_game_handle_t game,int x,int y){for(int i=0;i<17;i++)app_game_update(game);app_game_set_pointer(game,x,y,true);app_game_set_pointer(game,x,y,false);}
int main(void){
 app_game_handle_t game=0;const app_game_config_t cfg={480,480};assert(app_game_create(&cfg,&game)==APP_GAME_OK);
 app_game_intro(game,APP_INTRO_SPLASH,1);
 tap(game,240,382);assert(app_game_read(game).intro_step==APP_INTRO_HELLO);
 tap(game,240,382);assert(app_game_read(game).intro_step==APP_INTRO_CHOOSE);
 tap(game,424,220);assert(app_game_read(game).tree_choice==2);
 tap(game,424,220);assert(app_game_read(game).tree_choice==2);
 tap(game,54,220);assert(app_game_read(game).tree_choice==1);
 tap(game,54,220);assert(app_game_read(game).tree_choice==0);
 app_game_canopy(game,1,2,1000,0);assert(app_game_read(game).scene_mode==0);
 tap(game,240,405);assert(app_game_read(game).intro_step==APP_INTRO_DONE);
 tap(game,130,445);tap(game,340,445);tap(game,130,445);
 assert(app_game_read(game).growth==6);
 tap(game,340,445);assert(!app_game_read(game).visible&&app_game_read(game).scene_mode==0);
 app_game_sync(game,40,12,false,2,0);
 app_game_intro(game,APP_INTRO_CHOOSE,2);
 assert(!app_game_accept_session(game,0));
 app_game_new_tree(game,12345,2);
 app_game_snapshot_t fresh=app_game_read(game);
 assert(fresh.growth==0&&fresh.visible&&!fresh.online&&fresh.scene_mode==0&&fresh.effect==0);
 assert(fresh.tree_choice==2&&fresh.plant_session==12345&&fresh.event_id==0);
 assert(!app_game_accept_session(game,0)&&!app_game_accept_session(game,12344));
 assert(app_game_accept_session(game,12345));
 app_game_sync(game,41,1,true,1,0);assert(app_game_read(game).growth==1);
 app_game_new_tree(game,67890,0);
 assert(app_game_read(game).growth==0&&!app_game_accept_session(game,12345));
 app_game_destroy(&game);
 uint16_t pixels[16]={0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15};tree_rotate_clockwise(pixels,4,4);
 const uint16_t expected[16]={12,8,4,0,13,9,5,1,14,10,6,2,15,11,7,3};
 for(int i=0;i<16;i++)assert(pixels[i]==expected[i]);
 for(int x=0;x<480;x+=17)for(int y=0;y<480;y+=17){int32_t px=479-y,py=x;tree_touch_unrotate(&px,&py,480);assert(px==x&&py==y);}
 return 0;
}
