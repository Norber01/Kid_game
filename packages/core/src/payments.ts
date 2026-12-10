import type { PaymentGateway } from './store';

/**
 * A pretend payment provider for the demo, the emulator and tests: every
 * payment "succeeds". Cloud Functions only use it inside the emulator.
 */
export function testGateway(checkoutPage?: string): PaymentGateway {
  return {
    method: 'test',
    async initialize({ reference, amountPesewas, callbackUrl }) {
      const q = new URLSearchParams({ reference, amount: String(amountPesewas), back: callbackUrl });
      // Our own pretend checkout page, on the same site the payer came from.
      const page = checkoutPage ?? new URL('/pay/', callbackUrl).href;
      return { authorizationUrl: `${page}?${q}` };
    },
    async verify() {
      return { status: 'success', amountPesewas: Number.MAX_SAFE_INTEGER, currency: 'GHS' };
    },
  };
}
