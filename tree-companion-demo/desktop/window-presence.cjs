// Native window lifetime is independent of where the plant currently lives.
function overlayOptions(work, webPreferences, platform = process.platform) {
  return {
    ...work,
    ...(platform === 'darwin' ? { type: 'panel' } : {}),
    frame: false, transparent: true, backgroundColor: '#00000000',
    hasShadow: false, resizable: false, movable: false,
    alwaysOnTop: true, focusable: false, skipTaskbar: true,
    fullscreenable: false, minimizable: false, maximizable: false,
    hiddenInMissionControl: true, show: false,
    webPreferences: { ...webPreferences, backgroundThrottling: false }
  };
}

function configureOverlay(win) {
  win.setIgnoreMouseEvents(true, { forward: true });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setAlwaysOnTop(true, 'floating');
}

function revealOverlay(win) {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.setAlwaysOnTop(true, 'floating');
  // Never focus the transparent window or interrupt typing in another app.
  win.showInactive();
}

function retainPanelOnClose(panel, isQuitting, onHidden) {
  panel.on('close', event => {
    if (isQuitting()) return;
    event.preventDefault();
    panel.hide();
    onHidden();
  });
}

module.exports = { overlayOptions, configureOverlay, revealOverlay, retainPanelOnClose };
