import { spawnSync } from 'node:child_process';
import { loadEnv } from 'vite';

const mode = process.argv[2];
const bundle = process.argv.includes('--bundle');
if (!['development','testing','production'].includes(mode)) throw new Error('Unknown Android mode');
const env = { ...loadEnv(mode, process.cwd(), 'ANDROID_'), ...process.env };
const protectedPassword = bundle && process.platform === 'win32' && env.ANDROID_KEYSTORE_DPAPI_PATH;
const required = ['KEYSTORE_PATH','KEY_ALIAS','VERSION_CODE'];
if (!protectedPassword) required.push('KEYSTORE_PASSWORD','KEY_PASSWORD');
if (bundle && !required
    .every(name => env['ANDROID_' + name])) throw new Error('Configure upload signing and ANDROID_VERSION_CODE before bundling.');
function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (bundle && mode === 'production') run('npm', ['run', 'check:production']);
run('npm', ['run', 'build:' + mode]);
run('cap', ['sync','android']);
// Keep the Windows user-bound PKCS12 password out of Vite, arguments and logs.
if (protectedPassword) {
  // Windows PowerShell must load its own DPAPI cmdlets even when npm runs under PowerShell 7.
  const shellEnv = Object.fromEntries(Object.entries(env).filter(([key]) => key.toLowerCase() !== 'psmodulepath'));
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "$ErrorActionPreference='Stop'; $secret = (Get-Content -LiteralPath $env:ANDROID_KEYSTORE_DPAPI_PATH -Raw).Trim() | ConvertTo-SecureString; [Console]::Write([Net.NetworkCredential]::new('', $secret).Password)"
  ], { env: shellEnv, encoding: 'utf8', windowsHide: true });
  if (result.status !== 0 || !result.stdout) throw new Error('Unable to unlock the upload keystore under this Windows account.');
  env.ANDROID_KEYSTORE_PASSWORD = env.ANDROID_KEY_PASSWORD = result.stdout;
}
run(process.platform === 'win32' ? 'android\\gradlew.bat' : './android/gradlew',
  ['-p','android',bundle ? 'bundleRelease' : 'assembleDebug', ...(bundle && mode === 'testing' ? ['-PinternalTrack'] : [])]);
