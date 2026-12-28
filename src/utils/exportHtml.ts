import { triggerBlobDownload } from '../three/droneTour';

export type HtmlExportVariant = 'hd' | 'mobile';

declare global {
  interface Window {
    __FLAT_STANDALONE__?: boolean;
    __FLAT_MOBILE_PRESET__?: boolean;
  }
}

function applyVariantBootFlag(htmlText: string, variant: HtmlExportVariant): string {
  const bootCode =
    variant === 'mobile'
      ? 'window.__FLAT_STANDALONE__ = true; window.__FLAT_MOBILE_PRESET__ = true;'
      : 'window.__FLAT_STANDALONE__ = true;';

  if (/<script\s+id="flat-standalone-boot">[\s\S]*?<\/script>/i.test(htmlText)) {
    return htmlText.replace(
      /<script\s+id="flat-standalone-boot">[\s\S]*?<\/script>/i,
      () => `<script id="flat-standalone-boot">${bootCode}</script>`,
    );
  }
  if (/<script>\s*window\.__FLAT_STANDALONE__\s*=\s*true;[\s\S]*?<\/script>/i.test(htmlText)) {
    return htmlText.replace(
      /<script>\s*window\.__FLAT_STANDALONE__\s*=\s*true;[\s\S]*?<\/script>/i,
      () => `<script id="flat-standalone-boot">${bootCode}</script>`,
    );
  }
  return htmlText.replace(
    /<script\s+id="flat-standalone-bundle">/i,
    () =>
      `<script id="flat-standalone-boot">${bootCode}</script>\n    <script id="flat-standalone-bundle">`,
  );
}

async function fetchValidStandaloneHtml(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return null;
    const htmlText = await response.text();
    if (!htmlText.includes('flat-standalone-bundle')) return null;
    return htmlText;
  } catch {
    return null;
  }
}

/**
 * Downloads a completely self-contained single-file HTML version of Flat Blueprint 3D
 * that opens directly in any desktop or mobile browser (even offline via file://).
 *
 * - 'hd': Full desktop quality (auto-detects phones if opened on mobile)
 * - 'mobile': Lightweight Mobile Lite preset baked in for smooth performance on phones & low-end devices
 */
export async function downloadStandaloneHtml(
  variant: HtmlExportVariant = 'hd',
): Promise<{ ok: boolean; message: string }> {
  const filename =
    variant === 'mobile' ? 'flat-blueprint-3d-mobile.html' : 'flat-blueprint-3d.html';

  try {
    if (window.__FLAT_STANDALONE__) {
      const clone = document.documentElement.cloneNode(true) as HTMLElement;
      const rootEl = clone.querySelector('#root');
      if (rootEl) rootEl.innerHTML = '';

      const bootCode =
        variant === 'mobile'
          ? 'window.__FLAT_STANDALONE__ = true; window.__FLAT_MOBILE_PRESET__ = true;'
          : 'window.__FLAT_STANDALONE__ = true;';

      let bootScript = clone.querySelector('#flat-standalone-boot');
      if (!bootScript) {
        bootScript = document.createElement('script');
        bootScript.id = 'flat-standalone-boot';
        const bundleEl = clone.querySelector('#flat-standalone-bundle');
        if (bundleEl?.parentNode) {
          bundleEl.parentNode.insertBefore(bootScript, bundleEl);
        } else {
          clone.querySelector('body')?.appendChild(bootScript);
        }
      }
      bootScript.textContent = bootCode;

      const html = `<!doctype html>\n${clone.outerHTML}`;
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      triggerBlobDownload(blob, filename);
      return {
        ok: true,
        message:
          variant === 'mobile'
            ? `Downloaded ${filename} — lightweight Mobile Lite edition.`
            : `Downloaded ${filename}`,
      };
    }

    const candidates =
      variant === 'mobile'
        ? ['./flat-blueprint-3d-mobile.html', './flat-blueprint-3d.html']
        : ['./flat-blueprint-3d.html', './flat-blueprint-3d-mobile.html'];

    let htmlText: string | null = null;
    for (const candidateUrl of candidates) {
      htmlText = await fetchValidStandaloneHtml(candidateUrl);
      if (htmlText) break;
    }

    if (!htmlText) {
      throw new Error('Standalone HTML bundle is not ready yet.');
    }

    const finalHtml = applyVariantBootFlag(htmlText, variant);
    const blob = new Blob([finalHtml], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    return {
      ok: true,
      message:
        variant === 'mobile'
          ? `Downloaded ${filename} — fast Mobile Lite file ready for phones & tablets.`
          : `Downloaded ${filename} — open it directly in any web browser.`,
    };
  } catch {
    return {
      ok: false,
      message: 'Could not download standalone HTML right now. Please try again.',
    };
  }
}
