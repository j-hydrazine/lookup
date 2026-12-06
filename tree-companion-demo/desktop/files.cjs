const fs = require('node:fs/promises');
const path = require('node:path');
async function feedFiles(paths, trash, appRoot, practiceRoot) {
  const result = { success: [], failed: [] };
  if (!Array.isArray(paths) || !paths.length || paths.length > 20) throw new Error('每次请投喂 1—20 个文件。');
  const seen = new Set();
  for (const input of paths) {
    let name = typeof input === 'string' ? path.basename(input) : '文件';
    try {
      if (typeof input !== 'string' || !path.isAbsolute(input)) throw new Error('需要本地文件');
      const actual = await fs.realpath(input);
      if (seen.has(actual)) continue;
      seen.add(actual);
      if (!(await fs.lstat(input)).isFile() || !(await fs.stat(actual)).isFile()) throw new Error('暂时只接受普通文件');
      if ((actual === appRoot || actual.startsWith(appRoot + path.sep)) && !actual.startsWith(practiceRoot + path.sep)) throw new Error('不能投喂 Demo 自己的文件');
      await trash(actual);
      result.success.push(name);
    } catch (error) { result.failed.push({ name, reason: error.message }); }
  }
  return result;
}
module.exports = { feedFiles };
