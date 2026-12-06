#include <stdio.h>
#include <string.h>
#include "private/plant_bridge.h"
#ifdef ESP_PLATFORM
#include "esp_iris.h"
#include "app_motion.h"
#include "freertos/FreeRTOS.h"
#include "freertos/portmacro.h"

typedef struct {
    unsigned revision, growth, visible, effect, ack;
    unsigned plant_session;
    unsigned scene_id, scene_mode, scene_edge;
    unsigned ambient_kind, ambient_ms, ambient_manual;
    unsigned bird_id,bird_edge;
    unsigned canopy_play_id, immersive;
    long canopy_shake_ms,apple_ms;
    long bird_ms;
    long scene_ms;
    bool pending;
} bridge_command_t;

typedef struct {
    bridge_command_t command;
    app_game_snapshot_t snapshot;
} bridge_mailbox_t;

/* One registered bridge for this application's single game module. */
static bridge_mailbox_t s_mailbox;
static portMUX_TYPE s_lock = portMUX_INITIALIZER_UNLOCKED;

static esp_err_t exchange(const esp_iris_rpc_request_t *request,
                          uint8_t *response, size_t capacity,
                          size_t *size, void *context)
{
    (void)context;
    /* Bounded 256-byte RPC parser scratch, including all v7 decimal fields. */
    char payload[256];
    unsigned revision, growth, visible, effect, ack;
    unsigned scene_id = 0, scene_mode = 0, scene_edge = 0;
    long scene_ms = 0;
    unsigned ambient_kind = 0, ambient_ms = 0, ambient_manual = 0, plant_session = 0;
    if (request->payload_size >= sizeof(payload)) {
        return ESP_ERR_INVALID_SIZE;
    }
    memcpy(payload, request->payload, request->payload_size);
    payload[request->payload_size] = '\0';
    unsigned bird_id=0,bird_edge=0;long bird_ms=0;
    unsigned canopy_play_id=0,immersive=0;long canopy_shake_ms=0,apple_ms=APP_GAME_NO_APPLE;
    const bool v7 = strncmp(payload,"v7 ",3)==0;
    const bool v6 = strncmp(payload,"v6 ",3)==0;
    const bool v5 = strncmp(payload,"v5 ",3)==0;
    const bool v4 = strncmp(payload, "v4 ", 3) == 0;
    const bool v3 = strncmp(payload, "v3 ", 3) == 0;
    const bool v2 = strncmp(payload, "v2 ", 3) == 0;
    const int fields = v7 ? sscanf(payload,"v7 %u %u %u %u %u %u %u %ld %u %u %u %u %u %u %ld %u %u %ld %ld %u",
        &revision,&growth,&visible,&effect,&ack,&scene_id,&scene_mode,&scene_ms,&scene_edge,
        &ambient_kind,&ambient_ms,&ambient_manual,&plant_session,&bird_id,&bird_ms,&bird_edge,&canopy_play_id,&canopy_shake_ms,&apple_ms,&immersive) : v6 ? sscanf(payload,"v6 %u %u %u %u %u %u %u %ld %u %u %u %u %u %u %ld %u %u %ld %ld",
        &revision,&growth,&visible,&effect,&ack,&scene_id,&scene_mode,&scene_ms,&scene_edge,
        &ambient_kind,&ambient_ms,&ambient_manual,&plant_session,&bird_id,&bird_ms,&bird_edge,&canopy_play_id,&canopy_shake_ms,&apple_ms) : v5 ? sscanf(payload,"v5 %u %u %u %u %u %u %u %ld %u %u %u %u %u %u %ld %u",
        &revision,&growth,&visible,&effect,&ack,&scene_id,&scene_mode,&scene_ms,&scene_edge,
        &ambient_kind,&ambient_ms,&ambient_manual,&plant_session,&bird_id,&bird_ms,&bird_edge) : v4 ? sscanf(payload, "v4 %u %u %u %u %u %u %u %ld %u %u %u %u %u",
                                  &revision, &growth, &visible, &effect, &ack,
                                  &scene_id, &scene_mode, &scene_ms, &scene_edge,
                                  &ambient_kind, &ambient_ms, &ambient_manual, &plant_session) : v3 ? sscanf(payload, "v3 %u %u %u %u %u %u %u %ld %u %u %u %u",
                                  &revision, &growth, &visible, &effect, &ack,
                                  &scene_id, &scene_mode, &scene_ms, &scene_edge,
                                  &ambient_kind, &ambient_ms, &ambient_manual) : v2 ? sscanf(payload, "v2 %u %u %u %u %u %u %u %ld %u",
                                  &revision, &growth, &visible, &effect, &ack,
                                  &scene_id, &scene_mode, &scene_ms, &scene_edge) :
                       sscanf(payload, "v1 %u %u %u %u %u", &revision, &growth, &visible, &effect, &ack);
    if (fields != (v7 ? 20 : v6 ? 19 : v5 ? 16 : v4 ? 13 : v3 ? 12 : v2 ? 9 : 5) || immersive>1 || canopy_shake_ms<0 || canopy_shake_ms>3600000 ||
            (apple_ms!=APP_GAME_NO_APPLE&&(apple_ms< -5000||apple_ms>3600000)) || ambient_kind > 6 || ambient_ms > 3600000 || ambient_manual > 1 || growth > 12 || visible > 1 || effect > 3 ||
            scene_mode > 3 || scene_edge > 2 || scene_ms < -5000 || scene_ms > 3600000 || bird_edge>2 || bird_ms< -5000 || bird_ms>3600000) {
        return ESP_ERR_INVALID_ARG;
    }
    taskENTER_CRITICAL(&s_lock);
    s_mailbox.command.plant_session = plant_session;
    s_mailbox.command.revision = revision;
    s_mailbox.command.growth = growth;
    s_mailbox.command.visible = visible;
    s_mailbox.command.effect = effect;
    s_mailbox.command.ack = ack;
    s_mailbox.command.scene_id = scene_id;
    s_mailbox.command.scene_mode = scene_mode;
    s_mailbox.command.scene_ms = scene_ms;
    s_mailbox.command.scene_edge = scene_edge;
    s_mailbox.command.ambient_kind = ambient_kind;
    s_mailbox.command.ambient_ms = ambient_ms;
    s_mailbox.command.ambient_manual = ambient_manual;
    s_mailbox.command.bird_id=bird_id;s_mailbox.command.bird_ms=bird_ms;s_mailbox.command.bird_edge=bird_edge;
    s_mailbox.command.canopy_play_id=canopy_play_id;s_mailbox.command.canopy_shake_ms=canopy_shake_ms;s_mailbox.command.apple_ms=apple_ms;
    s_mailbox.command.immersive=immersive;
    s_mailbox.command.pending = true;
    const app_game_snapshot_t state = s_mailbox.snapshot;
    taskEXIT_CRITICAL(&s_lock);
    const int count = snprintf((char *)response, capacity,
                               "{\"schema\":1,\"event\":%lu,\"action\":%u,\"growth\":%u,"
                               "\"visible\":%u,\"revision\":%lu,\"canopy\":2,\"ambient\":1,\"gestures\":3,\"presence\":2,"
                               "\"scene_id\":%lu,\"scene_mode\":%u,\"scene_ms\":%ld,"
                               "\"session_sync\":1,\"plant_session\":%lu,\"tree_choice\":%u,\"intro_step\":%u,\"bird\":1,\"bird_id\":%lu,\"bird_ms\":%ld,\"bird_landed\":%u,\"canopy_play\":1,\"canopy_play_id\":%lu,\"apple_ms\":%ld,\"immersive_rest\":1,\"immersive\":%u,\"rest_ready\":%u}",
                               (unsigned long)state.event_id, state.action, state.growth,
                               state.visible, (unsigned long)state.revision,
                               (unsigned long)state.scene_id, state.scene_mode, (long)state.scene_ms,
                               (unsigned long)state.plant_session, state.tree_choice, state.intro_step,(unsigned long)state.bird_id,(long)state.bird_ms,state.bird_landed,(unsigned long)state.canopy_play_id,(long)state.apple_ms,state.immersive,app_game_can_immerse(&state));
    if (count < 0 || (size_t)count >= capacity) {
        return ESP_ERR_INVALID_SIZE;
    }
    *size = (size_t)count;
    return ESP_OK;
}

/* Read-only diagnostics: no host snapshot or action is applied. */
static esp_err_t read_intro(const esp_iris_rpc_request_t *request,
                            uint8_t *response, size_t capacity, size_t *size, void *context)
{
    (void)request; (void)context;
    taskENTER_CRITICAL(&s_lock);
    const app_game_snapshot_t state = s_mailbox.snapshot;
    taskEXIT_CRITICAL(&s_lock);
    const int count = snprintf((char *)response, capacity,
        "{\"intro_step\":%u,\"tree_choice\":%u,\"rotation\":90,\"scene_mode\":%u,\"growth\":%u,\"plant_session\":%lu,\"care_kind\":%u,\"can_travel\":%s,\"bird_id\":%lu,\"bird_ms\":%ld,\"bird_landed\":%u,\"reset_available\":%s,\"reset_confirm\":%s}",
        state.intro_step, state.tree_choice, state.scene_mode, state.growth, (unsigned long)state.plant_session, state.care_kind, state.tree_choice==1&&app_game_nursery(&state)?"false":"true",(unsigned long)state.bird_id,(long)state.bird_ms,state.bird_landed,
        app_game_can_reset(&state)?"true":"false",state.reset_confirm?"true":"false");
    if (count < 0 || (size_t)count >= capacity) return ESP_ERR_INVALID_SIZE;
    *size = (size_t)count;
    return ESP_OK;
}

int plant_bridge_start(void)
{
    memset(&s_mailbox, 0, sizeof(s_mailbox));
    if (app_motion_start() != ESP_OK) {
        return -1;
    }
    if (esp_iris_rpc_register(0x2400, 1, exchange, NULL) != ESP_OK) {
        (void)app_motion_stop();
        return -1;
    }
    if (esp_iris_rpc_register(0x2400, 2, read_intro, NULL) != ESP_OK) {
        (void)esp_iris_rpc_unregister(0x2400, 1);
        app_motion_stop();
        return -1;
    }
    return 0;
}

void plant_bridge_stop(void)
{
    (void)esp_iris_rpc_unregister(0x2400, 1);
    (void)esp_iris_rpc_unregister(0x2400, 2);
    (void)app_motion_stop();
}

void plant_bridge_tick(app_game_handle_t game)
{
    taskENTER_CRITICAL(&s_lock);
    bridge_command_t command = s_mailbox.command;
    s_mailbox.command.pending = false;
    taskEXIT_CRITICAL(&s_lock);
    if (command.pending && app_game_accept_session(game, command.plant_session)) {
        app_game_sync(game, command.revision, command.growth,
                      command.visible, command.effect, command.ack);
        app_game_canopy(game, command.scene_id, command.scene_mode,
                        (int32_t)command.scene_ms, command.scene_edge);
        app_game_ambient(game, command.ambient_kind, command.ambient_ms, command.ambient_manual);
        app_game_bird(game,command.bird_id,(int32_t)command.bird_ms,command.bird_edge);
        app_game_canopy_play(game,command.canopy_play_id,(int32_t)command.canopy_shake_ms,(int32_t)command.apple_ms);
        app_game_immersive(game,command.immersive);
    }
    const app_game_snapshot_t snapshot = app_game_read(game);
    taskENTER_CRITICAL(&s_lock);
    s_mailbox.snapshot = snapshot;
    taskEXIT_CRITICAL(&s_lock);
}
#else
int plant_bridge_start(void)
{
    return 0;
}
void plant_bridge_stop(void) {}
void plant_bridge_tick(app_game_handle_t game)
{
    (void)game;
}
#endif
