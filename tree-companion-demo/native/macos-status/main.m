#import <AppKit/AppKit.h>
#import <CoreAudio/CoreAudio.h>
#import <CoreGraphics/CoreGraphics.h>
#include <signal.h>
#include <math.h>

static volatile sig_atomic_t running = 1;
static void stop(int sig) { (void)sig; running = 0; }
static OSStatus readProperty(AudioObjectID object, AudioObjectPropertySelector selector, void *value, UInt32 *size) {
    AudioObjectPropertyAddress address = {selector, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain};
    return AudioObjectGetPropertyData(object, &address, 0, NULL, size, value);
}
static id audioFlag(AudioObjectID object, AudioObjectPropertySelector selector, NSMutableArray *errors) {
    UInt32 value = 0, size = sizeof(value);
    OSStatus status = readProperty(object, selector, &value, &size);
    if (status != noErr) { [errors addObject:@{ @"object":@(object), @"property":@(selector), @"status":@(status) }]; return NSNull.null; }
    return @(value != 0);
}
static NSDictionary *snapshot(void) {
    NSRunningApplication *front = NSWorkspace.sharedWorkspace.frontmostApplication;
    id foreground = front ? @{ @"bundleId":front.bundleIdentifier ?: @"", @"name":front.localizedName ?: @"", @"pid":@(front.processIdentifier) } : NSNull.null;
    NSMutableArray *errors = [NSMutableArray array], *processes = [NSMutableArray array];
    AudioObjectPropertyAddress address = {kAudioHardwarePropertyProcessObjectList, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain};
    UInt32 bytes = 0;
    OSStatus result = AudioObjectGetPropertyDataSize(kAudioObjectSystemObject, &address, 0, NULL, &bytes);
    BOOL anyInput = NO, anyOutput = NO, knownInput = YES, knownOutput = YES;
    if (result == noErr && bytes <= 1024 * 1024) {
        AudioObjectID *objects = bytes ? malloc(bytes) : NULL;
        if (bytes && !objects) result = memFullErr;
        else if (bytes) result = AudioObjectGetPropertyData(kAudioObjectSystemObject, &address, 0, NULL, &bytes, objects);
        if (result == noErr) for (UInt32 i = 0; i < bytes / sizeof(AudioObjectID); ++i) {
            id input = audioFlag(objects[i], kAudioProcessPropertyIsRunningInput, errors);
            id output = audioFlag(objects[i], kAudioProcessPropertyIsRunningOutput, errors);
            if (input == NSNull.null) knownInput = NO; else anyInput |= [input boolValue];
            if (output == NSNull.null) knownOutput = NO; else anyOutput |= [output boolValue];
            if ((input == NSNull.null || ![input boolValue]) && (output == NSNull.null || ![output boolValue])) continue;
            pid_t pid = 0; UInt32 size = sizeof(pid);
            readProperty(objects[i], kAudioProcessPropertyPID, &pid, &size);
            CFStringRef bundle = NULL; size = sizeof(bundle);
            readProperty(objects[i], kAudioProcessPropertyBundleID, &bundle, &size);
            NSRunningApplication *app = [NSRunningApplication runningApplicationWithProcessIdentifier:pid];
            NSString *bundleID = bundle ? (__bridge NSString *)bundle : app.bundleIdentifier ?: @"";
            [processes addObject:@{ @"pid":@(pid), @"bundleId":bundleID, @"name":app.localizedName ?: bundleID, @"inputActive":input, @"outputActive":output }];
            if (bundle) CFRelease(bundle);
        }
        free(objects);
    } else if (result == noErr) result = kAudioHardwareUnspecifiedError;
    if (result != noErr) { knownInput = knownOutput = NO; [errors addObject:@{ @"status":@(result), @"stage":@"process-list" }]; }
    double idle = CGEventSourceSecondsSinceLastEventType(kCGEventSourceStateCombinedSessionState, kCGAnyInputEventType);
    return @{ @"schema":@1, @"sampledAt":@((long long)(NSDate.date.timeIntervalSince1970 * 1000)),
              @"foreground":foreground, @"idleSeconds":isfinite(idle) ? @(floor(idle)) : NSNull.null,
              @"audioInputActive":anyInput ? @YES : knownInput ? @NO : NSNull.null,
              @"audioOutputActive":anyOutput ? @YES : knownOutput ? @NO : NSNull.null,
              @"audioProcesses":processes, @"errors":errors };
}
int main(int argc, const char *argv[]) {
    signal(SIGTERM, stop); signal(SIGINT, stop);
    BOOL watch = argc > 1 && strcmp(argv[1], "--watch") == 0;
    do { @autoreleasepool {
        NSError *error = nil;
        NSData *data = [NSJSONSerialization dataWithJSONObject:snapshot() options:NSJSONWritingSortedKeys error:&error];
        if (!data) { fprintf(stderr, "status JSON failed\n"); return 1; }
        fwrite(data.bytes, 1, data.length, stdout); fputc('\n', stdout); fflush(stdout);
        if (watch) [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:1]];
    }} while (watch && running);
    return 0;
}
