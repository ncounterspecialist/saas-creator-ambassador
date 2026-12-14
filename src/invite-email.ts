import type { ApplicationStatus } from './invite-store';

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

const BRAND = 'Lush Hair Africa';
const PROGRAM = 'Brand Invite Demo';
const VYRAL_URL = 'https://vyral.co.in';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function emailShell(args: {
  eyebrow: string;
  title: string;
  intro: string;
  bodyHtml: string;
  footerNote: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(args.title)}</title>
</head>
<body style="margin:0;padding:0;background:#f7eef2;font-family:Georgia,'Times New Roman',serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7eef2;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #f0d6e2;">
          <tr>
            <td style="background:linear-gradient(135deg,#f06292 0%,#c2185b 100%);padding:28px 32px;">
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:rgba(255,255,255,0.85);">${esc(args.eyebrow)}</p>
              <h1 style="margin:10px 0 0;font-size:28px;line-height:1.2;color:#ffffff;">${esc(args.title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 20px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#3b2430;">${args.intro}</p>
              ${args.bodyHtml}
              <p style="margin:28px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#8a6b78;">${esc(args.footerNote)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 28px;border-top:1px solid #f0d6e2;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#a07f8c;">
              Sent by Vyral for the ${esc(PROGRAM)}.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function stepList(items: string[]): string {
  const rows = items
    .map(
      (item, index) => `<tr>
      <td style="padding:0 0 14px;vertical-align:top;width:36px;">
        <div style="width:28px;height:28px;border-radius:999px;background:#fce4ec;color:#c2185b;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;line-height:28px;text-align:center;">${index + 1}</div>
      </td>
      <td style="padding:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#3b2430;">${item}</td>
    </tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 4px;">${rows}</table>`;
}

function ctaButton(label: string, href: string): string {
  return `<p style="margin:24px 0 8px;">
    <a href="${esc(href)}" style="display:inline-block;background:#f06292;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;padding:14px 22px;border-radius:999px;">${esc(label)}</a>
  </p>`;
}

export function statusEmail(status: ApplicationStatus, application: { fullName: string; email: string }): EmailMessage | null {
  if (status === 'Pending') return null;
  const name = application.fullName.trim() || 'there';
  const safeName = esc(name);
  const safeEmail = esc(application.email.trim());
  const footerNote = `This is a sample program for the ${BRAND} team.`;

  if (status === 'Approved') {
    const subject = `You're in — next steps for the ${BRAND} creator program`;
    const text = [
      `Hello ${name},`,
      '',
      `Great news — your ${PROGRAM} application for ${BRAND} is approved.`,
      '',
      'Next steps to finish the partnership on Vyral:',
      '',
      `1. Open Vyral on the web at ${VYRAL_URL}.`,
      `2. Sign in with this exact email: ${application.email}`,
      '3. Go to Earning Opportunities.',
      `4. Find ${BRAND} and request the partnership.`,
      '5. The brand can approve the request automatically when it matches your application.',
      '',
      `Commission in this sample program is a flat 10%.`,
      '',
      footerNote,
    ].join('\n');
    const html = emailShell({
      eyebrow: BRAND,
      title: "You're approved",
      intro: `Hello ${safeName}, your ${esc(PROGRAM)} application is approved. Finish the partnership on Vyral with the steps below.`,
      bodyHtml: [
        stepList([
          `Open <a href="${VYRAL_URL}" style="color:#c2185b;text-decoration:none;font-weight:700;">Vyral</a> on the web.`,
          `Sign in with <strong style="color:#c2185b;">${safeEmail}</strong> — it must match this application.`,
          'Open <strong>Earning Opportunities</strong>.',
          `Find <strong>${esc(BRAND)}</strong> and request the partnership.`,
          'When the request arrives, the brand can approve it automatically if it matches your application.',
        ]),
        `<div style="margin:8px 0 0;padding:16px 18px;border-radius:14px;background:#fff7fa;border:1px solid #f0d6e2;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#3b2430;">
          <strong style="color:#c2185b;">Sample commission:</strong> flat 10% on every qualifying order.
        </div>`,
        ctaButton('Open Vyral', VYRAL_URL),
      ].join(''),
      footerNote,
    });
    return { to: application.email, subject, text, html };
  }

  if (status === 'Waitlisted') {
    const subject = `You're on the waitlist for ${BRAND}`;
    const text = [
      `Hello ${name},`,
      '',
      `Your ${PROGRAM} application is on the waitlist.`,
      `The ${BRAND} team will write if a place opens.`,
      '',
      footerNote,
    ].join('\n');
    const html = emailShell({
      eyebrow: BRAND,
      title: "You're on the waitlist",
      intro: `Hello ${safeName}, thanks for applying. Your application is waitlisted for now.`,
      bodyHtml: `<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#3b2430;">The ${esc(BRAND)} team will email you again if a place opens. No action is needed on Vyral yet.</p>`,
      footerNote,
    });
    return { to: application.email, subject, text, html };
  }

  const subject = `Update on your ${BRAND} creator application`;
  const text = [
    `Hello ${name},`,
    '',
    `Your ${PROGRAM} application was not approved this time.`,
    '',
    footerNote,
  ].join('\n');
  const html = emailShell({
    eyebrow: BRAND,
    title: 'Application update',
    intro: `Hello ${safeName}, thank you for your interest in ${esc(BRAND)}.`,
    bodyHtml: `<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#3b2430;">Your application was not approved this time. You do not need to take any further steps in Vyral for this sample program.</p>`,
    footerNote,
  });
  return { to: application.email, subject, text, html };
}

export type CloudflareEmail = {
  send(message: {
    to: string;
    from: { email: string; name: string };
    subject: string;
    text: string;
    html?: string;
  }): Promise<{ messageId?: string }>;
};

export async function sendStatusEmail(
  message: EmailMessage,
  env: { EMAIL?: CloudflareEmail; EMAIL_FROM?: string },
): Promise<{ sent: boolean; detail: string }> {
  const from = env.EMAIL_FROM?.trim() ?? '';
  if (!env.EMAIL || !from) {
    return { sent: false, detail: 'Email is not configured. Use Send Email to User.' };
  }
  try {
    await env.EMAIL.send({
      to: message.to,
      from: { email: from, name: 'Vyral' },
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Email delivery failed.';
    return { sent: false, detail: `${reason} Use Send Email to User.` };
  }
  return { sent: true, detail: 'Email sent.' };
}
