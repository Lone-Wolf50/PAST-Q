import { Router, Request, Response } from 'express';
import https from 'https';
import crypto from 'crypto';
import { supabase } from '../lib/supabase';
import { protect, AuthRequest } from '../middleware/auth';
import { notifyTelegram } from '../lib/telegram';

const router = Router();

const PLAN_PRICES: Record<string, number> = {
  basic: 10,   // GH₵10.00
  plus:  25,   // GH₵25.00
  pro:   50,   // GH₵50.00
};

// ─── Fee calculation (GHS) ──────────────────────────────────────────────────
// Paystack charges 1.95% + GHS 0.50 (capped at GHS 2,000)
// We gross up so the client absorbs the fee
function addPaystackFee(amountGHS: number) {
  const percentageFee = 0.0195;
  const flatFee = 0.50;
  const cap = 2000;

  const grossed = (amountGHS + flatFee) / (1 - percentageFee);
  const fee = Math.min(grossed - amountGHS, cap);
  const total = amountGHS + fee;

  return {
    originalAmount: amountGHS,
    fee: parseFloat(fee.toFixed(2)),
    totalCharged: parseFloat(total.toFixed(2)),
    totalInKobo: Math.round(total * 100), // Paystack uses pesewas (×100)
  };
}

function paystackRequest<T = any>(
  method: 'GET' | 'POST',
  path: string,
  body?: string
): Promise<T> {
  return new Promise((resolve, reject) => {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) {
      reject(new Error('PAYSTACK_SECRET_KEY is not configured.'));
      return;
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${secret}`,
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = String(Buffer.byteLength(body));
    }

    const req = https.request(
      {
        hostname: 'api.paystack.co',
        port: 443,
        path,
        method,
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(data) as T);
          } catch {
            reject(new Error(`Invalid JSON response from Paystack (${res.statusCode}).`));
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function calculatePlanExpiry(plan: string): Date {
  const planExpiresAt = new Date();
  if (plan.toLowerCase() === 'basic') {
    planExpiresAt.setDate(planExpiresAt.getDate() + 7);
  } else {
    planExpiresAt.setMonth(planExpiresAt.getMonth() + 1);
  }
  return planExpiresAt;
}

/**
 * Atomically records a successful Paystack transaction, upgrades the user's plan,
 * and sends admin/student/Telegram notifications exactly once per reference.
 */
export async function fulfillSuccessfulPayment(params: {
  reference: string;
  userId?: string;
  plan?: string;
  amountInKobo: number;
  source: 'verify' | 'webhook' | 'admin';
}): Promise<{ alreadyProcessed: boolean; plan: string; planExpires: string }> {
  const { reference, amountInKobo, source } = params;
  let { userId, plan } = params;

  // Look up any existing transaction row (e.g. pending row created at /initialize)
  const { data: existingTx, error: lookupErr } = await supabase
    .from('upsa_transactions')
    .select('id, status, user_id, plan, amount')
    .eq('reference', reference)
    .maybeSingle();

  if (lookupErr) {
    throw new Error(`Transaction lookup failed: ${lookupErr.message}`);
  }

  userId = userId || existingTx?.user_id;
  plan = (plan || existingTx?.plan || '').toLowerCase();

  if (!userId || !plan || !PLAN_PRICES[plan]) {
    throw new Error(`Missing or invalid payment metadata (user_id=${userId}, plan=${plan}) for reference ${reference}`);
  }

  const planExpiresAt = calculatePlanExpiry(plan);
  const planExpiresIso = planExpiresAt.toISOString();
  const amountGHS = amountInKobo / 100;

  if (existingTx?.status === 'success') {
    // Ensure user plan is in sync in case a previous attempt failed after inserting tx
    await supabase
      .from('upsa_users')
      .update({
        plan,
        plan_expires: planExpiresIso,
        original_plan: null,
        temp_plan_expires_at: null,
      })
      .eq('id', userId)
      .eq('plan', 'free');

    return { alreadyProcessed: true, plan, planExpires: planExpiresIso };
  }

  if (existingTx) {
    // Atomic transition from pending/failed -> success so concurrent webhook & verify only notify once
    const { data: updatedTx, error: updateTxErr } = await supabase
      .from('upsa_transactions')
      .update({
        plan,
        amount: amountGHS,
        status: 'success',
      })
      .eq('reference', reference)
      .neq('status', 'success')
      .select('id')
      .maybeSingle();

    if (updateTxErr) {
      throw new Error(`Failed to update transaction: ${updateTxErr.message}`);
    }

    if (!updatedTx) {
      return { alreadyProcessed: true, plan, planExpires: planExpiresIso };
    }
  } else {
    const { error: insertTxErr } = await supabase
      .from('upsa_transactions')
      .insert({
        user_id: userId,
        reference,
        plan,
        amount: amountGHS,
        status: 'success',
      });

    if (insertTxErr) {
      // Unique violation means a concurrent request just inserted this reference
      if (insertTxErr.code === '23505') {
        return { alreadyProcessed: true, plan, planExpires: planExpiresIso };
      }
      throw new Error(`Failed to insert transaction: ${insertTxErr.message}`);
    }
  }

  // Upgrade user's plan and clear any temporary plan data
  const { error: userUpdateErr } = await supabase
    .from('upsa_users')
    .update({
      plan,
      plan_expires: planExpiresIso,
      original_plan: null,
      temp_plan_expires_at: null,
    })
    .eq('id', userId);

  if (userUpdateErr) {
    throw new Error(`Failed to update user plan: ${userUpdateErr.message}`);
  }

  // Notifications (best-effort; do not fail fulfillment if a notification fails)
  const sourceLabel =
    source === 'webhook' ? ' (Webhook)' : source === 'admin' ? ' (Admin Verified)' : '';

  await Promise.allSettled([
    supabase.from('upsa_admin_notifications').insert({
      title: `New Subscription Payment${sourceLabel}`,
      message: `User upgraded to ${plan} plan. Reference: ${reference}`,
      is_read: false,
    }),
    supabase.from('upsa_notifications').insert({
      user_id: userId,
      title: 'Subscription Upgraded',
      description: `Congratulations! Your account has been upgraded to the ${plan} plan.`,
      type: 'payment',
    }),
    notifyTelegram(
      `💰 *Payment Received${sourceLabel}*\n━━━━━━━━━━━━━━━\n💵 GH₵ ${amountGHS.toFixed(2)}\n📋 Upgraded to ${plan}\n🔖 Ref: ${reference}\n📅 ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
    ),
  ]);

  return { alreadyProcessed: false, plan, planExpires: planExpiresIso };
}

/**
 * Verifies a transaction directly with Paystack and fulfills it if successful.
 */
export async function verifyAndFulfillPaystackReference(
  reference: string,
  source: 'verify' | 'admin' = 'verify'
) {
  const parsed = await paystackRequest<{
    status: boolean;
    message?: string;
    data?: {
      status: string;
      amount: number;
      currency?: string;
      reference: string;
      customer?: { email?: string };
      metadata?: { user_id?: string; plan?: string };
    };
  }>('GET', `/transaction/verify/${encodeURIComponent(reference)}`);

  if (!parsed.status || parsed.data?.status !== 'success') {
    const err = new Error(parsed.message || 'Payment verification failed.');
    (err as any).statusCode = 400;
    throw err;
  }

  let userId = parsed.data.metadata?.user_id;
  const plan = parsed.data.metadata?.plan;

  // Fallback: if metadata is missing user_id (e.g. direct Paystack payment link), match by customer email
  if (!userId && parsed.data.customer?.email) {
    const { data: matchedUser } = await supabase
      .from('upsa_users')
      .select('id')
      .ilike('email', parsed.data.customer.email)
      .maybeSingle();
    if (matchedUser) {
      userId = matchedUser.id;
    }
  }

  return fulfillSuccessfulPayment({
    reference,
    userId,
    plan,
    amountInKobo: parsed.data.amount,
    source,
  });
}

/**
 * Fetches recent successful transactions from Paystack and fulfills any
 * that are missing or still pending in upsa_transactions.
 */
export async function syncRecentPaystackTransactions(perPage = 100) {
  const parsed = await paystackRequest<{
    status: boolean;
    message?: string;
    data?: Array<{
      reference: string;
      status: string;
      amount: number;
      customer?: { email?: string };
      metadata?: { user_id?: string; plan?: string };
    }>;
  }>('GET', `/transaction?status=success&perPage=${perPage}`);

  if (!parsed.status || !Array.isArray(parsed.data)) {
    throw new Error(parsed.message || 'Failed to fetch transactions from Paystack.');
  }

  let synced = 0;
  let alreadySynced = 0;
  let skipped = 0;
  const syncedRefs: string[] = [];

  for (const tx of parsed.data) {
    if (tx.status !== 'success' || !tx.reference) {
      skipped++;
      continue;
    }

    let userId = tx.metadata?.user_id;
    const plan = tx.metadata?.plan;

    if (!userId && tx.customer?.email) {
      const { data: matchedUser } = await supabase
        .from('upsa_users')
        .select('id')
        .ilike('email', tx.customer.email)
        .maybeSingle();
      if (matchedUser) {
        userId = matchedUser.id;
      }
    }

    if (!userId || !plan || !PLAN_PRICES[plan.toLowerCase()]) {
      skipped++;
      continue;
    }

    try {
      const result = await fulfillSuccessfulPayment({
        reference: tx.reference,
        userId,
        plan,
        amountInKobo: tx.amount,
        source: 'admin',
      });
      if (result.alreadyProcessed) {
        alreadySynced++;
      } else {
        synced++;
        syncedRefs.push(tx.reference);
      }
    } catch {
      skipped++;
    }
  }

  return { synced, alreadySynced, skipped, syncedRefs, totalChecked: parsed.data.length };
}

// --- INITIALIZE PAYMENT ---
// Creates a Paystack payment session, logs a pending transaction, and returns checkout details
router.post('/initialize', protect, async (req: AuthRequest, res: Response) => {
  const { plan, callback_url } = req.body;
  const user = req.user!;

  const normalizedPlan = typeof plan === 'string' ? plan.toLowerCase() : '';
  if (!normalizedPlan || !PLAN_PRICES[normalizedPlan]) {
    res.status(400).json({ error: 'Invalid plan selected.' });
    return;
  }

  const { totalInKobo, fee, totalCharged } = addPaystackFee(PLAN_PRICES[normalizedPlan]);

  // Build safe callback_url so hosted checkout redirect always returns to /upgrade with ?reference=...
  let resolvedCallbackUrl = `${process.env.FRONTEND_URL || 'https://pastqhub.com'}/upgrade?plan=${normalizedPlan}`;
  if (typeof callback_url === 'string' && /^https?:\/\//i.test(callback_url)) {
    resolvedCallbackUrl = callback_url;
  }

  const params = JSON.stringify({
    email: user.email,
    amount: totalInKobo,
    currency: 'GHS',
    callback_url: resolvedCallbackUrl,
    metadata: {
      user_id: user.id,
      plan: normalizedPlan,
      original_amount: PLAN_PRICES[normalizedPlan],
      paystack_fee: fee,
      total_charged: totalCharged,
      // Disable Paystack receipt emails/SMS so users receive no receipt
      send_email: false,
      send_sms: false,
    },
  });

  try {
    const parsed = await paystackRequest<{
      status: boolean;
      data?: {
        authorization_url: string;
        access_code: string;
        reference: string;
      };
    }>('POST', '/transaction/initialize', params);

    if (!parsed.status || !parsed.data?.reference) {
      res.status(500).json({ error: 'Failed to initialize payment.' });
      return;
    }

    // Record pending transaction immediately so no payment attempt is ever untracked
    const { error: pendingErr } = await supabase.from('upsa_transactions').insert({
      user_id: user.id,
      reference: parsed.data.reference,
      plan: normalizedPlan,
      amount: totalCharged,
      status: 'pending',
    });

    if (pendingErr) {
      console.error('⚠️ Failed to record pending transaction:', pendingErr.message);
    }

    res.status(200).json({
      authorization_url: parsed.data.authorization_url,
      access_code: parsed.data.access_code,
      reference: parsed.data.reference,
      email: user.email,
      totalInKobo,
      fee,
      totalCharged,
    });
  } catch (err) {
    console.error('❌ Payment initialization error:', err);
    res.status(500).json({ error: 'Payment gateway error.' });
  }
});

// --- VERIFY PAYMENT (Client callback or manual verify) ---
router.get('/verify/:reference', protect, async (req: AuthRequest, res: Response) => {
  const reference = String(req.params.reference || '').trim();
  if (!reference) {
    res.status(400).json({ error: 'Payment reference is required.' });
    return;
  }

  try {
    const result = await verifyAndFulfillPaystackReference(reference, 'verify');
    res.status(200).json({
      message: `Plan upgraded to ${result.plan} successfully.`,
      plan: result.plan,
      plan_expires: result.planExpires,
      already_processed: result.alreadyProcessed,
    });
  } catch (err: any) {
    console.error('❌ Payment verification error:', err?.message || err);
    const status = err?.statusCode || 500;
    res.status(status).json({ error: err?.message || 'Payment verification failed.' });
  }
});

// ─── WEBHOOK (Paystack calls this) ──────────────────────────────────────────
router.post('/webhook', async (req: Request, res: Response) => {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  const signatureHeader = req.headers['x-paystack-signature'];
  const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;

  if (!secret || !signature) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  // Hash the exact raw request bytes when available (express.raw in index.ts)
  let rawPayload: Buffer | string;
  let event: any;

  try {
    if (Buffer.isBuffer(req.body)) {
      rawPayload = req.body;
      event = JSON.parse(req.body.toString('utf8'));
    } else if (typeof req.body === 'string') {
      rawPayload = req.body;
      event = JSON.parse(req.body);
    } else {
      rawPayload = JSON.stringify(req.body);
      event = req.body;
    }
  } catch {
    res.status(400).json({ error: 'Invalid webhook payload.' });
    return;
  }

  const expectedHash = crypto
    .createHmac('sha512', secret)
    .update(rawPayload)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHash, 'utf8');
  const actualBuf = Buffer.from(signature, 'utf8');

  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    console.warn('⚠️ Paystack webhook signature mismatch');
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  if (event?.event === 'charge.success' && event?.data?.reference) {
    try {
      const reference: string = event.data.reference;
      const metadata = event.data.metadata || {};
      let userId: string | undefined = metadata.user_id;
      const plan: string | undefined = metadata.plan;

      if (!userId && event.data.customer?.email) {
        const { data: matchedUser } = await supabase
          .from('upsa_users')
          .select('id')
          .ilike('email', event.data.customer.email)
          .maybeSingle();
        if (matchedUser) {
          userId = matchedUser.id;
        }
      }

      await fulfillSuccessfulPayment({
        reference,
        userId,
        plan,
        amountInKobo: event.data.amount,
        source: 'webhook',
      });
    } catch (err) {
      console.error('❌ Webhook fulfillment error:', err);
      // Return 500 so Paystack retries the webhook
      res.status(500).json({ error: 'Failed to process webhook.' });
      return;
    }
  }

  res.sendStatus(200);
});

export default router;
