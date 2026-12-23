import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const binaryName = isWindows ? 'openscience.exe' : 'openscience';
const forceFlag = process.argv.includes('--force');

const PLATFORM_PACKAGES = Object.freeze({
  'win32-x64': ['@synsci/openscience-windows-x64', '@synsci/openscience-windows-x64-baseline'],
  'darwin-arm64': ['@synsci/openscience-darwin-arm64'],
  'darwin-x64': ['@synsci/openscience-darwin-x64', '@synsci/openscience-darwin-x64-baseline'],
  'linux-x64': ['@synsci/openscience-linux-x64', '@synsci/openscience-linux-x64-baseline', '@synsci/openscience-linux-x64-musl'],
  'linux-arm64': ['@synsci/openscience-linux-arm64', '@synsci/openscience-linux-arm64-musl'],
});

export function resolveStagedRuntimePaths(root = appRoot) {
  const runtimeDir = path.join(root, '.nimi', 'local', 'openscience-runtime');
  const binDir = path.join(runtimeDir, 'bin');
  return {
    runtimeDir,
    binDir,
    binaryPath: path.join(binDir, binaryName),
    manifestPath: path.join(runtimeDir, 'runtime-manifest.json'),
  };
}

function readExpectedVersion(root = appRoot) {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  return typeof pkg.version === 'string' ? pkg.version.trim() : '';
}

function findInstalledPlatformBinary(root = appRoot) {
  const key = `${process.platform}-${process.arch}`;
  const candidates = PLATFORM_PACKAGES[key];
  if (!candidates) {
    throw new Error(`Unsupported platform for @synsci/openscience native binary: ${key}`);
  }
  const requireFromApp = createRequire(path.join(root, 'package.json'));
  const wrapperPkgJson = requireFromApp.resolve('@synsci/openscience/package.json');
  const requireFromWrapper = createRequire(wrapperPkgJson);

  for (const pkgName of candidates) {
    for (const req of [requireFromWrapper, requireFromApp]) {
      try {
        const pkgPath = req.resolve(`${pkgName}/package.json`);
        const pkgDir = path.dirname(pkgPath);
        const candidateBin = path.join(pkgDir, 'bin', binaryName);
        if (existsSync(candidateBin)) {
          const pkgMeta = JSON.parse(readFileSync(pkgPath, 'utf8'));
          return {
            packageName: pkgName,
            version: String(pkgMeta.version || ''),
            sourceBinaryPath: realpathSync(candidateBin),
          };
        }
      } catch {
        // Try next candidate package.
      }
    }
  }
  throw new Error(
    `Unable to locate installed platform binary for ${key} (${candidates.join(', ')}). Run pnpm install first.`,
  );
}

export function verifyOpenScienceBinary(binaryPath, { expectedVersion } = {}) {
  if (!existsSync(binaryPath)) {
    throw new Error(`OpenScience binary does not exist at ${binaryPath}`);
  }
  const st = lstatSync(binaryPath);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`OpenScience binary must be a regular dereferenced file: ${binaryPath}`);
  }
  const res = spawnSync(binaryPath, ['--version'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20_000,
    env: {
      ...process.env,
      OPENSCIENCE_DISABLE_AUTOUPDATE: '1',
      OPENSCIENCE_DISABLE_MODELS_FETCH: '1',
    },
  });
  if (res.error) {
    throw new Error(`Failed executing ${binaryPath} --version: ${res.error.message}`);
  }
  if (res.status !== 0) {
    throw new Error(`OpenScience --version failed (status ${String(res.status)}): ${res.stderr || res.stdout}`);
  }
  const versionOut = (res.stdout || res.stderr || '').trim();
  const match = versionOut.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/u);
  const detectedVersion = match?.[1] ?? versionOut;
  if (expectedVersion && detectedVersion !== expectedVersion) {
    throw new Error(`OpenScience version mismatch: expected ${expectedVersion}, got ${detectedVersion}`);
  }
  return {
    binaryPath,
    version: detectedVersion,
    sizeBytes: st.size,
  };
}

export function prepareOpenScienceRuntime(root = appRoot) {
  const expectedVersion = readExpectedVersion(root);
  const paths = resolveStagedRuntimePaths(root);
  const source = findInstalledPlatformBinary(root);
  const srcStat = statSync(source.sourceBinaryPath);

  if (!forceFlag && existsSync(paths.binaryPath) && existsSync(paths.manifestPath)) {
    try {
      const existingManifest = JSON.parse(readFileSync(paths.manifestPath, 'utf8'));
      const dstStat = lstatSync(paths.binaryPath);
      if (
        !dstStat.isSymbolicLink()
        && dstStat.isFile()
        && dstStat.size === srcStat.size
        && existingManifest.version === source.version
        && existingManifest.packageName === source.packageName
        && existingManifest.platform === `${process.platform}-${process.arch}`
      ) {
        return verifyOpenScienceBinary(paths.binaryPath, { expectedVersion });
      }
    } catch {
      // Rebuild staged binary cleanly below.
    }
  }

  rmSync(paths.runtimeDir, { recursive: true, force: true });
  mkdirSync(paths.binDir, { recursive: true });
  copyFileSync(source.sourceBinaryPath, paths.binaryPath);
  if (!isWindows) {
    chmodSync(paths.binaryPath, 0o755);
  }

  const verified = verifyOpenScienceBinary(paths.binaryPath, { expectedVersion });
  writeFileSync(
    paths.manifestPath,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        packageName: source.packageName,
        version: verified.version,
        platform: `${process.platform}-${process.arch}`,
        binaryName,
        sizeBytes: verified.sizeBytes,
      },
      null,
      2,
    )}\n`,
  );
  process.stdout.write(
    `[nimi-app] Staged upstream OpenScience runtime v${verified.version} (${source.packageName}, ${(verified.sizeBytes / (1024 * 1024)).toFixed(1)} MiB)\n`,
  );
  return verified;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  prepareOpenScienceRuntime(appRoot);
}
