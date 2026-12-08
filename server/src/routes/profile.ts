import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { supabase } from '../lib/supabase';
import { protect, AuthRequest } from '../middleware/auth';
import { invalidateCachedSession } from '../lib/redis';
import { deleteUserComplete } from '../lib/user-deletion';
import { notifyTelegram, notifyTelegramWithButtons, esc } from '../lib/telegram';

const router = Router();

// All profile routes require authentication
router.use(protect);

// --- GET MY PROFILE ---
router.get('/me', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  try {
    const { data: user, error } = await supabase
      .from('upsa_users')
      .select('id, full_name, email, plan, plan_expires, created_at, avatar_url, pdf_downloads_count, pdf_downloads_blocked_until, pdf_views_count, pdf_views_blocked_until')
      .eq('id', userId)
      .single();

    if (error || !user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    // Fetch AI usage count for the last 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { count: aiUsageCount } = await supabase
      .from('upsa_ai_queries')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', thirtyDaysAgo);

    res.status(200).json({ 
      user: {
        ...user,
        ai_usage_count: aiUsageCount || 0
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile.' });
  }
});

// --- UPDATE PROFILE ---
router.patch('/me', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { full_name } = req.body;

  if (full_name !== undefined && full_name.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }

  const updates: any = {};
  if (full_name !== undefined) updates.full_name = full_name.trim();
  if (req.body.avatar_url !== undefined) updates.avatar_url = req.body.avatar_url;

  try {
    const { data, error } = await supabase
      .from('upsa_users')
      .update(updates)
      .eq('id', userId)
      .select('id, full_name, email, plan, avatar_url')
      .single();

    if (error) throw error;
    invalidateCachedSession(userId).catch(() => {});

    res.status(200).json({ user: data });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

async function cleanupOldAvatars(userId: string, keepFileName?: string) {
  try {
    const { data: files } = await supabase.storage.from('avatars').list(userId);
    if (!files || files.length === 0) return;
    const toRemove = files
      .map((f) => f.name)
      .filter((name) => name && name !== keepFileName)
      .map((name) => `${userId}/${name}`);
    if (toRemove.length > 0) {
      await supabase.storage.from('avatars').remove(toRemove);
    }
  } catch (err) {
    console.warn('[Avatar cleanup] Non-fatal error:', err);
  }
}

// --- UPLOAD AVATAR ---
router.post('/me/avatar', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { avatar_base64 } = req.body;

  if (!avatar_base64 || typeof avatar_base64 !== 'string') {
    res.status(400).json({ error: 'Avatar data is required.' });
    return;
  }

  // Guard: max 7MB base64 string (~5MB image)
  if (avatar_base64.length > 7 * 1024 * 1024) {
    res.status(413).json({ error: 'Image is too large. Maximum size is 5MB.' });
    return;
  }

  try {
    // Safe parsing: avoid regex on huge strings (can cause V8 RangeError)
    const commaIdx = avatar_base64.indexOf(',');
    const semicolonIdx = avatar_base64.indexOf(';');
    if (
      !avatar_base64.startsWith('data:') ||
      commaIdx === -1 ||
      semicolonIdx === -1 ||
      semicolonIdx > commaIdx
    ) {
      res.status(400).json({ error: 'Invalid base64 image data.' });
      return;
    }

    const mimeType = avatar_base64.substring(5, semicolonIdx); // between 'data:' and ';'
    const base64Data = avatar_base64.substring(commaIdx + 1);
    const buffer = Buffer.from(base64Data, 'base64');
    const fileExtension = mimeType.split('/')[1]?.split('+')[0] || 'png';
    const filePath = `${userId}/avatar.${fileExtension}`;

    let { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, buffer, {
        contentType: mimeType,
        upsert: true,
      });

    if (uploadError) {
      await supabase.storage.createBucket('avatars', { public: true }).catch(() => {});
      const retry = await supabase.storage
        .from('avatars')
        .upload(filePath, buffer, {
          contentType: mimeType,
          upsert: true,
        });
      uploadError = retry.error;
    }

    let publicUrl: string;
    if (!uploadError) {
      const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
      // Bust the CDN cache by appending a timestamp query param
      publicUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
    } else if (avatar_base64.length <= 500_000) {
      // Fallback: persist compressed data URI directly if storage bucket upload fails
      publicUrl = avatar_base64;
    } else {
      res.status(500).json({ error: `Storage error: ${uploadError.message}` });
      return;
    }

    const { error: dbError } = await supabase
      .from('upsa_users')
      .update({ avatar_url: publicUrl })
      .eq('id', userId);

    if (dbError) {
      res.status(500).json({ error: `DB error: ${dbError.message}` });
      return;
    }

    // Remove any previous avatar files in storage (e.g. different extension)
    await cleanupOldAvatars(userId, !uploadError ? `avatar.${fileExtension}` : undefined);

    invalidateCachedSession(userId).catch(() => {});
    res.status(200).json({ avatar_url: publicUrl, message: 'Avatar updated successfully.' });
  } catch (err: any) {

    res.status(500).json({ error: err?.message || 'Failed to upload avatar.' });
  }
});

// --- DELETE AVATAR ---
router.delete('/me/avatar', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  try {
    await cleanupOldAvatars(userId);

    await supabase.from('upsa_users').update({ avatar_url: null }).eq('id', userId);
    invalidateCachedSession(userId).catch(() => {});
    res.status(200).json({ message: 'Avatar deleted successfully.' });
  } catch (err: any) {

    res.status(500).json({ error: 'Failed to delete avatar.' });
  }
});

// --- CHANGE PASSWORD ---
router.post('/me/change-password', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { current_password, new_password } = req.body;

  if (!current_password || !new_password) {
    res.status(400).json({ error: 'Both current and new password are required.' });
    return;
  }

  if (new_password.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }

  try {
    const { data: user, error } = await supabase
      .from('upsa_users')
      .select('password_hash')
      .eq('id', userId)
      .single();

    if (error || !user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const isMatch = await bcrypt.compare(current_password, user.password_hash);
    if (!isMatch) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    const password_hash = await bcrypt.hash(new_password, 12);

    await supabase
      .from('upsa_users')
      .update({ password_hash })
      .eq('id', userId);

    res.status(200).json({ message: 'Password changed successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password.' });
  }
});

const DELETION_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MIN_DELETION_REASON_LENGTH = 10;

interface DeletionEligibility {
  eligible: boolean;
  state: 'ready' | 'account_too_new' | 'pending' | 'rejected_cooldown';
  unlockAt: string | null;
  pendingRequest: { id: string; reason: string; created_at: string } | null;
}

async function getDeletionEligibility(userId: string): Promise<DeletionEligibility> {
  const [{ data: userRow }, { data: latestReq }] = await Promise.all([
    supabase
      .from('upsa_users')
      .select('created_at')
      .eq('id', userId)
      .single(),
    supabase
      .from('upsa_deletion_requests')
      .select('id, reason, status, reviewed_at, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const now = Date.now();

  if (latestReq?.status === 'pending') {
    return {
      eligible: false,
      state: 'pending',
      unlockAt: null,
      pendingRequest: {
        id: latestReq.id,
        reason: latestReq.reason,
        created_at: latestReq.created_at,
      },
    };
  }

  if (latestReq?.status === 'rejected' && latestReq.reviewed_at) {
    const rejectedAt = new Date(latestReq.reviewed_at).getTime();
    const unlockTime = rejectedAt + DELETION_COOLDOWN_MS;
    if (now < unlockTime) {
      return {
        eligible: false,
        state: 'rejected_cooldown',
        unlockAt: new Date(unlockTime).toISOString(),
        pendingRequest: null,
      };
    }
  }

  if (userRow?.created_at) {
    const createdAt = new Date(userRow.created_at).getTime();
    const unlockTime = createdAt + DELETION_COOLDOWN_MS;
    if (now < unlockTime) {
      return {
        eligible: false,
        state: 'account_too_new',
        unlockAt: new Date(unlockTime).toISOString(),
        pendingRequest: null,
      };
    }
  }

  return {
    eligible: true,
    state: 'ready',
    unlockAt: null,
    pendingRequest: null,
  };
}

function formatAccountAge(createdAtIso?: string | null): string {
  if (!createdAtIso) return 'Unknown';
  const diffMs = Math.max(0, Date.now() - new Date(createdAtIso).getTime());
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return days > 0 ? `${days}d ${hours}h` : `${hours}h`;
}

// --- GET DELETE ACCOUNT WORD ---
router.get('/delete-word', async (req: AuthRequest, res: Response) => {
  try {
    const words = ['PENCIL', 'ERASER', 'LAPTOP', 'CAMPUS', 'DEGREE', 'STUDENT', 'LIBRARY', 'EXAMS'];
    const word = words[Math.floor(Math.random() * words.length)] + '-' + Math.floor(1000 + Math.random() * 9000);
    const token = jwt.sign({ delete_word: word, id: req.user!.id }, process.env.JWT_SECRET!, { expiresIn: '15m' });
    const status = await getDeletionEligibility(req.user!.id);
    res.status(200).json({ word, token, status });
  } catch (err: any) {
    console.error('[GET /profile/delete-word] Error:', err);
    res.status(500).json({ error: 'Failed to load deletion status.' });
  }
});

// --- SUBMIT ACCOUNT DELETION REQUEST (Reviewed via Telegram) ---
router.delete('/me', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { confirmation_word, token, reason } = req.body;
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  const normalizedWord = typeof confirmation_word === 'string' ? confirmation_word.trim().toUpperCase() : '';

  if (!normalizedWord || !token) {
    res.status(400).json({ error: 'Confirmation word and token are required.' });
    return;
  }

  if (trimmedReason.length < MIN_DELETION_REASON_LENGTH) {
    res.status(400).json({ error: `Please provide a reason (at least ${MIN_DELETION_REASON_LENGTH} characters).` });
    return;
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
    if (decoded.id !== userId || decoded.delete_word !== normalizedWord) {
      res.status(400).json({ error: 'Invalid or expired confirmation word.' });
      return;
    }

    const eligibility = await getDeletionEligibility(userId);
    if (!eligibility.eligible) {
      if (eligibility.state === 'pending') {
        res.status(409).json({ error: 'You already have a pending deletion request under review.' });
        return;
      }
      if (eligibility.state === 'rejected_cooldown') {
        res.status(403).json({ error: 'Your previous deletion request was declined. Please wait 24 hours before submitting another.' });
        return;
      }
      res.status(403).json({ error: 'New accounts must be at least 24 hours old before requesting deletion.' });
      return;
    }

    const { data: user, error: userErr } = await supabase
      .from('upsa_users')
      .select('email, full_name, plan, created_at')
      .eq('id', userId)
      .single();

    if (userErr || !user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('upsa_deletion_requests')
      .insert({
        user_id: userId,
        email: user.email,
        full_name: user.full_name,
        plan: user.plan || 'free',
        reason: trimmedReason,
        status: 'pending',
      })
      .select('id')
      .single();

    if (insertErr || !inserted) {
      console.error('[DELETE /profile/me] Insert request error:', insertErr);
      res.status(500).json({ error: 'Failed to submit deletion request.' });
      return;
    }

    const accountAge = formatAccountAge(user.created_at);
    await notifyTelegramWithButtons(
      [
        `🗑️ *Account Deletion Request*`,
        `━━━━━━━━━━━━━━━━━━`,
        `• Name: *${esc(user.full_name || 'No Name')}*`,
        `• Email: \`${user.email}\``,
        `• Plan: *${esc(user.plan || 'free')}*`,
        `• Account Age: *${accountAge}*`,
        ``,
        `📝 *Reason:*`,
        `${esc(trimmedReason)}`,
      ].join('\n'),
      [
        [
          { text: '✅ Accept & Delete', callback_data: `del_accept:${inserted.id}` },
          { text: '❌ Reject (24h)', callback_data: `del_reject:${inserted.id}` },
        ],
      ]
    );

    res.status(202).json({
      pending: true,
      requestId: inserted.id,
      message: 'Your deletion request has been submitted for review.',
    });
  } catch (err: any) {
    console.error('[DELETE /profile/me] Request error:', err);
    res.status(500).json({ error: 'Failed to submit deletion request.' });
  }
});

// --- GET MY NOTIFICATIONS ---
router.get('/notifications', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  try {
    const { data, error } = await supabase
      .from('upsa_notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    const notifications = (data || []).map((n: any) => ({
      ...n,
      description: n.description || n.message || '',
      message: n.description || n.message || '',
    }));
    res.status(200).json({ notifications });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notifications.' });
  }
});

// --- MARK NOTIFICATION AS READ ---
router.patch('/notifications/:id/read', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('upsa_notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', userId);

    if (error) throw error;
    res.status(200).json({ message: 'Notification marked as read.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

// --- MARK ALL AS READ ---
router.patch('/notifications/read-all', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  try {
    const { error } = await supabase
      .from('upsa_notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) throw error;
    res.status(200).json({ message: 'All notifications marked as read.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update notifications.' });
  }
});

// --- DELETE NOTIFICATION ---
router.delete('/notifications/:id', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('upsa_notifications')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) throw error;
    res.status(200).json({ message: 'Notification deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete notification.' });
  }
});

export default router;
