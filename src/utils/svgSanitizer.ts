/**
 * Sanitizador leve e determinístico de SVG inline para questões visuais do MAPA (visual_svg).
 * Funciona tanto em Node ESM (Vercel/Express) quanto no navegador sem dependências externas.
 * Remove scripts, manipuladores de evento, foreignObject, referências externas e URIs perigosas.
 */

const FORBIDDEN_SVG_PAYLOAD_PATTERNS: RegExp[] = [
  /<\s*script\b/i,
  /<\s*foreignobject\b/i,
  /<\s*iframe\b/i,
  /<\s*object\b/i,
  /<\s*embed\b/i,
  /<\s*link\b/i,
  /<\s*meta\b/i,
  /<\s*base\b/i,
  /\bon[a-z]+\s*=/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
  /@import\b/i,
  /expression\s*\(/i,
];

/**
 * Sanitiza uma string SVG inline preservando primitivas vetoriais pedagógicas
 * (dados, frações, retas numéricas, polígonos e gráficos).
 */
export function sanitizeInlineSvg(rawSvg?: string | null): string {
  if (typeof rawSvg !== 'string') return '';
  const trimmed = rawSvg.trim();
  if (!trimmed) return '';

  // Extrai exclusivamente o primeiro bloco <svg ...>...</svg>
  const svgMatch = trimmed.match(/<svg\b[\s\S]*?<\/svg>/i);
  if (!svgMatch) return '';

  let sanitized = svgMatch[0];

  // Remove comentários, instruções XML e DOCTYPE
  sanitized = sanitized
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '');

  // Remove elementos ativos ou perigosos (com ou sem tag de fechamento)
  const dangerousBlockTags = [
    'script',
    'foreignObject',
    'iframe',
    'object',
    'embed',
    'applet',
    'form',
    'input',
    'button',
    'textarea',
    'select',
    'link',
    'meta',
    'base',
    'style',
  ];
  for (const tag of dangerousBlockTags) {
    const pairRegex = new RegExp(`<\\s*${tag}\\b[\\s\\S]*?<\\/\\s*${tag}\\s*>`, 'gi');
    const selfRegex = new RegExp(`<\\s*${tag}\\b[^>]*\\/?>`, 'gi');
    sanitized = sanitized.replace(pairRegex, '').replace(selfRegex, '');
  }

  // Remove qualquer atributo de evento on* (ex.: onload, onclick, onerror)
  sanitized = sanitized.replace(
    /\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ''
  );

  // Restringe href / xlink:href / src apenas a fragmentos internos (#id)
  sanitized = sanitized.replace(
    /\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_full, dQuoted: string | undefined, sQuoted: string | undefined, bare: string | undefined) => {
      const value = (dQuoted ?? sQuoted ?? bare ?? '').trim();
      if (/^#[a-zA-Z0-9_-]+$/.test(value)) {
        return ` href="${value}"`;
      }
      return '';
    }
  );

  // Neutraliza valores perigosos em atributos style inline
  sanitized = sanitized.replace(
    /\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_full, dQuoted: string | undefined, sQuoted: string | undefined) => {
      const value = dQuoted ?? sQuoted ?? '';
      if (/(?:javascript|vbscript|expression\s*\(|@import|url\s*\()/i.test(value)) {
        return '';
      }
      return ` style="${value}"`;
    }
  );

  sanitized = sanitized.trim();
  if (!/^<svg\b/i.test(sanitized) || !/<\/svg>$/i.test(sanitized)) {
    return '';
  }

  return sanitized;
}

/**
 * Valida se o SVG fornecido é estruturalmente válido e livre de payloads ativos proibidos.
 */
export function isSafeInlineSvg(rawSvg?: string | null): boolean {
  if (typeof rawSvg !== 'string') return false;
  const trimmed = rawSvg.trim();
  if (!trimmed || !/<svg\b[\s\S]*?<\/svg>/i.test(trimmed)) return false;

  for (const pattern of FORBIDDEN_SVG_PAYLOAD_PATTERNS) {
    if (pattern.test(trimmed)) {
      return false;
    }
  }

  // Bloqueia href/xlink:href externos (apenas #fragmento local é permitido)
  const hrefMatches = trimmed.matchAll(
    /\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi
  );
  for (const match of hrefMatches) {
    const value = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!/^#[a-zA-Z0-9_-]+$/.test(value)) {
      return false;
    }
  }

  const sanitized = sanitizeInlineSvg(trimmed);
  return sanitized.length > 0;
}
