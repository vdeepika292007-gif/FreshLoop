import { spawn } from 'child_process';
import net from 'net';
import fs from 'fs';

const isWin = process.platform === 'win32';
const children = [];

function checkPort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(800);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

function startProcess(label, command, args, colorCode) {
  const proc = spawn(command, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: isWin,
  });

  const prefix = `\x1b[${colorCode}m[${label}]\x1b[0m`;
  proc.stdout.on('data', (d) => {
    for (const line of d.toString().split(/\r?\n/)) {
      if (line.trim()) console.log(`${prefix} ${line}`);
    }
  });
  proc.stderr.on('data', (d) => {
    for (const line of d.toString().split(/\r?\n/)) {
      if (line.trim()) console.error(`${prefix} ${line}`);
    }
  });

  children.push(proc);
  return proc;
}

function shutdown() {
  console.log('\nStopping all FreshLoop services...');
  for (const child of children) {
    try {
      if (isWin && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/f', '/t'], { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      // Ignore cleanup errors
    }
  }
  setTimeout(() => process.exit(0), 500);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

async function main() {
  console.log('========================================================');
  console.log('  Starting FreshLoop (Single-Window Unified Launcher)');
  console.log('========================================================');

  const mongoRunning = await checkPort(27017);
  if (mongoRunning) {
    console.log('\x1b[32m[DB]\x1b[0m MongoDB is already running on 127.0.0.1:27017');
  } else {
    const mongodPath = 'C:\\Program Files\\MongoDB\\Server\\9.0\\bin\\mongod.exe';
    if (fs.existsSync(mongodPath)) {
      console.log('\x1b[32m[DB]\x1b[0m Starting MongoDB on 127.0.0.1:27017...');
      startProcess('DB', `"${mongodPath}"`, ['--dbpath', 'E:\\FreshLoop\\data\\db', '--bind_ip', '127.0.0.1'], '32');
    } else {
      console.warn('\x1b[33m[DB]\x1b[0m MongoDB not detected on 27017. Please ensure MongoDB service is running.');
    }
  }

  startProcess('AI', 'python', ['ai-service/run.py'], '35');
  startProcess('API', 'npm', ['--prefix', 'backend', 'run', 'dev'], '36');
  startProcess('WEB', 'npm', ['--prefix', 'frontend', 'run', 'dev'], '34');

  console.log('\nOpen FreshLoop in your browser at: http://localhost:5173');
  console.log('(Unified production-build URL also available at http://localhost:4000)');
  console.log('Press Ctrl+C in this window to stop all services.\n');
}

main();
