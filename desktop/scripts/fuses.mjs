// Switches off the Electron features a counter app never needs, in the packaged program itself (E-4 calls this after packing).
// Usage as a hook: export default is electron-builder's `afterPack`. By hand: node scripts/fuses.mjs <path to the electron executable>
import { FuseV1Options, FuseVersion, flipFuses } from '@electron/fuses';
import { join } from 'node:path';

export const FUSES = {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,                                 // ELECTRON_RUN_AS_NODE cannot turn the app into a plain Node shell
  [FuseV1Options.EnableCookieEncryption]: true,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,      // NODE_OPTIONS cannot inject code
  [FuseV1Options.EnableNodeCliInspectArguments]: false,             // --inspect cannot attach a debugger
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,      // the app archive is checked against a stored hash
  [FuseV1Options.OnlyLoadAppFromAsar]: true,                        // only the sealed archive, never a loose folder
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
};

export default async function afterPack(context) {
  const name = context.packager.appInfo.productFilename;
  const exe = context.electronPlatformName === 'win32' ? `${name}.exe` : context.electronPlatformName === 'darwin' ? `${name}.app` : name;
  await flipFuses(join(context.appOutDir, exe), FUSES);
}

if (process.argv[1] && process.argv[1].endsWith('fuses.mjs') && process.argv[2]) {
  await flipFuses(process.argv[2], FUSES);
  console.log('fuses set on', process.argv[2]);
}
