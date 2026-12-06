# PIR activity service

Owns one Interaction-module lease, its AS312 input GPIO and an idle-low LED output.
Uses the official module manager to validate board type 0x16 and the BSP's
left/right mapping (PIR GPIO 4/5, WS2812 GPIO 15/38). At startup and after module
reconnection, clears all six LEDs using the official LED strip driver. The slot
and RMT output remain owned while PIR sampling is off, preventing an undriven
data line. Does not start camera, audio, touch or IR transmission, and does not
cycle the shared LCD/external power rail. BSP compatibility copies are prepared
by `tools/prepare-presence-deps.py`.

Call `app_motion_start()` once during runtime startup, `app_motion_read()` for a
thread-safe value snapshot, and `app_motion_stop()` during shutdown. The sole
worker owns discovery snapshots, GPIO, LED driver and lease cleanup. RPC and rendering only
access the locked state. Start failure rolls back registration/task allocation;
stop timeout retains resources until the worker can finish. The shared module
manager is left running after releasing our lease.

RPC 0x2401/1 accepts exactly `m1 1` (renew an eight-second opt-in lease), `m1 0`
(stop sampling) or `m1 ?` (read only). Disabling/expiring sampling clears its ages
and slot while retaining the module to keep LEDs off. Old camera commands are rejected. Sampling runs at
10 Hz, separate from desktop polling. A conservative 15-second application
warmup guard applies on each module acquisition. Health values: off 0, starting
1, ready 2, missing module 3, error 4, warming up 5, stopping 6.

Responses identify `source: pir`, a per-boot session, sample sequence and age,
current motion level, rising-edge event count, last motion age, slot and error.
Sample age/event age UINT32_MAX means none observed. Invalid/missing hardware
never produces fresh samples. Absence of motion is **not** absence of a person;
static presence must remain unknown. Closing the desktop expires the sampling lease.
`ledsOff` reports successful transmission of a black frame to the owned module;
it is not optical feedback. Initialization failures report an error and retry
only after cleanup succeeds. Missing modules while sampling is disabled stay off.

Host regression: `python tests/test_motion_leds.py` compiles the actual worker
against fake GPIO/module/RMT interfaces. It checks boot-time clearing without
sampling, opt-in warmup and lease expiry, cleanup failure/retry, missing modules,
and disconnect/reconnect. On this Mac, use `SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX15.4.sdk
MACOSX_DEPLOYMENT_TARGET=15.0` to match the installed host linker. This does not
verify physical LED output; device installation and visual confirmation are required.
