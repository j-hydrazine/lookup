#pragma once
static void draw_canopy_touch_prompt(const app_game_snapshot_t *state)
{
    if(state->scene_mode!=2 || state->scene_ms<APP_GAME_CANOPY_READY_MS || state->canopy_touched || state->immersive)return;
    const Color ink={24,40,59,255};
    const int scale=4,left=350-label_touch_me.width*scale/2;
    for(uint32_t i=0;i<label_touch_me.count;++i){
        const intro_run_t *run=&label_touch_me.runs[i];
        DrawRectangle(left+run->x*scale,128+run->y*scale,run->width*scale,scale,ink);
    }
    DrawLineEx((Vector2){340,190},(Vector2){250,190},4,ink);
    DrawLineEx((Vector2){260,180},(Vector2){250,190},4,ink);
    DrawLineEx((Vector2){250,190},(Vector2){260,200},4,ink);
}
/* Match renderer/canopy-guidance.js: centered 72px pixel text in midnight blue. */
static void draw_canopy_look_up(int32_t elapsed_ms)
{
    const float alpha=fmaxf(0,fminf(1,(elapsed_ms-800)/400.0f))*
                      fmaxf(0,fminf(1,(8200-elapsed_ms)/800.0f));
    if(alpha<=0)return;
    const Color ink={24,40,59,(uint8_t)(255*alpha)};
    DrawLineEx((Vector2){240,190},(Vector2){240,166},4,ink);
    DrawLineEx((Vector2){230,176},(Vector2){240,166},4,ink);
    DrawLineEx((Vector2){240,166},(Vector2){250,176},4,ink);
    const int scale=6,left=(480-label_look_up.width*scale)/2;
    for(uint32_t i=0;i<label_look_up.count;++i){
        const intro_run_t *run=&label_look_up.runs[i];
        DrawRectangle(left+run->x*scale,204+run->y*scale,run->width*scale,scale,ink);
    }
}
