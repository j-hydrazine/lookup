# macOS status helper

AppKit foreground application, Core Audio process input/output stream activity,
and aggregate input idle time. Outputs one JSON line per second with `--watch`,
or one snapshot by default. No input event tap, audio tap, recording, window
titles, URLs, screenshots, microphone samples or camera access.

Build with `bash tools/build-macos-status.sh`. Requires macOS 14.2+ and local
Apple developer tools. Output-stream activity is not a measurement of sound.
Property failures become null plus an OSStatus diagnostic, never false silence.
Foreground absence is null. ActivityMonitor supervises this child and rejects
stale samples. SIGTERM/SIGINT stop its loop; there is no persistent service.
