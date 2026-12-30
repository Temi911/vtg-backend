const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('vtg-payments verifies signature, amount and buyer before marking paid', () => {
  const fn = read('supabase/functions/vtg-payments/index.ts');
  assert.match(fn, /HMAC[\s\S]*SHA-512/);
  assert.ok(fn.includes('x-paystack-signature'));
  assert.ok(fn.includes('Provider amount or currency does not match'));
  assert.ok(fn.includes('.eq("buyer_id", user.id)'));
  assert.ok(fn.includes('vtg_confirm_payment'));
  assert.ok(fn.includes('VTG-INS-'), 'inspection webhooks are forwarded');
  assert.ok(!/sk_(live|test)_[A-Za-z0-9]/.test(fn), 'no secret key in source');
});
test('payments ledger is read-only for buyers and idempotent', () => {
  const sql = read('supabase/migrations/20261229080000_vtg_payments_ledger.sql');
  assert.ok(sql.includes('enable row level security'));
  assert.ok(sql.includes('grant select on public.vtg_payments to authenticated'));
  assert.ok(sql.includes('vtg_payments_one_paid_per_order'));
  assert.ok(sql.includes("grant execute on function public.vtg_confirm_payment(uuid,text,numeric,timestamptz) to service_role"));
});
test('buyer orders show a Paystack pay button and the callback page exists', () => {
  assert.ok(read('vtg-buyer-orders-supabase.js').includes("vtg-payments/initialize"));
  const cb = read('payment-callback.html');
  assert.ok(cb.includes('vtg-payments/verify'));
});

test('buyer orders link a shipment to the Trade Atlas route view', () => {
  assert.ok(read('vtg-buyer-orders-supabase.js').includes('/trade-atlas.html?o='));
  const atlas = read('trade-atlas.html');
  assert.ok(atlas.includes("q.get('o')") && atlas.includes('VTGRoutePlanner'));
});
