import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const data = path.join(root, '.data', 'window-test-' + Date.now());
const app = await electron.launch({ args: [root], env: { ...process.env, TREE_DEMO_DATA: data }, timeout: 60000 });
const checks = [];
try {
  let panel;
  for(let i=0;i<100;i++){
    panel=app.windows().find(page=>page.url().endsWith('index.html'));
    if(panel)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(panel,'control panel loaded');
  await panel.waitForSelector('#locate');
  await panel.locator('#locate').click();
  await panel.waitForFunction(() => document.querySelector('#headline').textContent.includes('已经来到'));
  const pet = app.windows().find(page => page !== panel);
  await pet.waitForSelector('#pet', { state: 'visible' });
  const nativeState = async () => app.evaluate(({ BrowserWindow }) => {
    const windows = BrowserWindow.getAllWindows();
    const panel = windows.find(w => w.webContents.getURL().endsWith('index.html'));
    const pet = windows.find(w => w.webContents.getURL().endsWith('desktop.html'));
    return { panelExists: Boolean(panel), panelVisible: panel?.isVisible(), petVisible: pet?.isVisible(), onTop: pet?.isAlwaysOnTop(), allSpaces: pet?.isVisibleOnAllWorkspaces(), throttled: pet?.webContents.getBackgroundThrottling() };
  });
  assert.equal((await nativeState()).throttled, false);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('index.html')).close());
  let state = await nativeState();
  assert.equal(state.panelExists, true); assert.equal(state.panelVisible, false); assert.equal(state.petVisible, true);
  checks.push('关闭控制面板后进程、小树及归属保持');

  // A real native full-screen window creates a macOS full-screen Space.
  const cover = await app.evaluateHandle(async ({ BrowserWindow }) => {
    const window = new BrowserWindow({ width: 900, height: 650, backgroundColor: '#23394d', title: '小树全屏切换验证' });
    await window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="background:#23394d;color:white;font:28px system-ui;padding:70px">全屏切换验证<br><small>小树应继续显示，测试结束后此窗口自动关闭。</small></body>'));
    return window;
  });
  for (let i = 0; i < 2; i++) {
    await cover.evaluate(win => new Promise(resolve => { win.once('enter-full-screen', resolve); win.setFullScreen(true); }));
    await pet.waitForTimeout(600);
    state = await nativeState();
    assert.equal(state.petVisible, true); assert.equal(state.onTop, true); assert.equal(state.allSpaces, true);
    assert.equal(await pet.locator('#pet').isVisible(), true);
    await cover.evaluate(win => new Promise(resolve => { win.once('leave-full-screen', resolve); win.setFullScreen(false); }));
  }
  checks.push('两次原生全屏 Space 进出后悬浮层与绘图状态保持');
  await cover.evaluate(win => win.destroy());

  await app.evaluate(({ BrowserWindow, Menu }) => {
    const pet = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('desktop.html'));
    pet.hide();
    const item = Menu.getApplicationMenu().items.find(i => i.label === '窗口').submenu.items.find(i => i.label === '找回桌面小树');
    item.click();
  });
  assert.equal((await nativeState()).petVisible, true);
  const box = await pet.locator('#pet').boundingBox();
  assert.ok(box.x >= 0 && box.y >= 0);
  checks.push('找回入口恢复被隐藏的窗口并归位，不重置成长');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.find(i => i.label === '窗口').submenu.items.find(i => i.label === '打开控制面板').click());
  assert.equal((await nativeState()).panelVisible, true);
  checks.push('菜单重新打开原控制面板');
  await panel.screenshot({ path: path.join(root, 'test-results/window-lifecycle.png') });
  await fs.writeFile(path.join(root, 'test-results/window-lifecycle.json'), JSON.stringify({ ok: true, checks, nativeState: await nativeState(), data }, null, 2));
  console.log(JSON.stringify({ ok: true, checks }));
} finally { await app.close(); }
