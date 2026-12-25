import { describe, expect, it } from 'vitest';
import {
  checkForAppUpdate,
  compareSemver,
  computeAndroidVersionCode,
  isNewerUpdate,
  isTrustedDownloadUrl,
  parseGitHubReleasePayload,
  parseRawManifest,
  selectPreferredApkAsset,
} from '../../src/data/appUpdater';

describe('appUpdater', () => {
  it('membandingkan semver dengan benar termasuk 4-segmen, prerelease dan v prefix', () => {
    expect(compareSemver('v1.0.1', '1.0.0')).toBe(1);
    expect(compareSemver('1.1.0', '1.0.9')).toBe(1);
    expect(compareSemver('2.0.0', '1.99.99')).toBe(1);
    expect(compareSemver('1.0.0', 'v1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.0-rc.1')).toBe(1);
    expect(compareSemver('1.0.0-beta.2', '1.0.1')).toBe(-1);
    expect(compareSemver('0.2.4.2', '0.2.4')).toBe(1);
    expect(compareSemver('0.2.5', '0.2.4.2')).toBe(1);
    expect(compareSemver('0.2.4.2', '0.2.4.1')).toBe(1);
  });

  it('menghitung Android versionCode secara monoton dari semver termasuk 0.x dan 4-segmen', () => {
    expect(computeAndroidVersionCode('0.1.0')).toBe(100);
    expect(computeAndroidVersionCode('0.1.1')).toBe(101);
    expect(computeAndroidVersionCode('0.2.0')).toBe(200);
    expect(computeAndroidVersionCode('0.2.4')).toBe(204);
    expect(computeAndroidVersionCode('0.2.4.2')).toBe(2042);
    expect(computeAndroidVersionCode('0.2.4.3')).toBe(2043);
    expect(computeAndroidVersionCode('0.2.4.4')).toBe(2044);
    expect(computeAndroidVersionCode('0.2.4.5')).toBe(2045);
    expect(computeAndroidVersionCode('0.2.5')).toBe(2050);
    expect(computeAndroidVersionCode('1.0.0')).toBe(100000);
    expect(computeAndroidVersionCode('2.0.0')).toBe(200000);
  });

  it('memvalidasi domain APK resmi GitHub saja', () => {
    expect(
      isTrustedDownloadUrl('https://github.com/Aydrz/taksa/releases/download/v1.0.0/Taksa-v1.0.0.apk'),
    ).toBe(true);
    expect(
      isTrustedDownloadUrl('https://objects.githubusercontent.com/github-production-release-asset-2e65be/taksa.apk'),
    ).toBe(true);
    expect(isTrustedDownloadUrl('http://github.com/Aydrz/taksa/releases/download/v1.0.0/Taksa.apk')).toBe(
      false,
    );
    expect(isTrustedDownloadUrl('https://evil.example.com/Taksa.apk')).toBe(false);
  });

  it('memilih aset .apk bernama Taksa dan menggabungkan digest SHA-256 dari manifest yang cocok', () => {
    const picked = selectPreferredApkAsset([
      {
        name: 'SHA256SUMS.txt',
        browser_download_url: 'https://github.com/Aydrz/taksa/releases/download/v1.0.1/SHA256SUMS.txt',
      },
      {
        name: 'Taksa-v1.0.1.apk',
        size: 3_800_000,
        browser_download_url: 'https://github.com/Aydrz/taksa/releases/download/v1.0.1/Taksa-v1.0.1.apk',
      },
    ]);
    expect(picked?.name).toBe('Taksa-v1.0.1.apk');

    const release = parseGitHubReleasePayload(
      {
        tag_name: 'v1.0.1',
        body: 'Perbaikan animasi & performa',
        html_url: 'https://github.com/Aydrz/taksa/releases/tag/v1.0.1',
        assets: [
          {
            name: 'Taksa-v1.0.1.apk',
            size: 3_800_000,
            browser_download_url:
              'https://github.com/Aydrz/taksa/releases/download/v1.0.1/Taksa-v1.0.1.apk',
          },
        ],
      },
      {
        version: '1.0.1',
        versionCode: 2,
        tag: 'v1.0.1',
        apkSha256: 'a'.repeat(64),
      },
    );

    expect(release).not.toBeNull();
    expect(release?.version).toBe('1.0.1');
    expect(release?.versionCode).toBe(2);
    expect(release?.apkSha256).toBe('A'.repeat(64));
  });

  it('mendeteksi pembaruan saat versi remote lebih tinggi atau versionCode naik', () => {
    const installed = { version: '1.0.0', buildCode: 1, platform: 'android' as const };
    expect(isNewerUpdate(installed, { version: '1.0.1', versionCode: 2 })).toBe(true);
    expect(isNewerUpdate(installed, { version: '1.0.0', versionCode: 2 })).toBe(true);
    expect(isNewerUpdate(installed, { version: '1.0.0', versionCode: 1 })).toBe(false);
    expect(isNewerUpdate({ version: '1.1.0', buildCode: 101 }, { version: '1.0.9', versionCode: 10 })).toBe(
      false,
    );
  });

  it('mendukung fallback manifest saat GitHub API terkena rate limit tetapi tidak menipu saat 404 belum rilis', async () => {
    const manifestPayload = {
      version: '1.0.1',
      versionCode: 2,
      tag: 'v1.0.1',
      apkName: 'Taksa-v1.0.1.apk',
      apkUrl: 'https://github.com/Aydrz/taksa/releases/download/v1.0.1/Taksa-v1.0.1.apk',
      apkSha256: 'B'.repeat(64),
    };

    const fallbackFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.github.com')) {
        return new Response(JSON.stringify({ message: 'rate limit' }), { status: 403 });
      }
      return new Response(JSON.stringify(manifestPayload), { status: 200 });
    }) as typeof fetch;

    const okFallback = await checkForAppUpdate({
      installed: { version: '1.0.0', buildCode: 1, platform: 'android' },
      fetchImpl: fallbackFetch,
      now: new Date('2026-12-12T00:00:00Z'),
    });
    expect(okFallback.status).toBe('update-available');
    expect(okFallback.latest?.source).toBe('version-manifest');
    expect(okFallback.latest?.apkSha256).toBe('B'.repeat(64));

    const notReleasedYetFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.github.com')) {
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          version: '1.0.0',
          versionCode: 1,
          tag: 'v1.0.0',
          apkUrl: 'https://github.com/Aydrz/taksa/releases/download/v1.0.0/Taksa-v1.0.0.apk',
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const upToDate = await checkForAppUpdate({
      installed: { version: '1.0.0', buildCode: 1, platform: 'android' },
      fetchImpl: notReleasedYetFetch,
    });
    expect(upToDate.status).toBe('up-to-date');
    expect(parseRawManifest(manifestPayload)?.apkName).toBe('Taksa-v1.0.1.apk');
  });

  it('mendeteksi rilis pre-release dari daftar GitHub Releases array', async () => {
    const prereleaseFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.github.com')) {
        return new Response(
          JSON.stringify([
            {
              tag_name: 'v0.1.1',
              prerelease: true,
              body: 'Perbaikan tampilan Android dan CRUD penuh',
              html_url: 'https://github.com/Aydrz/taksa/releases/tag/v0.1.1',
              assets: [
                {
                  name: 'Taksa-v0.1.1.apk',
                  size: 3_770_000,
                  browser_download_url:
                    'https://github.com/Aydrz/taksa/releases/download/v0.1.1/Taksa-v0.1.1.apk',
                },
              ],
            },
            {
              tag_name: 'v0.1.0',
              prerelease: true,
              assets: [
                {
                  name: 'Taksa-v0.1.0.apk',
                  size: 3_700_000,
                  browser_download_url:
                    'https://github.com/Aydrz/taksa/releases/download/v0.1.0/Taksa-v0.1.0.apk',
                },
              ],
            },
          ]),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    const result = await checkForAppUpdate({
      installed: { version: '0.1.0', buildCode: 100, platform: 'android' },
      fetchImpl: prereleaseFetch,
    });
    expect(result.status).toBe('update-available');
    expect(result.latest?.version).toBe('0.1.1');
    expect(result.latest?.prerelease).toBe(true);
    expect(result.latest?.versionCode).toBe(101);
  });
});
