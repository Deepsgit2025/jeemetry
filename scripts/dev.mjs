import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function run(name, args, cwd, color) {
  const proc = spawn('npm', args, {
    cwd,
    shell: true,
    stdio: ['inherit', 'pipe', 'pipe'],
  });

  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  proc.stdout.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line.length > 0) process.stdout.write(`${prefix}${line}\n`);
    }
  });
  proc.stderr.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line.length > 0) process.stderr.write(`${prefix}${line}\n`);
    }
  });
  return proc;
}

const backend = run('api', ['run', 'dev'], resolve(root, 'backend'), '35');
const frontend = run('web', ['run', 'dev'], resolve(root, 'frontend'), '36');

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
