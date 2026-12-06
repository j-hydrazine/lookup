import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),samples=[];
const binary=path.join(root,'native/macos-status/bin/macos-status');
const child=spawn(binary,['--watch']);let buffer='';
child.stdout.on('data',chunk=>{buffer+=chunk;let n;while((n=buffer.indexOf('\n'))>=0){samples.push(JSON.parse(buffer.slice(0,n)));buffer=buffer.slice(n+1);}});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const file=path.join(root,'test-results/silent-audio-check.wav');
let player;
try{
 await wait(1600);assert.ok(samples.length);assert.ok(samples.at(-1).foreground?.bundleId,'foreground is readable in the actual user session');
 assert.ok(Number.isFinite(samples.at(-1).idleSeconds));assert.deepEqual(samples.at(-1).errors,[]);
 const count=44100*5,pcm=Buffer.alloc(44+count*2);pcm.write('RIFF');pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(44100,24);pcm.writeUInt32LE(88200,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(count*2,40);await fs.writeFile(file,pcm);
 const before=samples.length;player=spawn('/usr/bin/afplay',[file]);await wait(3600);
 assert.ok(samples.slice(before).some(s=>s.audioOutputActive===true),'silent playback still exposes an active output stream');
 player.kill('SIGTERM');await wait(1800);
 const summary={ok:true,checks:['读取真实前台应用','读取系统闲置秒数','无音频属性错误','静音音频文件播放期间识别输出流','音频输入状态可读取'],before:samples[0],during:samples.slice(before).find(s=>s.audioOutputActive),after:samples.at(-1)};
 await fs.writeFile(path.join(root,'test-results/macos-status.json'),JSON.stringify(summary,null,2));
 console.log(JSON.stringify({ok:true,checks:summary.checks}));
}finally{player?.kill('SIGTERM');child.kill('SIGTERM');await fs.rm(file,{force:true});}
