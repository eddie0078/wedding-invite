import type { PublicInvitation } from '@wedding/shared';
import { resolvePublicBaseUrl } from '../config.js';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toAbsoluteUrl(baseOrigin: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalizedBase = baseOrigin.replace(/\/+$/, '');
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${normalizedBase}${normalizedPath}`;
}

/**
 * Injects dynamic Open Graph and Twitter Card <meta> tags into the production
 * client/dist/index.html for /invite/:slug so link previews show couple names,
 * date/venue description, and cover photo with absolute URLs (required by
 * WhatsApp, iMessage, and social crawlers).
 */
export function renderInviteHtml(
  indexHtml: string,
  invitation: PublicInvitation | null,
  origin?: string,
): string {
  if (!invitation) {
    return indexHtml;
  }

  const title = `${invitation.partner1Name} & ${invitation.partner2Name} — Wedding Invitation`;

  const descParts: string[] = [];
  if (invitation.tagline) descParts.push(invitation.tagline);
  if (invitation.weddingDate) descParts.push(invitation.weddingDate);
  if (invitation.venueName) descParts.push(invitation.venueName);
  const description =
    descParts.join(' · ') ||
    `You are warmly invited to celebrate the wedding of ${invitation.partner1Name} & ${invitation.partner2Name}.`;

  const coverSlide =
    (invitation.ogCoverSlideId
      ? invitation.slides.find((s) => s.id === invitation.ogCoverSlideId)
      : undefined) ?? invitation.slides[0];

  const cleanOrigin = (origin?.trim() || resolvePublicBaseUrl()).replace(/\/+$/, '');
  const ogUrl = toAbsoluteUrl(cleanOrigin, `/invite/${encodeURIComponent(invitation.slug)}`);
  const ogImage = coverSlide ? toAbsoluteUrl(cleanOrigin, coverSlide.imageFullUrl) : '';

  const metaTags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(ogUrl)}" />`,
    ...(ogImage
      ? [
          `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`,
          ...(coverSlide?.width
            ? [`<meta property="og:image:width" content="${coverSlide.width}" />`]
            : []),
          ...(coverSlide?.height
            ? [`<meta property="og:image:height" content="${coverSlide.height}" />`]
            : []),
        ]
      : []),
    `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`,
    ...(ogImage ? [`<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`] : []),
  ].join('\n    ');

  let html = indexHtml.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlAttr(title)}</title>`,
  );

  if (html.includes('</head>')) {
    html = html.replace('</head>', `    ${metaTags}\n  </head>`);
  } else {
    html = `${metaTags}\n${html}`;
  }

  return html;
}
