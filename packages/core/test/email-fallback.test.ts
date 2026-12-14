import { afterEach, expect, it, vi } from 'vitest';
import { emailTransport, setEmailTransport } from '../src/notification/index.ts';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  setEmailTransport(null);
});

it('FR9 keeps local email previews in development', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('RESEND_API_KEY', '');
  vi.stubEnv('EMAIL_FROM', '');
  const preview = vi.spyOn(console, 'log').mockImplementation(() => {});
  await emailTransport().send({ to: 'preview@example.test', subject: 'Preview', text: 'Local message' });
  expect(preview).toHaveBeenCalledWith(expect.stringContaining('Local message'));
});
