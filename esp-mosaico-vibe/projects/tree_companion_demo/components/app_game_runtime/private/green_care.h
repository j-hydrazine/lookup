/* Care animation only; tree shapes come from the supplied camphor artwork. */
#pragma once
static void green_care(const app_game_snapshot_t *state)
{
    if(!state->care_kind)return;
    const float elapsed=(state->tick-state->care_tick)/30.0f;
    const float tail=APP_GAME_CARE_TAIL_TICKS/30.0f;
    const float age=elapsed<=tail?elapsed:tail+(elapsed-tail)*1.5f;
    const Color water={113,173,190,255},soil={121,86,56,255},sack={198,164,120,255},
                seam={137,103,71,255},label={238,224,196,255};
    if(state->care_kind==1){
        if(age<1.9f){
            DrawRectangle(100,112,31,23,water);DrawLineEx((Vector2){102,111},(Vector2){110,102},4,water);
            DrawLineEx((Vector2){110,102},(Vector2){126,109},4,water);
            DrawLineEx((Vector2){128,124},(Vector2){149,140},7,water);
            for(int i=0;i<12;i++){
                const float f=fmodf(age*.85f+i/12.0f,1);
                const float x=150+80*f+sinf(i*7.1f)*12*f,y=143+216*f;
                DrawLineEx((Vector2){x,y},(Vector2){x-2,y-7},3,water);
            }
        }
        if(age>.7f){float r=10+fmodf(age*.7f,1)*30;DrawLineEx((Vector2){225-r,369},(Vector2){225+r,369},2,water);}
    }else{
        if(age<1.8f){
            /* Gathered paper sack, folded rim and fertilizer-granule label. */
            DrawRectangle(320,246,24,7,seam);DrawRectangle(317,253,30,5,seam);
            DrawRectangle(312,258,40,34,seam);DrawRectangle(316,292,32,4,seam);
            DrawRectangle(323,247,18,4,sack);DrawRectangle(320,255,24,5,sack);
            DrawRectangle(315,260,34,30,sack);DrawRectangle(319,290,26,3,sack);
            DrawRectangle(321,265,22,18,label);
            DrawRectangle(326,269,4,4,soil);DrawRectangle(334,271,4,4,soil);
            DrawRectangle(329,277,4,3,soil);
            for(int i=0;i<10;i++){
                const float f=fmodf(age*.85f+i*.1f,1);
                DrawRectangle(314-(int)(82*f)+i%3*5,294+(int)(69*f),4+i%2,3+i%3,soil);
            }
        }
        if(age>1){
            const float opacity=fminf(1,fmaxf(0,(3-age)/.6f));
            const Color settled={(uint8_t)(250+(soil.r-250)*opacity),
                (uint8_t)(250+(soil.g-250)*opacity),(uint8_t)(250+(soil.b-250)*opacity),255};
            for(int i=0;i<7;i++)DrawRectangle(200+i*9,362+i%3*3,4+i%2,3,settled);
        }
    }
}
