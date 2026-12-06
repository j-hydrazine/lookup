#include <assert.h>
#include <math.h>
#include <stdint.h>
#include "../components/app_game/include/app_game.h"
#include "../components/app_game_runtime/private/canopy_motion.h"
int main(void){
 for(int t=100;t<=7000;t+=100)
  assert(fabsf(canopy_extension(t)-canopy_extension(t-100)-9.1f)<.001f);
 assert(canopy_extension(-600)==0 && canopy_extension(8000)==637);
 assert(bird_controls_opacity(3400)==1 && bird_controls_opacity(4100)==.5f && bird_controls_opacity(4800)==0);
 app_game_handle_t g=0;const app_game_config_t c={480,480};assert(app_game_create(&c,&g)==APP_GAME_OK);
 app_game_canopy(g,42,2,100,2);for(int i=0;i<30;i++)app_game_update(g);
 int32_t before=app_game_read(g).scene_ms;
 app_game_canopy(g,42,2,400,2);assert(app_game_read(g).scene_ms==before);
 app_game_canopy(g,42,2,1800,2);assert(app_game_read(g).scene_ms==before);
 app_game_canopy(g,42,3,0,2);assert(app_game_read(g).scene_return_from_ms==before && app_game_read(g).scene_ms==0);
 app_game_canopy(g,43,2,250,2);assert(app_game_read(g).scene_ms==250);
 app_game_destroy(&g);
}
