/* Same angular bird and timing as renderer/rest-bird.js. */
#pragma once

enum { BIRD_HOME_MS = 3400, BIRD_PERCH_MS = 4700, BIRD_SETTLED_MS = 5400 };
static Vector2 bird_point(Vector2 point, float x, float y, float direction)
{
    return (Vector2){x + point.x * .9f * direction, y + point.y * .9f};
}
static void bird_polygon(const Vector2 *points, unsigned count, float x, float y, float direction, Color color)
{
    for (unsigned i=1;i+1<count;++i)
        DrawTriangle(bird_point(points[0],x,y,direction), bird_point(points[i],x,y,direction),
                     bird_point(points[i+1],x,y,direction),color);
}
static bool render_bird(const app_game_snapshot_t *state)
{
    if (!state->bird_id || state->bird_ms < BIRD_HOME_MS) return false;
    const bool perched = state->bird_ms >= BIRD_PERCH_MS;
    const float p = fminf(1,(state->bird_ms-BIRD_HOME_MS)/1300.0f);
    const float sx = state->bird_edge==0?510:state->bird_edge==1?-30:265;
    const float sy = state->bird_edge==2?-30:140;
    /* Original camphor's right twig; feet touch the art, not its bounding box. */
    const float ex = state->tree_choice==1?(state->growth>=12?340.75f:346.4375f):310;
    const float ey = state->tree_choice==1?138.04375f:202;
    const float x=sx+(ex-sx)*p, y=sy+(ey-sy)*p-sinf(p*3.14159265f)*32;
    const float direction=ex<sx?-1:1;
    const float flap=perched?4:sinf(state->bird_ms*.024f)*15;
    const Vector2 far[]={{-5,1},{-23,-6-flap},{-15,-11-flap*.5f},{5,-3}};
    const Vector2 body[]={{-15,5},{-4,-3},{8,-8},{17,-3},{15,7},{1,13},{-11,9},{-24,15},{-19,5}};
    const Vector2 belly[]={{-10,5},{10,6},{1,11}}, beak[]={{16,-2},{24,1},{16,4}};
    const Vector2 wing[]={{-5,3},{-20,-9+flap},{-10,-14+flap*.65f},{5,1}};
    bird_polygon(far,4,x,y,direction,(Color){180,196,123,255});
    bird_polygon(body,9,x,y,direction,(Color){113,134,78,255});
    bird_polygon(belly,3,x,y,direction,(Color){217,226,181,255});
    bird_polygon(beak,3,x,y,direction,(Color){115,81,57,255});
    const Vector2 eye=bird_point((Vector2){12,-2},x,y,direction);
    DrawRectangle((int)eye.x-1,(int)eye.y-1,3,3,(Color){53,65,44,255});
    bird_polygon(wing,4,x,y,direction,(Color){141,163,94,255});
    if(perched){
        const Vector2 a=bird_point((Vector2){0,12},x,y,direction),b=bird_point((Vector2){0,17},x,y,direction),c=bird_point((Vector2){5,17},x,y,direction);
        DrawLineEx(a,b,1.5f,(Color){115,81,57,255});DrawLineEx(b,c,1.5f,(Color){115,81,57,255});
    }
    return perched && state->bird_ms >= BIRD_SETTLED_MS;
}
