/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SITE_URL?: string;
  readonly PUBLIC_QUOTE_WEBHOOK?: string;
  readonly PUBLIC_APPLY_WEBHOOK?: string;
  readonly PUBLIC_TURNSTILE_SITEKEY?: string;
  readonly PUBLIC_PLAUSIBLE_DOMAIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  plausible?: (evenement: string, options?: { props?: Record<string, string | number> }) => void;
  turnstile?: {
    render: (cible: string | HTMLElement, options: Record<string, unknown>) => string;
    reset: (id?: string) => void;
  };
}
