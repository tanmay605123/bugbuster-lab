import { useEffect } from 'react';

/**
 * Dynamically injects route-specific JSON-LD structured data into <head>
 * for SoftwareApplication, FAQPage, Article, and BreadcrumbList schemas.
 */
export default function SeoJsonLd({ schema }) {
  useEffect(() => {
    if (!schema) return undefined;
    const scriptId = 'bb-route-jsonld';
    let el = document.getElementById(scriptId);
    if (!el) {
      el = document.createElement('script');
      el.id = scriptId;
      el.type = 'application/ld+json';
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(schema);
    return () => {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [schema]);

  return null;
}
