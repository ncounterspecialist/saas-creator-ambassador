import assert from 'node:assert/strict';
import test from 'node:test';

import { sendStatusEmail, statusEmail } from '../invite-email.js';

const message = {
  to: 'ada@example.com',
  subject: 'Approved',
  text: 'You are approved.',
  html: '<p>You are approved.</p>',
};

test('approved status email includes numbered Vyral test steps', () => {
  const email = statusEmail('Approved', { fullName: 'Ada Creator', email: 'ada@example.com' });
  assert.ok(email);
  assert.match(email.subject, /You're in/);
  assert.match(email.text, /Sign in with this exact email: ada@example.com/);
  assert.match(email.text, /Earning Opportunities/);
  assert.match(email.text, /https:\/\/vyral\.co\.in/);
  assert.match(email.html, /You're approved/);
  assert.match(email.html, /ada@example.com/);
  assert.match(email.html, /Earning Opportunities/);
  assert.match(email.html, /Open Vyral/);
  assert.equal(email.text.includes('creator app'), false);
  assert.equal(email.html.includes('creator app'), false);
});

test('status email is sent through the Cloudflare email binding', async () => {
  let sent: unknown = null;
  const result = await sendStatusEmail(message, {
    EMAIL_FROM: 'no-reply@vyral.co.in',
    EMAIL: {
      async send(input) {
        sent = input;
        return { messageId: 'msg-1' };
      },
    },
  });
  assert.equal(result.sent, true);
  assert.deepEqual(sent, {
    to: 'ada@example.com',
    from: { email: 'no-reply@vyral.co.in', name: 'Vyral' },
    subject: 'Approved',
    text: 'You are approved.',
    html: '<p>You are approved.</p>',
  });
});

test('status email keeps the preview when Cloudflare email is missing', async () => {
  const result = await sendStatusEmail(message, {});
  assert.equal(result.sent, false);
  assert.match(result.detail, /not configured/);
});
