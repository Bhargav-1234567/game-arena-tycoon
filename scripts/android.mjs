import { spawnSync } from 'node:child_process';
import { loadEnv } from 'vite';

const mode = process.argv[2];
const bundle = process.argv.includes('--bundle');
if (!['development','testing','production'].includes(mode)) throw new Error('Unknown Android mode');
const env = { ...loadEnv(mode, process.cwd(), 'ANDROID_'), ...process.env };
if (bundle && !['KEYSTORE_PATH','KEYSTORE_PASSWORD','KEY_ALIAS','KEY_PASSWORD','VERSION_CODE']
    .every(name => env['ANDROID_' + name])) throw new Error('Configure upload signing and ANDROID_VERSION_CODE before bundling.');
function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (bundle && mode === 'production') run('npm', ['run', 'check:production']);
run('npm', ['run', 'build:' + mode]);
run('cap', ['sync','android']);
run(process.platform === 'win32' ? 'android\\gradlew.bat' : './android/gradlew',
  ['-p','android',bundle ? 'bundleRelease' : 'assembleDebug', ...(bundle && mode === 'testing' ? ['-PinternalTrack'] : [])]);
