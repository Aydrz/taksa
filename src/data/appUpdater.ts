import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

export const REPO_OWNER = 'Aydrz';
export const REPO_NAME = 'taksa';
export const RELEASES_API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases?per_page=10`;
export const RAW_VERSION_MANIFEST_URL = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/main/public/version.json`;
export const RELEASES_PAGE_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;

export const AUTO_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
const CHECK_TIMEOUT_MS = 8500;

const STORAGE_KEYS = {
  autoCheck: 'taksa_auto_check_update',
  lastCheckAt: 'taksa_last_update_check_at',
  dismissedVersion: 'taksa_dismissed_update_version',
} as const;

const ALLOWED_APK_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'codeload.github.com',
]);

export interface InstalledVersionInfo {
  version: string;
  buildCode: number;
  platform: 'android' | 'web';
}

export interface RemoteReleaseInfo {
  version: string;
  versionCode?: number;
  tag: string;
  prerelease?: boolean;
  apkName: string;
  apkUrl: string;
  apkSizeBytes?: number;
  apkSha256?: string;
  releaseUrl: string;
  publishedAt?: string;
  notes: string;
  source: 'github-release' | 'version-manifest';
}

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available';
  checkedAt: string;
  installed: InstalledVersionInfo;
  latest: RemoteReleaseInfo | null;
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
  digest?: string | null;
}

interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string | null;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

export interface RawVersionManifest {
  version: string;
  versionCode?: number;
  tag?: string;
  prerelease?: boolean;
  apkName?: string;
  apkSizeBytes?: number;
  apkSha256?: string;
  releaseUrl?: string;
  apkUrl?: string;
  publishedAt?: string;
  notes?: string;
}

/**
 * Computes Android monotonic versionCode from 3-part or 4-part SemVer:
 * 0.1.0 -> 100, 0.2.4 -> 204, 0.2.4.2 -> 2042, 0.2.5 -> 2050, 1.0.0 -> 100000.
 */
export function computeAndroidVersionCode(version: string): number {
  const parsed = parseSemver(version);
  if (!parsed) return 100;
  if (
    parsed.revision === 0 &&
    parsed.major === 0 &&
    (parsed.minor < 2 || (parsed.minor === 2 && parsed.patch <= 4))
  ) {
    return Math.max(1, parsed.major * 10000 + parsed.minor * 100 + parsed.patch);
  }
  return Math.max(
    1,
    parsed.major * 100000 + parsed.minor * 1000 + parsed.patch * 10 + parsed.revision,
  );
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  revision: number;
  prerelease: string;
}

export function normalizeVersionTag(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

export function parseSemver(raw: string): ParsedSemver | null {
  const clean = normalizeVersionTag(raw);
  const match = clean.match(
    /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/,
  );
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    revision: match[4] ? Number(match[4]) : 0,
    prerelease: match[5] ?? '',
  };
}

/**
 * Returns 1 if version a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return normalizeVersionTag(a).localeCompare(normalizeVersionTag(b), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  }
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.revision !== pb.revision) return pa.revision > pb.revision ? 1 : -1;

  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && !pb.prerelease) return -1;
  if (pa.prerelease === pb.prerelease) return 0;
  return pa.prerelease.localeCompare(pb.prerelease, undefined, { numeric: true });
}

export function isTrustedDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_APK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function normalizeSha256Digest(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/^sha256:/i, '').toUpperCase();
  return /^[0-9A-F]{64}$/.test(cleaned) ? cleaned : undefined;
}

export function isNewerUpdate(
  installed: Pick<InstalledVersionInfo, 'version' | 'buildCode'>,
  remote: Pick<RemoteReleaseInfo, 'version' | 'versionCode'>,
): boolean {
  const cmp = compareSemver(remote.version, installed.version);
  if (cmp !== 0) return cmp > 0;
  if (typeof remote.versionCode === 'number' && remote.versionCode > 0) {
    return remote.versionCode > installed.buildCode;
  }
  return false;
}

export function selectPreferredApkAsset(assets: GitHubReleaseAsset[] = []): GitHubReleaseAsset | null {
  const validApks = assets.filter(
    (asset) =>
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.apk') &&
      typeof asset.browser_download_url === 'string' &&
      isTrustedDownloadUrl(asset.browser_download_url),
  );
  if (validApks.length === 0) return null;
  const namedTaksa = validApks.find((asset) => asset.name?.toLowerCase().startsWith('taksa'));
  return namedTaksa ?? validApks[0];
}

export function parseGitHubReleasePayload(
  payload: GitHubReleasePayload,
  manifest?: RawVersionManifest | null,
): RemoteReleaseInfo | null {
  if (!payload || payload.draft || !payload.tag_name) return null;
  const apkAsset = selectPreferredApkAsset(payload.assets);
  if (!apkAsset || !apkAsset.browser_download_url || !apkAsset.name) return null;

  const version = normalizeVersionTag(payload.tag_name);
  const manifestMatches =
    Boolean(manifest) &&
    (manifest?.tag === payload.tag_name ||
      normalizeVersionTag(manifest?.version ?? '') === version);

  const shaFromAsset = normalizeSha256Digest(apkAsset.digest);
  const shaFromManifest = manifestMatches ? normalizeSha256Digest(manifest?.apkSha256) : undefined;

  return {
    version,
    versionCode: manifestMatches ? manifest?.versionCode : computeAndroidVersionCode(version),
    tag: payload.tag_name,
    prerelease: Boolean(payload.prerelease),
    apkName: apkAsset.name,
    apkUrl: apkAsset.browser_download_url,
    apkSizeBytes: typeof apkAsset.size === 'number' && apkAsset.size > 0 ? apkAsset.size : undefined,
    apkSha256: shaFromAsset ?? shaFromManifest,
    releaseUrl:
      payload.html_url && isTrustedDownloadUrl(payload.html_url)
        ? payload.html_url
        : `${RELEASES_PAGE_URL}/tag/${payload.tag_name}`,
    publishedAt: payload.published_at,
    notes: (payload.body ?? '').trim(),
    source: 'github-release',
  };
}

export function selectLatestReleaseFromPayloads(
  payloadOrList: GitHubReleasePayload | GitHubReleasePayload[],
  manifest?: RawVersionManifest | null,
): RemoteReleaseInfo | null {
  const items = Array.isArray(payloadOrList) ? payloadOrList : [payloadOrList];
  let best: RemoteReleaseInfo | null = null;
  for (const item of items) {
    const parsed = parseGitHubReleasePayload(item, manifest);
    if (!parsed) continue;
    if (!best || isNewerUpdate({ version: best.version, buildCode: best.versionCode ?? 0 }, parsed)) {
      best = parsed;
    }
  }
  return best;
}

export function parseRawManifest(manifest: RawVersionManifest): RemoteReleaseInfo | null {
  if (!manifest || typeof manifest.version !== 'string') return null;
  const version = normalizeVersionTag(manifest.version);
  if (!parseSemver(version)) return null;
  const tag = manifest.tag?.trim() || `v${version}`;
  const apkName = manifest.apkName?.trim() || `Taksa-v${version}.apk`;
  const apkUrl =
    manifest.apkUrl?.trim() ||
    `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/download/${tag}/${apkName}`;
  if (!isTrustedDownloadUrl(apkUrl)) return null;

  const releaseUrl =
    manifest.releaseUrl && isTrustedDownloadUrl(manifest.releaseUrl)
      ? manifest.releaseUrl
      : `${RELEASES_PAGE_URL}/tag/${tag}`;

  return {
    version,
    versionCode: manifest.versionCode ?? computeAndroidVersionCode(version),
    tag,
    prerelease: manifest.prerelease ?? normalizeVersionTag(version).startsWith('0.'),
    apkName,
    apkUrl,
    apkSizeBytes:
      typeof manifest.apkSizeBytes === 'number' && manifest.apkSizeBytes > 0
        ? manifest.apkSizeBytes
        : undefined,
    apkSha256: normalizeSha256Digest(manifest.apkSha256),
    releaseUrl,
    publishedAt: manifest.publishedAt,
    notes: (manifest.notes ?? '').trim(),
    source: 'version-manifest',
  };
}

export async function getInstalledVersionInfo(): Promise<InstalledVersionInfo> {
  const fallbackVersion =
    typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim() ? __APP_VERSION__.trim() : '0.1.0';
  const fallbackBuild = computeAndroidVersionCode(fallbackVersion);

  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const info = await CapApp.getInfo();
      const parsedBuild = Number.parseInt(String(info.build ?? ''), 10);
      return {
        version: info.version?.trim() || fallbackVersion,
        buildCode: Number.isFinite(parsedBuild) && parsedBuild > 0 ? parsedBuild : fallbackBuild,
        platform: 'android',
      };
    } catch {
      return { version: fallbackVersion, buildCode: fallbackBuild, platform: 'android' };
    }
  }

  return { version: fallbackVersion, buildCode: fallbackBuild, platform: 'web' };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs = CHECK_TIMEOUT_MS,
): Promise<{ status: number; data: T | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      return { status: response.status, data: null };
    }
    const data = (await response.json()) as T;
    return { status: response.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkForAppUpdate(
  options?: {
    installed?: InstalledVersionInfo;
    fetchImpl?: typeof fetch;
    now?: Date;
  },
): Promise<UpdateCheckResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const installed = options?.installed ?? (await getInstalledVersionInfo());
  const checkedAt = (options?.now ?? new Date()).toISOString();

  const [releaseRes, manifestRes] = await Promise.allSettled([
    fetchJsonWithTimeout<GitHubReleasePayload | GitHubReleasePayload[]>(RELEASES_API_URL, fetchImpl),
    fetchJsonWithTimeout<RawVersionManifest>(RAW_VERSION_MANIFEST_URL, fetchImpl),
  ]);

  const manifestData =
    manifestRes.status === 'fulfilled' && manifestRes.value.data ? manifestRes.value.data : null;

  let remoteInfo: RemoteReleaseInfo | null = null;
  if (releaseRes.status === 'fulfilled' && releaseRes.value.data) {
    remoteInfo = selectLatestReleaseFromPayloads(releaseRes.value.data, manifestData);
  }

  if (!remoteInfo) {
    const releaseNotFoundOnly =
      releaseRes.status === 'fulfilled' && releaseRes.value.status === 404;

    if (manifestData && !releaseNotFoundOnly) {
      remoteInfo = parseRawManifest(manifestData);
    } else if (releaseNotFoundOnly && manifestData) {
      // No GitHub Release exists yet; treat matching manifest version cleanly as up to date.
      const fallbackManifest = parseRawManifest(manifestData);
      if (fallbackManifest && !isNewerUpdate(installed, fallbackManifest)) {
        remoteInfo = fallbackManifest;
      }
    }
  }

  if (!remoteInfo) {
    const releaseNotFound =
      releaseRes.status === 'fulfilled' && releaseRes.value.status === 404;
    const manifestNotFound =
      manifestRes.status === 'fulfilled' && manifestRes.value.status === 404;

    if (releaseNotFound && manifestNotFound) {
      throw new Error('Belum ada rilis publik yang diterbitkan di repositori.');
    }
    throw new Error('Tidak dapat menghubungi server rilis GitHub. Pastikan koneksi internet aktif.');
  }

  return {
    status: isNewerUpdate(installed, remoteInfo) ? 'update-available' : 'up-to-date',
    checkedAt,
    installed,
    latest: remoteInfo,
  };
}

export function getAutoUpdatePreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.autoCheck) !== '0';
  } catch {
    return true;
  }
}

export function setAutoUpdatePreference(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.autoCheck, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota or private mode restrictions.
  }
}

export function shouldRunAutoUpdateCheck(nowMs = Date.now()): boolean {
  if (!getAutoUpdatePreference()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.lastCheckAt);
    if (!raw) return true;
    const prev = Number(raw);
    if (!Number.isFinite(prev)) return true;
    return nowMs - prev >= AUTO_CHECK_INTERVAL_MS;
  } catch {
    return true;
  }
}

export function recordUpdateCheckTimestamp(nowMs = Date.now()): void {
  try {
    localStorage.setItem(STORAGE_KEYS.lastCheckAt, String(nowMs));
  } catch {
    // Ignore storage errors.
  }
}

export function getDismissedUpdateVersion(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.dismissedVersion);
  } catch {
    return null;
  }
}

export function setDismissedUpdateVersion(version: string | null): void {
  try {
    if (!version) {
      localStorage.removeItem(STORAGE_KEYS.dismissedVersion);
    } else {
      localStorage.setItem(STORAGE_KEYS.dismissedVersion, normalizeVersionTag(version));
    }
  } catch {
    // Ignore storage errors.
  }
}

export function formatBytesCompact(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}
