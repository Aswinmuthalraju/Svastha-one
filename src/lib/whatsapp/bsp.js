import { config } from '../../config.js';

/**
 * Generic Business Solution Provider adapter.
 * POSTs JSON { to, text, template, language } with a bearer key to BSP_SEND_URL.
 * Every BSP (Interakt, WATI, Gupshup) has its own payload shape: adapt `payload` below to the
 * provider you sign with. Approved template names and categories (utility) are set up in the BSP.
 */
export const bspProvider = {
  name: 'bsp',
  async send({ to, body, template, lang, mediaUrl }) {
    const { sendUrl, apiKey } = config.whatsapp;
    if (!sendUrl || !apiKey) throw new Error('BSP_SEND_URL and BSP_API_KEY are not set');
    const payload = { to: to.replace('+', ''), text: body, template, language: lang, ...(mediaUrl ? { mediaUrl } : {}) };
    const res = await fetch(sendUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000)
    });
    if (!res.ok) throw new Error(`BSP responded ${res.status}`);
    const data = await res.json().catch(() => ({}));
    return { id: data.id ?? data.messageId ?? null };
  }
};
