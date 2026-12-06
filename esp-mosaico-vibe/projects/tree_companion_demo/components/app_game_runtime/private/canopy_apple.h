#pragma once
/* Same timings, silhouette and 480px coordinates as renderer/canopy-apple.js. */
static inline float canopy_hit_dip(const app_game_snapshot_t *state)
{
    const int t=state->apple_ms-APP_GAME_APPLE_IMPACT_MS;
    return state->scene_mode==2 && t>=0 && t<460 ? sinf(t*3.14159265f/460) : 0;
}
static Vector2 apple_vertex(float x,float y,float cx,float cy,float angle)
{
    return (Vector2){cx+x*cosf(angle)-y*sinf(angle),cy+x*sinf(angle)+y*cosf(angle)};
}
static void draw_canopy_apple(const app_game_snapshot_t *state)
{
    const int age=state->apple_ms;
    if(state->scene_mode!=2||age<APP_GAME_APPLE_START_MS||age>=APP_GAME_APPLE_END_MS)return;
    float x=259,y,angle=.12f;
    if(age<APP_GAME_APPLE_IMPACT_MS){const float t=(age-APP_GAME_APPLE_START_MS)/(float)(APP_GAME_APPLE_IMPACT_MS-APP_GAME_APPLE_START_MS);y=-14+234*t*t;}
    else if(age<APP_GAME_APPLE_BOUNCE_END_MS){const float t=(age-APP_GAME_APPLE_IMPACT_MS)/(float)(APP_GAME_APPLE_BOUNCE_END_MS-APP_GAME_APPLE_IMPACT_MS);x+=68*t;y=220-180*t+314*t*t;angle+=t*2.8f;}
    else {const float t=fminf(1,(age-APP_GAME_APPLE_BOUNCE_END_MS)/300.0f);x=327+10*t;y=354-8*sinf(t*3.14159265f);angle=2.92f+t*.5f;}
    const float alpha=1-fmaxf(0,(age-APP_GAME_APPLE_FADE_MS)/(float)(APP_GAME_APPLE_END_MS-APP_GAME_APPLE_FADE_MS));
    const Color red={(uint8_t)(250+(170-250)*alpha),(uint8_t)(249+(89-249)*alpha),(uint8_t)(242+(66-242)*alpha),255};
    const Color green={(uint8_t)(250+(189-250)*alpha),(uint8_t)(249+(207-249)*alpha),(uint8_t)(242+(107-242)*alpha),255};
    const Color brown={(uint8_t)(250+(115-250)*alpha),(uint8_t)(249+(81-249)*alpha),(uint8_t)(242+(57-242)*alpha),255};
    static const int8_t outline[][2]={{0,-6},{-4,-8},{-8,-6},{-10,-1},{-8,5},{-4,9},{0,8},{4,9},{8,5},{10,-1},{8,-6},{4,-8}};
    for(unsigned i=0;i<12;i++)DrawTriangle((Vector2){x,y},apple_vertex(outline[i][0],outline[i][1],x,y,angle),apple_vertex(outline[(i+1)%12][0],outline[(i+1)%12][1],x,y,angle),red);
    DrawLineEx(apple_vertex(0,-6,x,y,angle),apple_vertex(1,-12,x,y,angle),2,brown);
    DrawTriangle(apple_vertex(1,-10,x,y,angle),apple_vertex(6,-15,x,y,angle),apple_vertex(11,-14,x,y,angle),green);
    DrawTriangle(apple_vertex(1,-10,x,y,angle),apple_vertex(11,-14,x,y,angle),apple_vertex(7,-10,x,y,angle),green);
}
