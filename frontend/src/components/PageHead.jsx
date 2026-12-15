import { useEffect } from 'react';

const BASE_URL = 'https://bugbuster-lab.vercel.app';

function upsertMeta(selector, createAttrs, content) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    Object.entries(createAttrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/**
 * Updates per-route <title>, meta description, canonical URL, and robots directive.
 */
export default function PageHead({
  title,
  description,
  path = '/',
  noindex = false,
}) {
  useEffect(() => {
    const fullUrl = `${BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
    if (title) document.title = title;
    if (description) {
      upsertMeta('meta[name="description"]', { name: 'description' }, description);
      upsertMeta('meta[property="og:description"]', { property: 'og:description' }, description);
      upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description);
    }
    if (title) {
      upsertMeta('meta[property="og:title"]', { property: 'og:title' }, title);
      upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
    }
    upsertMeta('meta[property="og:url"]', { property: 'og:url' }, fullUrl);
    upsertLink('canonical', fullUrl);
    upsertMeta(
      'meta[name="robots"]',
      { name: 'robots' },
      noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'
    );
  }, [title, description, path, noindex]);

  return null;
}
