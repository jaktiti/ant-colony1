/**
 * Ant Colony - Active WebGL GPU Detection & Formatting
 * Queries the active WebGL renderer (NVIDIA, AMD, Intel, Apple, or software fallback)
 * and formats raw Chromium/ANGLE strings into a clean, readable hardware label.
 */

export type GpuVendor = 'nvidia' | 'amd' | 'intel' | 'apple' | 'software' | 'unknown';

export interface DetectedGpuInfo {
  displayName: string;
  vendor: GpuVendor;
  vendorLabel: string;
  backend: string | null;
  isHardwareAccelerated: boolean;
  rawRenderer: string;
  rawVendor: string;
}

const SOFTWARE_GPU_REGEX =
  /swiftshader|llvmpipe|softpipe|mesa offscreen|microsoft basic render|software renderer|gdi generic/i;

function extractGraphicsBackend(rawRenderer: string): string | null {
  const lower = rawRenderer.toLowerCase();
  if (lower.includes('d3d12') || lower.includes('direct3d12')) return 'Direct3D 12';
  if (lower.includes('d3d11') || lower.includes('direct3d11')) return 'Direct3D 11';
  if (lower.includes('d3d9') || lower.includes('direct3d9')) return 'Direct3D 9';
  if (lower.includes('vulkan')) return 'Vulkan';
  if (lower.includes('metal')) return 'Metal';
  if (lower.includes('opengl')) return 'OpenGL';
  if (rawRenderer.trim().length > 0) return 'WebGL';
  return null;
}

function cleanGpuDeviceName(raw: string): string {
  let name = raw.trim();

  // Extract the device section inside ANGLE (Vendor, Device, Driver)
  const angleMatch = /^ANGLE\s*\(([^,]+),\s*(.+)\)$/i.exec(name);
  if (angleMatch) {
    let body = angleMatch[2].trim();
    // Strip trailing ", D3D11", ", OpenGL ...", ", SwiftShader driver", ", Unspecified Version"
    body = body.replace(
      /,\s*(D3D11|D3D12|D3D9|OpenGL[^,]*|Vulkan[^,]*|Metal[^,]*|SwiftShader[^,]*|Unspecified Version)$/i,
      ''
    );
    name = body.trim();
  }

  name = name
    .replace(/^ANGLE Metal Renderer:\s*/i, '')
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/\s*Direct3D\d+(?:Ex)?(?:\s+vs_\d+_\d+)?(?:\s+ps_\d+_\d+)?/gi, '')
    .replace(/\s*vs_\d+_\d+(?:\s+ps_\d+_\d+)?/gi, '')
    .replace(/\/PCIe\/SSE2/gi, '')
    .replace(/\(R\)|\(TM\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return name;
}

function detectVendor(combined: string, isSoftware: boolean): { vendor: GpuVendor; vendorLabel: string } {
  if (isSoftware) {
    return { vendor: 'software', vendorLabel: 'CPU (Logiciel)' };
  }
  const lower = combined.toLowerCase();
  if (/\b(nvidia|geforce|quadro|tesla|rtx|gtx)\b/.test(lower)) {
    return { vendor: 'nvidia', vendorLabel: 'NVIDIA' };
  }
  if (/\b(amd|radeon|firepro)\b|\bati\s/.test(lower)) {
    return { vendor: 'amd', vendorLabel: 'AMD' };
  }
  if (/\b(intel|iris|uhd graphics|hd graphics)\b|\barc[\s(]/.test(lower)) {
    return { vendor: 'intel', vendorLabel: 'Intel' };
  }
  if (/\bapple\b/.test(lower)) {
    return { vendor: 'apple', vendorLabel: 'Apple' };
  }
  return { vendor: 'unknown', vendorLabel: 'GPU' };
}

/**
 * Pure parser for WebGL UNMASKED_RENDERER_WEBGL / UNMASKED_VENDOR_WEBGL strings.
 */
export function parseWebGLGpuInfo(rawRenderer: string, rawVendor: string): DetectedGpuInfo {
  const safeRenderer = (rawRenderer || '').trim();
  const safeVendor = (rawVendor || '').trim();

  if (!safeRenderer && !safeVendor) {
    return {
      displayName: 'Carte graphique non détectée',
      vendor: 'unknown',
      vendorLabel: 'Inconnu',
      backend: null,
      isHardwareAccelerated: false,
      rawRenderer: safeRenderer,
      rawVendor: safeVendor,
    };
  }

  const combined = `${safeVendor} ${safeRenderer}`;
  const isSoftware = SOFTWARE_GPU_REGEX.test(combined);
  const backend = extractGraphicsBackend(safeRenderer);
  const { vendor, vendorLabel } = detectVendor(combined, isSoftware);

  let displayName: string;
  if (isSoftware) {
    if (/swiftshader/i.test(combined)) {
      displayName = 'SwiftShader (Rendu logiciel CPU)';
    } else if (/microsoft basic render/i.test(combined)) {
      displayName = 'Microsoft Basic Render (Logiciel CPU)';
    } else if (/llvmpipe/i.test(combined)) {
      displayName = 'llvmpipe (Rendu logiciel CPU)';
    } else {
      displayName = `${cleanGpuDeviceName(safeRenderer) || 'Rendu logiciel'} (CPU)`;
    }
  } else {
    displayName = cleanGpuDeviceName(safeRenderer) || safeRenderer || safeVendor;
  }

  return {
    displayName,
    vendor,
    vendorLabel,
    backend,
    isHardwareAccelerated: !isSoftware,
    rawRenderer: safeRenderer,
    rawVendor: safeVendor,
  };
}

let cachedGpuInfo: DetectedGpuInfo | null = null;

/**
 * Probes the active WebGL GPU once (requesting high-performance GPU) and caches the result.
 * Immediately disposes the temporary WebGL probe context to prevent context leaks.
 */
export function detectActiveGpuInfo(): DetectedGpuInfo {
  if (cachedGpuInfo) return cachedGpuInfo;

  if (typeof document === 'undefined') {
    return parseWebGLGpuInfo('', '');
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const attrs: WebGLContextAttributes = {
      powerPreference: 'high-performance',
      antialias: false,
      depth: false,
      stencil: false,
      failIfMajorPerformanceCaveat: false,
    };
    const gl =
      (canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', attrs) as WebGLRenderingContext | null);

    if (!gl) {
      cachedGpuInfo = parseWebGLGpuInfo('', '');
      return cachedGpuInfo;
    }

    let rawRenderer = '';
    let rawVendor = '';
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugExt) {
      rawRenderer = String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '');
      rawVendor = String(gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL) || '');
    }
    if (!rawRenderer) {
      rawRenderer = String(gl.getParameter(gl.RENDERER) || '');
    }
    if (!rawVendor) {
      rawVendor = String(gl.getParameter(gl.VENDOR) || '');
    }

    gl.getExtension('WEBGL_lose_context')?.loseContext();

    cachedGpuInfo = parseWebGLGpuInfo(rawRenderer, rawVendor);
    return cachedGpuInfo;
  } catch {
    cachedGpuInfo = parseWebGLGpuInfo('', '');
    return cachedGpuInfo;
  }
}

export function clearCachedGpuInfoForTests(): void {
  cachedGpuInfo = null;
}
