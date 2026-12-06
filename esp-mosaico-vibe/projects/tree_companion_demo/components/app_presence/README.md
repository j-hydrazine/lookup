# app_presence

Local, opt-in face-presence sampling for the left-slot Mosaico camera. No image
leaves this component; the desktop receives only counts and capture diagnostics.
This detects a face in a central region, not identity, gaze, attention or fatigue.

## Dependencies and build

Requires `mosaico_module_camera`, `human_face_detect ==0.5.0`, Iris RPC and ESP-IDF.
Run `python3 tools/prepare-presence-deps.py` before the first build, from the project.
This creates ignored project-local copies of the camera/BSP/module-manager components.
The reproducible adapter shares the game's existing I2C buses and excludes unused
BSP audio/sensor/storage sources; game audio stays on esp_codec_dev 2.x. Original
submodules and managed components are not hand-edited. The camera component's
existing build hook applies its required DVP driver patch to the pinned SDK.
USB Serial/JTAG is disabled because its pins conflict with this camera configuration.


The local camera adapter owns GPIO48 (PWDN). It sets low/awake before sensor
initialization, disables the sleep override, and passes `GPIO_NUM_NC` to the
generic sensor driver's PWDN field. This follows Espressif's
[Mosaico ESP-VISION camera lifecycle](https://github.com/espressif/esp-vision/blob/master/boards/ESP32_S31_MOSAICO/camera.c).
Waking only after register initialization is insufficient in the observed setup.

## Lifecycle, ownership and threading

Call `app_presence_start()` after Iris is running. It registers `0x2401/1`, starts
one 16 KiB priority-3 worker and leaves the camera off. RPC only updates a protected
mailbox. The worker exclusively owns camera, model and PSRAM conversion buffers.
The LCD task may call `app_presence_read()`; it copies the small snapshot under a
spinlock and never waits on camera or inference. Startup/RPC allocation failures
roll back registration. Shutdown unregisters RPC and waits at most 4 seconds;
timeout retains live resources, never frees memory still used by DMA. A failed
camera deletion retains resources and retries. Module unplug causes unknown/error.

RPC payload is exactly four ASCII bytes: `p1 1` enables/renews an 8-second lease,
`p1 0` stops, `p1 ?` reads without renewal. The desktop renews at about 1 Hz.
Loss of the desktop heartbeat stops sampling and releases the camera/model.
The screen indicates CAM/HERE/LOOKING/CAM CHECK while the worker is requested.

Capture uses two UYVY buffers, an 800 ms discovery timeout and 1000 ms frame
timeout. It drains queued frames, converts/rotates to 240×320 BGR888 and returns
the camera frame before synchronous inference. A second reusable BGR buffer tests
quarter-turn alternatives if the preferred orientation finds no central face; one
source frame still increments the sequence exactly once. The last successful
orientation is tried first. Sampling aims for 1 Hz; slow
inference naturally reduces this rate. No PPA operation is shared with rendering.

## Snapshot contract

- `session`: random uint32 service instance; `sequence`/RPC `frameSeq`: monotonically
  increasing processed-frame counter within that instance, including poor-quality frames.
- `age_ms`/`sampleAgeMs`: ms since last processed frame, UINT32_MAX before any;
  `inference_ms`/`inferenceMs`: model/quality stage duration in ms.
- `width`, `height`: camera source dimensions in pixels, not inference dimensions.
- `faces`: central-region faces with score >=0.5; `score_permille`/`score`: max score,
  0–1000; `mean_luma`/`luma`: 0–255 mean source luminance.
- `health`: 0 off, 1 starting, 2 ready, 3 no camera, 4 frame error, 5 dark/overexposed,
  6 flat image, 7 repeated frame, 8 model allocation error, 9 stopping.
- `rotationDeg`: last preferred CCW image orientation, 0/90/180/270; only meaningful
  alongside fresh face detections.
- `enabled`: current request AND valid lease; `error`: esp_err_t, 0 for success.

Poor-quality/error frames clear face counts; desktop must not treat them as
absence. Desktop filtering additionally checks frame sequence, age and computer
input to reject stale data and smooth temporary missed detections. The camera
must face the user with suitable lighting; people behind the user and
non-quarter-turn tilt remain limitations of this initial fixed-region detector.
