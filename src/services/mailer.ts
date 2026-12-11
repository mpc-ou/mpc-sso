import type { Bindings } from '../env';

export async function sendMail(env: Bindings, to: string, subject: string, html: string) {
  if (!env.RESEND_API_KEY) {
    console.log(`[mail:dev] to=${to} subject=${subject}\n${html}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to, subject, html }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}
