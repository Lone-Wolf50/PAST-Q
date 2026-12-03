import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { supabase } from '../lib/supabase';
import { protect, adminOnly, AuthRequest } from '../middleware/auth';
import { uploadToR2, deleteFromR2, keyFromUrl } from '../lib/r2';
import { invalidateCachedSession, redis } from '../lib/redis';
import { getAIHealth } from '../lib/ai-health';
import { generatePaperInsights, getProcessingState, isProcessing } from '../lib/ai-insights';
import { deleteUserComplete } from '../lib/user-deletion';
import { sendGeneralEmail } from '../lib/mailer';
import { Ratelimit } from '@upstash/ratelimit';
import { runWeeklyDigestJob } from '../lib/cron';
import { notifyTelegram } from '../lib/telegram';
import { GoogleGenAI } from '@google/genai';
import { performOcrPipeline, OCRPage, OCRBlock } from '../lib/ocr';
import { processTables, structureExamPaper } from '../lib/structuring';
import { askPuter, isPuterAvailable } from '../lib/puter';
import { getHFConfig, getHFModelId, defaultHFModels, askHuggingFace } from '../lib/huggingface';
import { verifyAndFulfillPaystackReference, syncRecentPaystackTransactions } from './payments';
const pdf = require('pdf-parse');

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed.'));
    }
  },
});

// ── Admin Login Rate Limiter ─────────────────────────────────────────────────
const adminAuthRatelimit = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(5, '15 m'),
      prefix: 'rl:admin-auth:',
    })
  : null;

const adminAuthLimiter = async (req: Request, res: Response, next: any): Promise<void> => {
  if (!adminAuthRatelimit) {
    next();
    return;
  }
  try {
    const ip = req.ip || (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'anonymous';
    const { success } = await adminAuthRatelimit.limit(ip);
    if (!success) {
      res.status(429).json({ error: 'Too many login attempts. Please try again after 15 minutes.' });
      return;
    }
    next();
  } catch {
    next();
  }
};


// ── Admin Login (bcrypt + DB credentials, rate-limited) ──────────────────────
router.post('/auth/login', adminAuthLimiter, async (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  try {
    // Fetch admin credentials from database
    const { data: config, error: configErr } = await supabase
      .from('upsa_app_config')
      .select('admin_email, admin_password_hash')
      .eq('id', 1)
      .single();

    if (configErr || !config?.admin_email || !config?.admin_password_hash) {
      // Constant-time delay to prevent timing attacks
      await new Promise((r) => setTimeout(r, 400));
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    if (email !== config.admin_email) {
      await new Promise((r) => setTimeout(r, 400));
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const isMatch = await bcrypt.compare(password, config.admin_password_hash);
    if (!isMatch) {
      await new Promise((r) => setTimeout(r, 400));
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const token = jwt.sign(
      { id: 'admin', email: config.admin_email, plan: 'pro', role: 'admin' },
      process.env.JWT_SECRET!,
      { expiresIn: '8h' } as jwt.SignOptions
    );

    const ip = req.ip || (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
    notifyTelegram(
      `🔐 *Admin Login*\n` +
      `• Admin: \`${config.admin_email}\`\n` +
      `• IP: \`${ip}\`\n` +
      `• Time: ${new Date().toLocaleTimeString('en-GB')}`
    );

    res.status(200).json({ token });
  } catch {
    res.status(500).json({ error: 'Admin login failed.' });
  }
});

// All routes below require JWT + admin role
router.use(protect, adminOnly);

// ── Subjects CRUD ─────────────────────────────────────────────────────────────
router.get('/subjects', async (_req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('upsa_subjects')
      .select('id, name, code, created_at, upsa_papers(count)')
      .order('name');
    if (error) throw error;

    // Flatten the nested count into a plain `count` number field
    const subjects = (data || []).map((s: any) => ({
      ...s,
      count: s.upsa_papers?.[0]?.count ?? 0,
      upsa_papers: undefined,
    }));

    res.status(200).json({ subjects });
  } catch {
    res.status(500).json({ error: 'Failed to fetch subjects.' });
  }
});

router.post('/subjects', async (req: AuthRequest, res: Response) => {
  const { name, code } = req.body;
  if (!name || !code) { res.status(400).json({ error: 'Name and code are required.' }); return; }
  try {
    // Only validate uniqueness on name — same code with different name is allowed
    const { data: existing } = await supabase
      .from('upsa_subjects')
      .select('id')
      .ilike('name', name.trim())
      .maybeSingle();

    if (existing) {
      res.status(409).json({ error: `A subject named "${name}" already exists.` });
      return;
    }

    const { data, error } = await supabase
      .from('upsa_subjects').insert({ name: name.trim(), code: code.trim() }).select('id, name, code').single();
    if (error) throw error;
    res.status(201).json({ subject: data });
  } catch (e: any) {
    console.error('[POST /subjects]', e?.message || e);
    res.status(500).json({ error: 'Failed to create subject.' });
  }
});

router.patch('/subjects/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { name, code } = req.body;
  try {
    const { data, error } = await supabase
      .from('upsa_subjects').update({ name, code }).eq('id', id).select('id, name, code').single();
    if (error) throw error;
    res.status(200).json({ subject: data });
  } catch {
    res.status(500).json({ error: 'Failed to update subject.' });
  }
});

router.delete('/subjects/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    await supabase.from('upsa_subjects').delete().eq('id', id);
    res.status(200).json({ message: 'Subject deleted.' });
  } catch {
    res.status(500).json({ error: 'Failed to delete subject.' });
  }
});

// ── Papers CRUD ───────────────────────────────────────────────────────────────
router.get('/papers', async (_req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('upsa_papers')
      .select('*, upsa_subjects(name, code), upsa_paper_insights(id)');
    if (error) throw error;

    // Include per-paper processing state from in-memory tracker
    const processingState = getProcessingState();

    // Map to include a simple boolean for insights status
    const papersWithStatus = (data || []).map((p: any) => ({
      ...p,
      has_insights: (p.upsa_paper_insights?.length ?? 0) > 0,
      ai_processing_started_at: processingState[p.id] ?? null,
      upsa_paper_insights: undefined
    }));

    // Sort alphabetically by subject name, then paper title
    papersWithStatus.sort((a: any, b: any) => {
      const subjectA = (a.upsa_subjects?.name || '').toLowerCase();
      const subjectB = (b.upsa_subjects?.name || '').toLowerCase();
      if (subjectA < subjectB) return -1;
      if (subjectA > subjectB) return 1;

      const titleA = (a.title || '').toLowerCase();
      const titleB = (b.title || '').toLowerCase();
      if (titleA < titleB) return -1;
      if (titleA > titleB) return 1;
      return 0;
    });

    res.status(200).json({
      papers: papersWithStatus,
      ai_health: getAIHealth()
    });
  } catch (err: any) {

    res.status(500).json({ error: 'Failed to fetch papers.' });
  }
});

// ── Fetch full AI insights for a specific paper ───────────────────────────
router.get('/papers/:id/insights', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const { data, error } = await supabase
      .from('upsa_paper_insights')
      .select('*')
      .eq('paper_id', id)
      .single();

    if (error || !data) {
      return res.status(404).json({ error: 'No insights found for this paper.' });
    }
    res.status(200).json({ insights: data });
  } catch (err: any) {

    res.status(500).json({ error: 'Failed to fetch insights.' });
  }
});


router.post(
  '/papers',
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'answer_file', maxCount: 1 },
  ]),
  async (req: AuthRequest, res: Response) => {
    const { title, subject_id, year, semester, file_url, has_answers, answer_url } = req.body;

    if (!title || !subject_id || !year || !semester) {
      res.status(400).json({ error: 'title, subject_id, year, and semester are required.' });
      return;
    }

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const pdfFile = files?.['file']?.[0];
    const answerFile = files?.['answer_file']?.[0];

    if (!pdfFile && !file_url) {
      res.status(400).json({ error: 'Provide either a PDF file upload or an external file_url.' });
      return;
    }

    try {
      let finalFileUrl = file_url || '';
      let finalAnswerUrl = answer_url || null;

      if (pdfFile) {
        const ext = path.extname(pdfFile.originalname) || '.pdf';
        const sanitizedTitle = title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        const key = `papers/${year}/${sanitizedTitle}_${Date.now()}${ext}`;
        finalFileUrl = await uploadToR2(pdfFile.buffer, key, pdfFile.mimetype);
      }

      if (answerFile) {
        const ext = path.extname(answerFile.originalname) || '.pdf';
        const sanitizedTitle = title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        const key = `papers/${year}/${sanitizedTitle}_answers_${Date.now()}${ext}`;
        finalAnswerUrl = await uploadToR2(answerFile.buffer, key, answerFile.mimetype);
      }

      const { data, error } = await supabase
        .from('upsa_papers')
        .insert({
          title,
          subject_id,
          year,
          semester,
          file_url: finalFileUrl,
          has_answers: has_answers === 'true' || has_answers === true,
          answer_url: finalAnswerUrl,
        })
        .select('id, title')
        .single();

      if (error) throw error;

      notifyTelegram(
        `📄 *New Paper Added*\n` +
        `• Title: *${title}*\n` +
        `• Year: ${year} (Sem ${semester})`
      );

      res.status(201).json({ paper: data, file_url: finalFileUrl });
    } catch (e: any) {

      res.status(500).json({ error: 'Failed to upload paper.' });
    }
  }
);

router.patch(
  '/papers/:id',
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'answer_file', maxCount: 1 },
  ]),
  async (req: AuthRequest, res: Response) => {
    const id = req.params.id as string;

    // multer populates req.body from multipart fields; guard against undefined
    const body = req.body || {};
    const { title, subject_id, year, semester, file_url, has_answers, answer_url } = body;

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const pdfFile = files?.['file']?.[0];
    const answerFile = files?.['answer_file']?.[0];

    const updates: any = {};
    if (title !== undefined) updates.title = title;
    if (subject_id !== undefined) updates.subject_id = subject_id;
    if (year !== undefined) updates.year = year;
    if (semester !== undefined) updates.semester = semester;
    if (has_answers !== undefined) updates.has_answers = has_answers === 'true' || has_answers === true;
    if (answer_url !== undefined) updates.answer_url = answer_url || null;

    try {
      // If a new PDF was uploaded, push it to R2
      if (pdfFile) {
        const ext = path.extname(pdfFile.originalname) || '.pdf';
        const sanitized = (title || 'paper').replace(/[^a-z0-9]/gi, '_').toLowerCase();
        const key = `papers/${year || 'unknown'}/${sanitized}_${Date.now()}${ext}`;
        updates.file_url = await uploadToR2(pdfFile.buffer, key, pdfFile.mimetype);
      } else if (file_url !== undefined) {
        updates.file_url = file_url;
      }

      if (answerFile) {
        const ext = path.extname(answerFile.originalname) || '.pdf';
        const sanitized = (title || 'paper').replace(/[^a-z0-9]/gi, '_').toLowerCase();
        const key = `papers/${year || 'unknown'}/${sanitized}_answers_${Date.now()}${ext}`;
        updates.answer_url = await uploadToR2(answerFile.buffer, key, answerFile.mimetype);
      }

      const { data, error } = await supabase
        .from('upsa_papers')
        .update(updates)
        .eq('id', id as string)
        .select('id, title')
        .single();
      if (error) throw error;
      res.status(200).json({ paper: data });
    } catch (e: any) {

      res.status(500).json({ error: 'Failed to update paper.' });
    }
  }
);

router.delete('/papers/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const { data: paper } = await supabase
      .from('upsa_papers')
      .select('file_url, answer_url')
      .eq('id', id)
      .single();

    await supabase.from('upsa_papers').delete().eq('id', id);

    if (paper) {
      const r2Base = process.env.CLOUDFLARE_R2_PUBLIC_URL?.replace(/\/$/, '');
      if (r2Base && paper.file_url?.startsWith(r2Base)) {
        deleteFromR2(keyFromUrl(paper.file_url)).catch(console.error);
      }
      if (r2Base && paper.answer_url?.startsWith(r2Base)) {
        deleteFromR2(keyFromUrl(paper.answer_url)).catch(console.error);
      }
    }

    res.status(200).json({ message: 'Paper deleted.' });
  } catch {
    res.status(500).json({ error: 'Failed to delete paper.' });
  }
});

// ── Papers Questions Scanner and Verification ───────────────────────────────
router.post('/papers/:id/scan-questions', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const { data: paper, error: fetchErr } = await supabase
      .from('upsa_papers')
      .select('file_url, title')
      .eq('id', id)
      .single();

    if (fetchErr || !paper || !paper.file_url) {
      res.status(404).json({ error: 'Paper not found or lacks a PDF file URL.' });
      return;
    }

    console.log(`[Scan Questions] Fetching PDF from url: ${paper.file_url}`);
    const pdfRes = await fetch(paper.file_url);
    if (!pdfRes.ok) {
      throw new Error(`Failed to fetch PDF: ${pdfRes.statusText}`);
    }
    const arrayBuffer = await pdfRes.arrayBuffer();
    const pdfBuffer = Buffer.from(arrayBuffer);

    let extractedText = '';
    let pageCount = 1;
    try {
      const pdfParser = typeof pdf === 'function' ? pdf : pdf.default;
      const pdfData = await pdfParser(pdfBuffer);
      extractedText = (pdfData.text || '').trim();
      pageCount = Number(pdfData.numpages) || 1;
      console.log(`[Scan Questions] parsed via pdf-parse: ${pageCount} pages, ${extractedText.length} characters.`);
    } catch (e: any) {
      console.warn('[Scan Questions] Initial pdf-parse failed:', e.message);
    }

function buildDummyOcrPages(text: string): OCRPage[] {
  const pagesRaw = text.split(/\f/);
  return pagesRaw.map((pageText, pageIdx) => {
    const lines = pageText.split('\n').map(l => l.trim()).filter(Boolean);
    const blocks = lines.map((line, lineIdx) => ({
      text: line,
      boundingBox: { x: 50, y: lineIdx * 40, w: 500, h: 30 },
      confidence: 1.0
    }));
    return {
      pageNumber: pageIdx + 1,
      width: 600,
      height: lines.length * 40 + 100,
      blocks
    };
  });
}

    // Run OCR if text is empty/too short (scanned PDF)
    let ocrPages: OCRPage[] = [];
    if (extractedText.length < 100) {
      try {
        console.log(`[Scan Questions] Extracted text too short (${extractedText.length} chars). Falling back to OCR pipeline...`);
        const ocrRes = await performOcrPipeline(pdfBuffer, pageCount);
        extractedText = ocrRes.text;
        ocrPages = ocrRes.pages;
      } catch (ocrErr: any) {
        console.error('[Scan Questions] OCR pipeline failed:', ocrErr.message);
      }
    } else {
      ocrPages = buildDummyOcrPages(extractedText);
    }

    const extractionPrompt = `You are a professional exam paper parser. Extract ONLY the actual exam questions from the text below.
Produce a JSON array of questions matching this schema:
[
  {
    "question_no": number, // e.g. 1, 2, 3...
    "body": string, // text of the main question. If the question references a data table, include the table data as formatted markdown table in this field.
    "marks": number | null, // marks allocated to this question, if visible on the paper (null if not specified)
    "sub_parts": [ // array of sub-questions, if any (empty array if none)
      {
        "label": string, // e.g. "a", "b"
        "text": string, // body of the sub-question
        "marks": number | null,
        "sub_parts": [ // optional level 3 recursive nested parts, e.g. "i", "ii" (omit if none)
          {
            "label": string,
            "text": string,
            "marks": number | null
          }
        ]
      }
    ]
  }
]

CRITICAL RULES — READ CAREFULLY:
1. ONLY extract items that are actual exam questions asking students to DO something (calculate, explain, discuss, define, solve, evaluate, describe, compare, etc.).
2. SKIP ALL of the following — they are NOT questions:
   - Statistical tables (z-tables, t-tables, chi-square tables, F-distribution tables, normal distribution tables)
   - Formula sheets or lists of formulas
   - Mark allocation tables or grading rubrics
   - Frequency tables, data summary tables, or tabular appendices at the end of papers
   - Header/footer information (university name, exam date, course code, instructions to candidates, time allowed)
   - Administrative notes like "Answer ALL questions", "This paper has X pages", etc.
   - Blank answer spaces or line placeholders
3. Do NOT split table rows, table cells, or individual data entries into separate questions.
4. If a question refers to a specific data table (e.g. "Use the following data..."), include that data table as formatted markdown table WITHIN the question body field.
5. When in doubt whether something is a question or reference material, SKIP it. Only include items with clear question numbering (e.g. "1.", "Q1", "Question 1") that ask students to perform a task.

Return ONLY the raw JSON array. Do not include markdown code block syntax (no \`\`\`json etc.). Do not include any prefix or suffix.

Exam paper text:
${extractedText}`;

    let rawQuestions: any[] = [];
    let extractionSuccess = false;

    // If OCR failed completely, try Gemini Vision on raw PDF bytes
    if (extractedText.length < 100) {
      if (process.env.GEMINI_API_KEY) {
        try {
          console.log('[Scan Questions] OCR returned insufficient text. Falling back to Gemini Vision on raw PDF...');
          const geminiExtractAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, apiVersion: 'v1beta' });
          const base64Pdf = pdfBuffer.toString('base64');
          const response = await geminiExtractAI.models.generateContent({
            model: 'gemini-2.0-flash',
            contents: [{
              role: 'user',
              parts: [
                { inlineData: { mimeType: 'application/pdf', data: base64Pdf } },
                { text: `Extract ONLY the actual exam questions from this exam paper PDF.
Produce a JSON array of questions matching this schema:
[
  {
    "question_no": number,
    "body": string, // If the question references a data table, include that data as formatted markdown table in this field.
    "marks": number | null,
    "sub_parts": [
      {
        "label": string,
        "text": string,
        "marks": number | null,
        "sub_parts": [
          {
            "label": string,
            "text": string,
            "marks": number | null
          }
        ]
      }
    ]
  }
]

CRITICAL RULES:
1. ONLY extract items that are actual exam questions asking students to DO something (calculate, explain, discuss, define, solve, etc.).
2. SKIP ALL of these — they are NOT questions: statistical tables (z-tables, t-tables, chi-square tables, F-distribution, normal distribution), formula sheets, mark allocation tables, grading rubrics, frequency tables, data summary appendices, header/footer info, administrative notes, blank answer spaces.
3. Do NOT split table rows or cells into separate questions. If a question references data, include the data as a formatted markdown table inside the question body.
4. When in doubt, SKIP it. Only include numbered items that ask students to perform a task.

Return ONLY the raw JSON array. Do not include markdown code block syntax (no \`\`\`json etc.).` }
              ]
            }],
            config: {
              role: 'user',
              responseMimeType: 'application/json'
            } as any
          });

          const replyText = response.text?.trim();
          if (replyText) {
            const cleanedText = replyText.replace(/^```json\s*/, '').replace(/```\s*$/, '').trim();
            rawQuestions = JSON.parse(cleanedText);
            extractionSuccess = true;
            console.log(`[Scan Questions] Gemini Vision extraction succeeded. Found ${rawQuestions.length} questions.`);
          }
        } catch (err: any) {
          console.error('[Scan Questions] Gemini Vision fallback failed:', err.message);
        }
      }
    } else {
      // 1. Try deterministic document-structuring engine first
      try {
        console.log(`[Scan Questions] Formatting tables in OCR pages...`);
        const processedPages = await processTables(ocrPages, process.env.GEMINI_API_KEY || '');
        console.log(`[Scan Questions] Parsing hierarchical questions...`);
        const structResult = await structureExamPaper(processedPages, process.env.GEMINI_API_KEY || '');
        if (structResult.questions && structResult.questions.length > 0) {
          rawQuestions = structResult.questions;
          extractionSuccess = true;
          console.log(`[Scan Questions] Deterministic engine succeeded. Found ${rawQuestions.length} questions.`);
        }
      } catch (err: any) {
        console.error('[Scan Questions] Deterministic structuring failed, falling back to LLM:', err.message);
      }

      // 2. LLM Fallback (Gemini -> Puter -> HF) if deterministic engine found 0 questions
      if (!extractionSuccess && process.env.GEMINI_API_KEY) {
        try {
          console.log('[Scan Questions] Fallback: Structuring questions using Gemini LLM...');
          const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, apiVersion: 'v1beta' });
          const response = await ai.models.generateContent({
            model: 'gemini-2.0-flash',
            contents: extractionPrompt,
            config: {
              responseMimeType: 'application/json'
            }
          });
          const replyText = response.text?.trim();
          if (replyText) {
            const cleanedText = replyText.replace(/^```json\s*/, '').replace(/```\s*$/, '').trim();
            rawQuestions = JSON.parse(cleanedText);
            extractionSuccess = true;
            console.log(`[Scan Questions] Gemini structuring succeeded. Found ${rawQuestions.length} questions.`);
          }
        } catch (err: any) {
          console.warn('[Scan Questions] Gemini structuring fallback failed:', err.message);
        }
      }

      // Try Puter Fallback
      if (!extractionSuccess && isPuterAvailable()) {
        try {
          console.log('[Scan Questions] Fallback: Structuring questions using Puter LLM...');
          const replyText = await askPuter(
            "You are a professional exam paper parser. Output ONLY a raw JSON array.",
            [],
            extractionPrompt
          );
          if (replyText) {
            const cleanedText = replyText.replace(/^```json\s*/, '').replace(/```\s*$/, '').trim();
            rawQuestions = JSON.parse(cleanedText);
            extractionSuccess = true;
            console.log(`[Scan Questions] Puter structuring succeeded. Found ${rawQuestions.length} questions.`);
          }
        } catch (err: any) {
          console.warn('[Scan Questions] Puter structuring fallback failed:', err.message);
        }
      }

      // Try Hugging Face Fallback
      if (!extractionSuccess) {
        try {
          const hfConfig = await getHFConfig();
          if (hfConfig && hfConfig.apiKey) {
            const hfModels = hfConfig.modelNames.length > 0 ? hfConfig.modelNames : defaultHFModels;
            for (const rawModel of hfModels) {
              const modelId = getHFModelId(rawModel);
              console.log(`[Scan Questions] Fallback: Structuring questions using HF model: ${modelId}`);
              try {
                const replyText = await askHuggingFace(
                  modelId,
                  hfConfig.apiKey,
                  "You are a professional exam paper parser. Output ONLY a raw JSON array.",
                  [],
                  extractionPrompt
                );
                if (replyText) {
                  const cleanedText = replyText.replace(/^```json\s*/, '').replace(/```\s*$/, '').trim();
                  rawQuestions = JSON.parse(cleanedText);
                  extractionSuccess = true;
                  console.log(`[Scan Questions] HF structuring succeeded. Found ${rawQuestions.length} questions.`);
                  break;
                }
              } catch (hfErr: any) {
                console.warn(`[Scan Questions] HF model ${modelId} structuring fallback failed:`, hfErr.message);
              }
            }
          }
        } catch (err: any) {
          console.warn('[Scan Questions] Hugging Face structuring fallback initialization failed:', err.message);
        }
      }
    }

    if (!extractionSuccess || !Array.isArray(rawQuestions) || rawQuestions.length === 0) {
      res.status(500).json({ error: 'Failed to extract structured questions from PDF. Please check credentials or retry.' });
      return;
    }

    res.status(200).json({ questions: rawQuestions });
  } catch (err: any) {
    console.error('[Scan Questions] Route error:', err);
    res.status(500).json({ error: 'Internal server error while scanning paper: ' + err.message });
  }
});

router.post('/papers/:id/verify-questions', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { questions } = req.body;

  if (!Array.isArray(questions)) {
    res.status(400).json({ error: 'Invalid questions payload. Must be an array.' });
    return;
  }

  try {
    // 1. Delete existing questions for this paper to avoid unique key conflicts
    await supabase
      .from('upsa_paper_questions')
      .delete()
      .eq('paper_id', id);

    // 2. Prepare the rows
    const rows = questions.map((q: any) => ({
      paper_id: id,
      question_no: q.question_no,
      body: q.body,
      marks: (q.marks !== undefined && q.marks !== null) ? q.marks : null,
      sub_parts: Array.isArray(q.sub_parts) ? q.sub_parts : []
    }));

    // 3. Bulk insert
    if (rows.length > 0) {
      const { error: insertErr } = await supabase
        .from('upsa_paper_questions')
        .insert(rows);

      if (insertErr) throw insertErr;
    }

    // 4. Update the verification status on the paper
    const { error: updateErr } = await supabase
      .from('upsa_papers')
      .update({
        questions_verified: true,
        questions_verified_at: new Date().toISOString()
      })
      .eq('id', id);

    if (updateErr) throw updateErr;

    res.status(200).json({ message: 'Questions successfully verified and saved.' });
  } catch (err: any) {
    console.error('[Verify Questions] Route error:', err);
    res.status(500).json({ error: 'Failed to save verified questions: ' + err.message });
  }
});

router.delete('/papers/:id/verified-questions', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    // 1. Delete questions
    const { error: deleteErr } = await supabase
      .from('upsa_paper_questions')
      .delete()
      .eq('paper_id', id);

    if (deleteErr) throw deleteErr;

    // 2. Reset verification flag on the paper
    const { error: updateErr } = await supabase
      .from('upsa_papers')
      .update({
        questions_verified: false,
        questions_verified_at: null
      })
      .eq('id', id);

    if (updateErr) throw updateErr;

    res.status(200).json({ message: 'Verified questions cleared successfully.' });
  } catch (err: any) {
    console.error('[Clear Questions] Route error:', err);
    res.status(500).json({ error: 'Failed to clear verified questions: ' + err.message });
  }
});

// ── Users Management ──────────────────────────────────────────────────────────
router.get('/users', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = (req.query.search as string) || '';
    const plan = (req.query.plan as string) || '';
    const status = (req.query.status as string) || '';
    const panel = (req.query.panel as string) || 'active';

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    // Parallel counts fetch for active, failed, and deleted stats badges
    const [activeCountRes, failedCountRes, deletedCountRes] = await Promise.all([
      supabase.from('upsa_users').select('id', { count: 'exact', head: true }).eq('role', 'student').eq('is_verified', true),
      supabase.from('upsa_users').select('id', { count: 'exact', head: true }).eq('role', 'student').eq('is_verified', false),
      supabase.from('upsa_deleted_accounts').select('id', { count: 'exact', head: true })
    ]);

    const counts = {
      active: activeCountRes.count || 0,
      failed: failedCountRes.count || 0,
      deleted: deletedCountRes.count || 0
    };

    let users: any[] = [];
    let totalCount = 0;

    if (panel === 'deleted') {
      let query = supabase
        .from('upsa_deleted_accounts')
        .select('*', { count: 'exact' })
        .order('deleted_at', { ascending: false });

      if (search) {
        query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`);
      }
      if (plan) {
        query = query.eq('plan', plan);
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw error;

      users = (data || []).map((d: any) => ({
        ...d,
        id: d.id || d.email, // ensure unique ID
        full_name: d.full_name || 'Deleted Account',
        email: d.email,
        plan: d.plan || 'free',
        status: 'deleted',
        is_verified: true,
        created_at: d.deleted_at
      }));
      totalCount = count || 0;
    } else if (panel === 'failed') {
      let query = supabase
        .from('upsa_users')
        .select('*', { count: 'exact' })
        .eq('role', 'student')
        .eq('is_verified', false)
        .order('created_at', { ascending: false });

      if (search) {
        query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`);
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw error;

      users = (data || []).map((d: any) => ({
        id: d.id,
        full_name: d.full_name || 'No Name',
        email: d.email,
        reason: 'Pending OTP',
        created_at: d.created_at || new Date().toISOString()
      }));
      totalCount = count || 0;
    } else {
      // panel is 'active' or 'limits'
      let query = supabase
        .from('upsa_users')
        .select(`
          id, 
          full_name, 
          email, 
          plan, 
          role, 
          status, 
          is_verified, 
          ai_enabled, 
          created_at,
          pdf_downloads_count,
          pdf_downloads_blocked_until,
          pdf_views_count,
          pdf_views_blocked_until,
          upsa_ai_queries(count)
        `, { count: 'exact' })
        .eq('role', 'student')
        .eq('is_verified', true)
        .order('full_name', { ascending: true });


      if (search) {
        query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`);
      }
      if (plan) {
        query = query.eq('plan', plan);
      }
      if (status) {
        query = query.eq('status', status);
      }

      const { data: dbUsers, count, error } = await query.range(from, to);
      if (error) throw error;

      totalCount = count || 0;

      const tenHoursAgo = new Date(Date.now() - 10 * 60 * 60 * 1000).toISOString();
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

      const { data: recentQueries } = await supabase
        .from('upsa_ai_queries')
        .select('user_id, created_at, has_file')
        .gte('created_at', thirtyDaysAgo);

      const recentQueriesByUser = new Map<string, { queries10h: number; queries30d: number; files30d: number }>();
      if (recentQueries) {
        for (const q of recentQueries) {
          const userId = q.user_id;
          const createdAt = q.created_at;
          const hasFile = q.has_file;

          if (!recentQueriesByUser.has(userId)) {
            recentQueriesByUser.set(userId, { queries10h: 0, queries30d: 0, files30d: 0 });
          }
          const stats = recentQueriesByUser.get(userId)!;
          stats.queries30d++;
          if (hasFile) {
            stats.files30d++;
          }
          if (new Date(createdAt) >= new Date(tenHoursAgo)) {
            stats.queries10h++;
          }
        }
      }

      users = (dbUsers || []).map((u: any) => {
        const stats = recentQueriesByUser.get(u.id) || { queries10h: 0, queries30d: 0, files30d: 0 };
        const totalQueries = u.upsa_ai_queries?.[0]?.count ?? 0;

        const uPlan = (u.plan || 'Free').toLowerCase();
        let limitMsg = '';
        let usageMsg = '';
        let limitReached = false;

        if (uPlan === 'free') {
          limitMsg = '3 queries / 10h';
          usageMsg = `${stats.queries10h} / 3 queries`;
          limitReached = stats.queries10h >= 3;
        } else if (uPlan === 'basic') {
          limitMsg = '10 queries & 5 files / month';
          usageMsg = `${stats.queries30d}/10 q, ${stats.files30d}/5 files`;
          limitReached = stats.queries30d >= 10 || stats.files30d >= 5;
        } else if (uPlan === 'plus' || uPlan === 'pro') {
          limitMsg = 'Unlimited';
          usageMsg = 'Unlimited';
          limitReached = false;
        } else {
          limitMsg = 'N/A';
          usageMsg = 'N/A';
        }

        const pdfCount = u.pdf_downloads_count || 0;
        const pdfBlockedUntil = u.pdf_downloads_blocked_until;
        const pdfLimitReached = !!(pdfBlockedUntil && new Date(pdfBlockedUntil) > new Date());

        const pdfViewCount = u.pdf_views_count || 0;
        const pdfViewBlockedUntil = u.pdf_views_blocked_until;
        const pdfViewLimitReached = !!(pdfViewBlockedUntil && new Date(pdfViewBlockedUntil) > new Date());

        let pdfLimitMsg = '';
        let pdfUsageMsg = '';
        let pdfViewLimitMsg = '';
        let pdfViewUsageMsg = '';

        if (uPlan === 'free') {
          pdfLimitMsg = '4 downloads / 3 days';
          pdfUsageMsg = `${pdfCount} / 4`;
          pdfViewLimitMsg = '4 views / 3 days';
          pdfViewUsageMsg = `${pdfViewCount} / 4`;
        } else if (uPlan === 'basic') {
          pdfLimitMsg = '20 downloads / week';
          pdfUsageMsg = `${pdfCount} / 20`;
          pdfViewLimitMsg = '20 views / week';
          pdfViewUsageMsg = `${pdfViewCount} / 20`;
        } else if (uPlan === 'plus' || uPlan === 'pro') {
          pdfLimitMsg = 'Unlimited';
          pdfUsageMsg = 'Unlimited';
          pdfViewLimitMsg = 'Unlimited';
          pdfViewUsageMsg = 'Unlimited';
        } else {
          pdfLimitMsg = 'N/A';
          pdfUsageMsg = 'N/A';
          pdfViewLimitMsg = 'N/A';
          pdfViewUsageMsg = 'N/A';
        }

        return {
          ...u,
          upsa_ai_queries: undefined,
          total_ai_queries: totalQueries,
          ai_limit: limitMsg,
          ai_usage: usageMsg,
          ai_limit_reached: limitReached,
          queries_10h: stats.queries10h,
          queries_30d: stats.queries30d,
          files_30d: stats.files30d,
          pdf_limit: pdfLimitMsg,
          pdf_usage: pdfUsageMsg,
          pdf_limit_reached: pdfLimitReached,
          pdf_downloads_count: pdfCount,
          pdf_downloads_blocked_until: pdfBlockedUntil,
          pdf_view_limit: pdfViewLimitMsg,
          pdf_view_usage: pdfViewUsageMsg,
          pdf_view_limit_reached: pdfViewLimitReached,
          pdf_views_count: pdfViewCount,
          pdf_views_blocked_until: pdfViewBlockedUntil
        };
      });
    }

    res.status(200).json({
      users,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
      currentPage: page,
      counts
    });
  } catch (err: any) {
    console.error('[GET /users]', err?.message || err);
    res.status(500).json({ error: 'Failed to fetch users.' });
  }
});

router.patch('/users/:id/plan', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { plan } = req.body;
  const validPlans = ['free', 'basic', 'plus', 'pro'];
  if (!validPlans.includes(plan)) { res.status(400).json({ error: 'Invalid plan.' }); return; }
  try {
    await supabase.from('upsa_users').update({ plan }).eq('id', id);
    invalidateCachedSession(id as string).catch(() => {});
    notifyTelegram(
      `📋 *Student Plan Updated by Admin*\n` +
      `• User ID: \`${id}\`\n` +
      `• New Plan: *${plan}*`
    );
    res.status(200).json({ message: `Plan updated to ${plan}.` });
  } catch {
    res.status(500).json({ error: 'Failed to update plan.' });
  }
});

router.patch('/users/temp-plan', async (req: AuthRequest, res: Response) => {
  const { userIds, selectAll, plan, days } = req.body;
  
  const validPlans = ['basic', 'pro', 'plus'];
  if (!validPlans.includes(plan)) {
    res.status(400).json({ error: 'Invalid plan.' });
    return;
  }
  
  if (typeof days !== 'number' || days < 1 || days > 5) {
    res.status(400).json({ error: 'Days must be between 1 and 5.' });
    return;
  }
  
  try {
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    let targetUsers: any[] = [];
    
    if (selectAll) {
      const { data, error } = await supabase
        .from('upsa_users')
        .select('id, plan, original_plan')
        .eq('status', 'active');
        
      if (error) throw error;
      targetUsers = data || [];
    } else if (Array.isArray(userIds) && userIds.length > 0) {
      const { data, error } = await supabase
        .from('upsa_users')
        .select('id, plan, original_plan')
        .in('id', userIds);
        
      if (error) throw error;
      targetUsers = data || [];
    } else {
      res.status(400).json({ error: 'No users selected.' });
      return;
    }
    
    // Filter out users who are already on pro or plus natively
    // We only grant temporary plans to free or basic users
    const validUsers = targetUsers.filter(u => {
      const currentNativePlan = u.original_plan || u.plan;
      return currentNativePlan === 'free' || currentNativePlan === 'basic';
    });
    
    if (validUsers.length === 0) {
      res.status(400).json({ error: 'No eligible users found. (Pro and Plus users are skipped)' });
      return;
    }
    
    // Update each valid user
    const updates = validUsers.map(u => ({
      id: u.id,
      plan: plan,
      original_plan: u.original_plan || u.plan,
      temp_plan_expires_at: expiresAt
    }));
    
    // Upsert or bulk update
    for (const update of updates) {
      await supabase.from('upsa_users').update({
        plan: update.plan,
        original_plan: update.original_plan,
        temp_plan_expires_at: update.temp_plan_expires_at
      }).eq('id', update.id);
      invalidateCachedSession(update.id).catch(() => {});
    }
    
    res.status(200).json({ 
      message: `Granted temporary ${plan} plan to ${validUsers.length} user(s) for ${days} days.` 
    });
  } catch (err: any) {
    console.error('Failed to grant temporary plan:', err);
    res.status(500).json({ error: 'Failed to grant temporary plan.' });
  }
});

router.patch('/users/:id/status', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { status } = req.body;
  const validStatuses = ['active', 'suspended', 'deactivated'];
  if (!validStatuses.includes(status)) { res.status(400).json({ error: 'Invalid status.' }); return; }
  try {
    await supabase.from('upsa_users').update({ status }).eq('id', id);
    invalidateCachedSession(id as string).catch(() => {});
    res.status(200).json({ message: `Status updated to ${status}.` });
  } catch {
    res.status(500).json({ error: 'Failed to update status.' });
  }
});

router.patch('/users/:id/ai-status', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { ai_enabled } = req.body;
  if (typeof ai_enabled !== 'boolean') { res.status(400).json({ error: 'Invalid AI status.' }); return; }
  try {
    await supabase.from('upsa_users').update({ ai_enabled }).eq('id', id);
    invalidateCachedSession(id as string).catch(() => {});
    res.status(200).json({ message: `AI access ${ai_enabled ? 'enabled' : 'disabled'}.` });
  } catch {
    res.status(500).json({ error: 'Failed to update AI access.' });
  }
});

router.delete('/users/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const userId = Array.isArray(id) ? id[0] : id;
  try {
    // Fetch full user info before deletion for archiving and notifications
    const { data: user, error: fetchError } = await supabase
      .from('upsa_users')
      .select('email, full_name, plan, is_verified')
      .eq('id', userId)
      .single();

    if (fetchError) {
      console.error('[DELETE /users/:id] Failed to fetch user before deletion:', fetchError.message);
      // Continue even if fetch fails — maybe the user was partially created
    }

    // Archive verified (active) users to deleted_accounts for records (upsert on email to prevent duplicates)
    if (user?.is_verified) {
      try {
        await supabase.from('upsa_deleted_accounts').upsert({
          email: user.email,
          full_name: user.full_name,
          plan: user.plan || 'free',
          deleted_at: new Date().toISOString()
        }, { onConflict: 'email' });
      } catch (e: any) {
        console.error('[DELETE /users/:id] Archive error:', e?.message || e);
      }
    }

    await deleteUserComplete(userId, user?.email as string | undefined);
    try {
      await invalidateCachedSession(userId);
    } catch {}

    // Send admin notification based on user type
    if (user) {
      try {
        if (user.is_verified) {
          await supabase.from('upsa_admin_notifications').insert({
            title: '🗑️ User Deleted by Admin',
            message: `Admin permanently deleted active student ${user.email} (${user.full_name || 'No Name'}) from the system. Their account has been archived in the Deleted panel.`,
            type: 'alert'
          });
          notifyTelegram(
            `🗑️ *Student Deleted by Admin*\n` +
            `• Name: *${user.full_name || 'No Name'}*\n` +
            `• Email: \`${user.email}\`\n` +
            `• Plan: *${user.plan || 'free'}*`
          );
        } else {
          await supabase.from('upsa_admin_notifications').insert({
            title: '🧹 Failed Registration Removed',
            message: `Admin removed unverified/failed user ${user.email} (${user.full_name || 'No Name'}) from the system.`,
            type: 'info'
          });
          notifyTelegram(
            `🧹 *Unverified Student Removed*\n` +
            `• Email: \`${user.email}\``
          );
        }
      } catch {}
    }

    res.status(200).json({ message: 'User deleted.' });
  } catch (err: any) {
    const errorMsg = err?.message || String(err) || 'Unknown error during deletion';
    console.error('[DELETE /users/:id] Deletion error:', errorMsg);
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

router.get('/deletions', async (_req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('upsa_deleted_accounts')
      .select('*')
      .order('deleted_at', { ascending: false });
    if (error) throw error;
    res.status(200).json({ deletions: data });
  } catch {
    res.status(500).json({ error: 'Failed to fetch deletions.' });
  }
});

router.delete('/deletions/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    await supabase.from('upsa_deleted_accounts').delete().eq('id', id);
    res.status(200).json({ message: 'Deleted account log dismissed.' });
  } catch {
    res.status(500).json({ error: 'Failed to dismiss deleted account log.' });
  }
});

// ── Failed Accounts ───────────────────────────────────────────────────────────
router.get('/failed-accounts', async (_req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('upsa_failed_accounts')
      .select('*')
      .order('failed_at', { ascending: false });
    if (error) throw error;
    res.status(200).json({ failedAccounts: data });
  } catch {
    res.status(500).json({ error: 'Failed to fetch failed accounts.' });
  }
});

router.delete('/failed-accounts/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    await supabase.from('upsa_failed_accounts').delete().eq('id', id);
    res.status(200).json({ message: 'Failed account log dismissed.' });
  } catch {
    res.status(500).json({ error: 'Failed to dismiss failed account log.' });
  }
});

// ── Payments Overview ─────────────────────────────────────────────────────────
router.get('/payments', async (_req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('upsa_transactions')
      .select('id, reference, plan, amount, status, created_at, upsa_users(full_name, email)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.status(200).json({ transactions: data });
  } catch {
    res.status(500).json({ error: 'Failed to fetch payments.' });
  }
});

// Reconcile/verify a Paystack reference manually from Admin Portal
router.post('/payments/verify', async (req: AuthRequest, res: Response) => {
  const reference = String(req.body?.reference || '').trim();
  if (!reference) {
    res.status(400).json({ error: 'Paystack reference is required.' });
    return;
  }

  try {
    const result = await verifyAndFulfillPaystackReference(reference, 'admin');
    res.status(200).json({
      message: result.alreadyProcessed
        ? `Reference ${reference} was already verified (${result.plan}).`
        : `Verified and upgraded user to ${result.plan}.`,
      ...result,
    });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({
      error: err?.message || 'Failed to verify Paystack reference.',
    });
  }
});

// Sync recent successful transactions from Paystack to recover any missed payments
router.post('/payments/sync', async (_req: AuthRequest, res: Response) => {
  try {
    const result = await syncRecentPaystackTransactions(100);
    res.status(200).json({
      message:
        result.synced > 0
          ? `Recovered ${result.synced} missed payment(s) from Paystack.`
          : `All ${result.alreadySynced} recent Paystack payment(s) are already synced.`,
      ...result,
    });
  } catch (err: any) {
    res.status(500).json({
      error: err?.message || 'Failed to sync transactions from Paystack.',
    });
  }
});

// ── Notifications ─────────────────────────────────────────────────────────────
router.get('/notifications', async (_req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('upsa_admin_notifications')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;

    // Filter out fallback events from regular notifications list
    const filtered = (data || []).filter((n: any) => !n.metadata?.is_fallback);

    res.status(200).json({ notifications: filtered });
  } catch {
    res.status(500).json({ error: 'Failed to fetch notifications.' });
  }
});

router.patch('/notifications/read-all', async (_req: AuthRequest, res: Response) => {
  try {
    const { data: unreadNotifications } = await supabase
      .from('upsa_admin_notifications')
      .select('id, metadata')
      .eq('is_read', false);
    
    const regularIds = (unreadNotifications || [])
      .filter((n: any) => !n.metadata?.is_fallback)
      .map((n: any) => n.id);

    if (regularIds.length > 0) {
      const { error } = await supabase
        .from('upsa_admin_notifications')
        .update({ is_read: true })
        .in('id', regularIds);
      if (error) throw error;
    }

    res.status(200).json({ message: 'All notifications marked as read.' });
  } catch {
    res.status(500).json({ error: 'Failed to mark notifications as read.' });
  }
});

router.patch('/notifications/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('upsa_admin_notifications')
      .update({ is_read: true })
      .eq('id', id);
    if (error) throw error;
    res.status(200).json({ message: 'Notification marked as read.' });
  } catch {
    res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
});

router.delete('/notifications/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('upsa_admin_notifications')
      .delete()
      .eq('id', id);
    if (error) throw error;
    res.status(200).json({ message: 'Notification deleted.' });
  } catch {
    res.status(500).json({ error: 'Failed to delete notification.' });
  }
});

// ── Model Fallbacks Monitor ──────────────────────────────────────────────────
router.get('/fallbacks', async (_req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('upsa_admin_notifications')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;

    // Filter to only get fallback log notifications
    const fallbacks = (data || []).filter((n: any) => !!n.metadata?.is_fallback);

    res.status(200).json({ fallbacks });
  } catch {
    res.status(500).json({ error: 'Failed to fetch model fallbacks.' });
  }
});

router.delete('/fallbacks/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const { error } = await supabase
      .from('upsa_admin_notifications')
      .delete()
      .eq('id', id);
    if (error) throw error;
    res.status(200).json({ message: 'Fallback log dismissed.' });
  } catch {
    res.status(500).json({ error: 'Failed to delete fallback log.' });
  }
});

router.delete('/fallbacks', async (_req: AuthRequest, res: Response) => {
  try {
    const { data: allFallbacks } = await supabase
      .from('upsa_admin_notifications')
      .select('id, metadata');
    
    const fallbackIds = (allFallbacks || [])
      .filter((n: any) => !!n.metadata?.is_fallback)
      .map((n: any) => n.id);

    if (fallbackIds.length > 0) {
      const { error } = await supabase
        .from('upsa_admin_notifications')
        .delete()
        .in('id', fallbackIds);
      if (error) throw error;
    }
    
    res.status(200).json({ message: 'All fallback logs cleared.' });
  } catch {
    res.status(500).json({ error: 'Failed to clear fallback logs.' });
  }
});

// ── Dashboard Stats ──────────────────
router.get('/stats', async (req: AuthRequest, res: Response) => {
  try {
    const rawRange = (req.query.range as string) || 'monthly';
    const range = rawRange === '30d' ? 'monthly' : rawRange;
    const now = new Date();
    const gteDate = new Date(now);

    // Pre-generate continuous date buckets so charts always render a complete timeline
    const bucketKeys: string[] = [];
    const useDailyBuckets = range === 'daily' || range === 'weekly' || range === 'monthly';

    if (range === 'daily') {
      // Last 7 days (daily granularity)
      gteDate.setDate(now.getDate() - 6);
      gteDate.setHours(0, 0, 0, 0);
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        bucketKeys.push(d.toISOString().split('T')[0]);
      }
    } else if (range === 'weekly') {
      // Last 14 days (daily granularity across 2 weeks)
      gteDate.setDate(now.getDate() - 13);
      gteDate.setHours(0, 0, 0, 0);
      for (let i = 13; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        bucketKeys.push(d.toISOString().split('T')[0]);
      }
    } else if (range === 'yearly') {
      // Last 12 months (monthly granularity)
      gteDate.setFullYear(now.getFullYear() - 1);
      gteDate.setMonth(now.getMonth() + 1, 1);
      gteDate.setHours(0, 0, 0, 0);
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        bucketKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
      }
    } else {
      // Default: 'monthly' -> Last 30 days (daily granularity)
      gteDate.setDate(now.getDate() - 29);
      gteDate.setHours(0, 0, 0, 0);
      for (let i = 29; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        bucketKeys.push(d.toISOString().split('T')[0]);
      }
    }

    const results = await Promise.all([
      supabase.from('upsa_users').select('*', { count: 'exact', head: true }).eq('role', 'student').eq('is_verified', true),
      supabase.from('upsa_users').select('*', { count: 'exact', head: true }).eq('role', 'student').eq('is_verified', true).neq('plan', 'free'),
      supabase.from('upsa_papers').select('*', { count: 'exact', head: true }),
      supabase.from('upsa_deleted_accounts').select('*', { count: 'exact', head: true }),
      supabase.from('upsa_users').select('id, plan, created_at').eq('role', 'student').eq('is_verified', true),
      supabase.from('upsa_transactions').select('amount, status, plan, created_at'),
      supabase.from('upsa_users').select('*', { count: 'exact', head: true }).eq('role', 'student').eq('is_verified', false),
      supabase.from('upsa_failed_accounts').select('*', { count: 'exact', head: true }),
    ]);

    const totalStudents = results[0].count || 0;
    const activePlans = results[1].count || 0;
    const totalPapers = results[2].count || 0;
    const totalDeleted = results[3].count || 0;
    const allVerifiedStudents = results[4].data || [];
    const allTransactions = results[5].data || [];
    const unverifiedCount = results[6].count || 0;
    const totalFailed = unverifiedCount;

    const planBreakdown = { basic: 0, plus: 0, pro: 0 };
    const userPlanMap = new Map<string, string>();
    allVerifiedStudents.forEach((u: any) => {
      const p = (u.plan || 'free').toLowerCase();
      userPlanMap.set(u.id, p);
      if (p in planBreakdown) planBreakdown[p as keyof typeof planBreakdown]++;
    });

    // 1. Calculate All-Time KPIs and All-Time Revenue Breakdown fallback
    let totalRevenue = 0;
    let failedTransactions = 0;
    const allTimeRevenueByPlan: Record<string, number> = { basic: 0, plus: 0, pro: 0 };

    allTransactions.forEach((t: any) => {
      if (t.status === 'success') {
        const amt = Number(t.amount) || 0;
        totalRevenue += amt;
        const p = t.plan?.toLowerCase();
        if (p && p in allTimeRevenueByPlan) {
          allTimeRevenueByPlan[p] += amt;
        }
      }
      if (t.status === 'failed') failedTransactions++;
    });

    // 2. Initialize continuous sales buckets with 0
    const salesByPeriod: Record<string, number> = {};
    bucketKeys.forEach(k => { salesByPeriod[k] = 0; });

    const revenueBreakdownByPlan: Record<string, number> = { basic: 0, plus: 0, pro: 0 };

    // Filter transactions in-memory by range for charts
    const filteredTransactions = allTransactions.filter((t: any) => {
      return new Date(t.created_at) >= gteDate;
    });

    filteredTransactions.forEach((t: any) => {
      if (t.status === 'success') {
        const d = new Date(t.created_at);
        const periodKey = useDailyBuckets
          ? d.toISOString().split('T')[0]
          : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;

        salesByPeriod[periodKey] = (salesByPeriod[periodKey] || 0) + (Number(t.amount) || 0);

        const p = t.plan?.toLowerCase();
        if (p && p in revenueBreakdownByPlan) {
          revenueBreakdownByPlan[p] += Number(t.amount) || 0;
        }
      }
    });

    // If range has no transactions yet but all-time has revenue, show all-time breakdown in Pie
    const hasRangeRevenue = Object.values(revenueBreakdownByPlan).some(v => v > 0);
    const effectiveRevenueByPlan = hasRangeRevenue ? revenueBreakdownByPlan : allTimeRevenueByPlan;

    // AI Usage Stats
    const { data: aiStats } = await supabase
      .from('upsa_ai_queries')
      .select('user_id, created_at, upsa_users(plan)');

    const aiUsageByPlan: Record<string, number> = { free: 0, basic: 0, plus: 0, pro: 0 };
    const allTimeAiUsageByPlan: Record<string, number> = { free: 0, basic: 0, plus: 0, pro: 0 };

    (aiStats || []).forEach((q: any) => {
      const joinedPlan = Array.isArray(q.upsa_users) ? q.upsa_users[0]?.plan : q.upsa_users?.plan;
      const plan = (joinedPlan || userPlanMap.get(q.user_id) || 'free').toLowerCase();
      if (plan in allTimeAiUsageByPlan) {
        allTimeAiUsageByPlan[plan]++;
        if (!q.created_at || new Date(q.created_at) >= gteDate) {
          aiUsageByPlan[plan]++;
        }
      }
    });

    const hasRangeAiUsage = Object.values(aiUsageByPlan).some(v => v > 0);
    const effectiveAiUsageByPlan = hasRangeAiUsage ? aiUsageByPlan : allTimeAiUsageByPlan;

    const salesChartData = Object.keys(salesByPeriod).sort().map(key => ({
      date: key,
      revenue: salesByPeriod[key]
    }));

    // User Growth by Plan (Signups) with continuous buckets and baseline cumulative counts
    const growthByPeriod: Record<string, { date: string; free: number; basic: number; plus: number; pro: number }> = {};
    bucketKeys.forEach(k => {
      growthByPeriod[k] = { date: k, free: 0, basic: 0, plus: 0, pro: 0 };
    });

    let cumulativeFree = 0;
    let cumulativeBasic = 0;
    let cumulativePlus = 0;
    let cumulativePro = 0;

    allVerifiedStudents.forEach((u: any) => {
      const planKey = (u.plan || 'free').toLowerCase() as 'free' | 'basic' | 'plus' | 'pro';
      const createdDate = u.created_at ? new Date(u.created_at) : new Date(0);

      if (createdDate < gteDate) {
        if (planKey === 'free') cumulativeFree++;
        else if (planKey === 'basic') cumulativeBasic++;
        else if (planKey === 'plus') cumulativePlus++;
        else if (planKey === 'pro') cumulativePro++;
      } else {
        const periodKey = useDailyBuckets
          ? createdDate.toISOString().split('T')[0]
          : `${createdDate.getFullYear()}-${String(createdDate.getMonth() + 1).padStart(2, '0')}-01`;

        if (!growthByPeriod[periodKey]) {
          growthByPeriod[periodKey] = { date: periodKey, free: 0, basic: 0, plus: 0, pro: 0 };
        }
        if (planKey in growthByPeriod[periodKey]) {
          growthByPeriod[periodKey][planKey]++;
        }
      }
    });

    const growthChartDataArr = Object.values(growthByPeriod).sort((a, b) => a.date.localeCompare(b.date));

    const cumulativeGrowthData = growthChartDataArr.map((d) => {
      cumulativeFree += d.free;
      cumulativeBasic += d.basic;
      cumulativePlus += d.plus;
      cumulativePro += d.pro;
      return {
        ...d,
        free: cumulativeFree,
        basic: cumulativeBasic,
        plus: cumulativePlus,
        pro: cumulativePro,
      };
    });

    res.status(200).json({
      totalStudents,
      activePlans,
      planBreakdown,
      totalPapers,
      totalDeleted,
      totalFailed,
      totalRevenue,
      failedTransactions,
      activeSubscribers: activePlans,
      salesChartData,
      growthChartData: cumulativeGrowthData,
      revenueByPlan: effectiveRevenueByPlan,
      aiUsageByPlan: effectiveAiUsageByPlan,
    });
  } catch (err: any) {

    res.status(500).json({ error: 'Failed to fetch stats.' });
  }
});

router.get('/ai-config', async (req: AuthRequest, res: Response) => {
  try {
    let globalAiBlock = process.env.GLOBAL_AI_BLOCK === 'true';
    let globalBanner = '';
    let globalBannerActive = false;

    const { data, error } = await supabase
      .from('upsa_app_config')
      .select('global_ai_block, global_banner, global_banner_active')
      .eq('id', 1)
      .single();

    if (!error && data) {
      if (typeof data.global_ai_block === 'boolean') {
        globalAiBlock = data.global_ai_block;
      }
      if (typeof data.global_banner === 'string') {
        globalBanner = data.global_banner;
      }
      if (typeof data.global_banner_active === 'boolean') {
        globalBannerActive = data.global_banner_active;
      }
    }

    res.status(200).json({ globalAiBlock, globalBanner, globalBannerActive });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to read AI config' });
  }
});

router.post('/ai-config', async (req: AuthRequest, res: Response) => {
  const { globalAiBlock, globalBanner, globalBannerActive } = req.body;
  try {
    // Get current config to merge
    const { data: currentData, error: fetchError } = await supabase
      .from('upsa_app_config')
      .select('*')
      .eq('id', 1)
      .single();

    const updates: any = { id: 1 };
    
    // We only update what was passed in the request body
    if (typeof globalAiBlock === 'boolean') updates.global_ai_block = globalAiBlock;
    else if (currentData) updates.global_ai_block = currentData.global_ai_block;

    if (typeof globalBanner === 'string') updates.global_banner = globalBanner;
    else if (currentData) updates.global_banner = currentData.global_banner;

    if (typeof globalBannerActive === 'boolean') updates.global_banner_active = globalBannerActive;
    else if (currentData) updates.global_banner_active = currentData.global_banner_active;

    updates.updated_at = new Date().toISOString();

    const { error: upsertError } = await supabase
      .from('upsa_app_config')
      .upsert(updates);

    if (upsertError) throw upsertError;

    if (typeof globalAiBlock === 'boolean') {
      notifyTelegram(
        `🤖 *Global AI Status Changed*\n` +
        `• Status: ${updates.global_ai_block ? '🔴 Offline (Blocked)' : '🟢 Online'}`
      );
    }
    if (typeof globalBanner === 'string' || typeof globalBannerActive === 'boolean') {
      notifyTelegram(
        `📢 *Global Banner Updated*\n` +
        `• Active: ${updates.global_banner_active ? '✅ Yes' : '❌ No'}\n` +
        `• Text: "${updates.global_banner || 'None'}"`
      );
    }

    res.status(200).json({ 
      success: true, 
      globalAiBlock: updates.global_ai_block,
      globalBanner: updates.global_banner,
      globalBannerActive: updates.global_banner_active
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to save config' });
  }
});

// ── Broadcast Email & In-App Notification ──────────────────
// If `recipients` array is provided, send only to those emails (individual mode).
// Otherwise, send to ALL verified students (broadcast mode).
// Supports optional `offset` + `limit` chunking so large broadcasts never hit Vercel's 60s serverless timeout.
router.post('/broadcast', async (req: AuthRequest, res: Response) => {
  const {
    subject,
    title,
    body: bodyText,
    recipients,
    sendInAppNotification,
    inAppOnly = false,
    offset,
    limit,
    broadcastId: incomingBroadcastId,
    cumulativeSent = 0,
    cumulativeFailed = 0,
  } = req.body;

  if ((!inAppOnly && !subject) || !title || !bodyText) {
    res.status(400).json({
      error: inAppOnly
        ? 'Title and body are required for in-app notifications.'
        : 'Subject, title, and body are required.'
    });
    return;
  }

  try {
    // Reuse broadcastId across chunks if provided, or generate a new one
    const broadcastId = incomingBroadcastId || crypto.randomUUID();
    const isChunked = !inAppOnly && typeof offset === 'number' && typeof limit === 'number' && limit > 0;

    let allUsersWithNames: { id?: string; email: string; full_name?: string }[] = [];
    const isIndividual = Array.isArray(recipients) && recipients.length > 0;

    if (isIndividual) {
      // Individual mode — use provided email list
      const emailsList = recipients.map((e: string) => e.trim().toLowerCase()).filter(Boolean);
      const { data: dbUsers } = await supabase
        .from('upsa_users')
        .select('id, email, full_name')
        .in('email', emailsList);
      
      const userMap = new Map<string, { id: string; full_name?: string }>();
      if (dbUsers) {
        dbUsers.forEach((u: any) => {
          if (u.email) {
            userMap.set(u.email.toLowerCase(), { id: u.id, full_name: u.full_name });
          }
        });
      }
      allUsersWithNames = emailsList.map((email: string) => {
        const dbInfo = userMap.get(email);
        return {
          id: dbInfo?.id,
          email,
          full_name: dbInfo?.full_name
        };
      });
    } else {
      // Broadcast mode — fetch all verified student emails and names in deterministic order
      const { data: users, error } = await supabase
        .from('upsa_users')
        .select('id, email, full_name')
        .eq('role', 'student')
        .eq('is_verified', true)
        .order('id', { ascending: true });

      if (error) throw error;
      if (!users || users.length === 0) {
        res.status(200).json({ message: 'No verified students found.', total: 0, sent: 0, failed: 0, inAppSent: 0, hasMore: false, broadcastId });
        return;
      }
      allUsersWithNames = users.map((u: any) => ({
        id: u.id,
        email: u.email,
        full_name: u.full_name
      })).filter(u => u.email);
    }

    const totalAudience = allUsersWithNames.length;
    const usersWithNames = isChunked
      ? allUsersWithNames.slice(offset, offset + limit)
      : allUsersWithNames;
    const hasMore = isChunked ? (offset + limit < totalAudience) : false;
    const isFirstChunk = !isChunked || offset === 0;
    const isLastChunk = !isChunked || !hasMore;

    const personalizeText = (text: string, fullName?: string) => {
      const name = fullName?.trim() || 'PastQ Student';
      const firstName = fullName?.trim().split(/\s+/)[0] || 'Student';

      return text
        .replace(/\{\{name\}\}/gi, name)
        .replace(/\{\{first_name\}\}/gi, firstName)
        .replace(/Hello PastQ Student/gi, `Hello ${firstName}`)
        .replace(/dear student/gi, firstName);
    };

    let sent = 0;
    let sentViaBrevo = 0;
    let sentViaGmail = 0;
    let failed = 0;
    let inAppSent = 0;
    const errors: string[] = [];
    const failureRows: { broadcast_id: string; email: string; error_reason: string }[] = [];

    if (!inAppOnly) {
      // Send in batches of 10 with 150ms delay between batches (pooled connections)
      const BATCH_SIZE = 10;
      for (let i = 0; i < usersWithNames.length; i += BATCH_SIZE) {
        const batch = usersWithNames.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map((userObj) => {
            const personalizedSubject = personalizeText(subject, userObj.full_name);
            const personalizedTitle = personalizeText(title, userObj.full_name);
            const personalizedBody = personalizeText(bodyText, userObj.full_name);
            return sendGeneralEmail(userObj.email, personalizedSubject, personalizedTitle, personalizedBody);
          })
        );
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled') {
            sent++;
            if (r.value?.provider === 'gmail') {
              sentViaGmail++;
            } else {
              sentViaBrevo++;
            }
          } else {
            failed++;
            const reason = r.reason?.message || 'Unknown error';
            errors.push(`${batch[idx].email}: ${reason}`);
            failureRows.push({ broadcast_id: broadcastId, email: batch[idx].email, error_reason: reason });
          }
        });
        if (i + BATCH_SIZE < usersWithNames.length) {
          await new Promise((r) => setTimeout(r, 150));
        }
      }

      // Persist failures so they can be retried later
      if (failureRows.length > 0) {
        await supabase.from('broadcast_failures').insert(failureRows);
      }
    }

    // In-app notifications (only once on the first chunk, or directly for inAppOnly)
    if ((sendInAppNotification || inAppOnly) && isFirstChunk) {
      const targetUsers = allUsersWithNames.filter(u => u.id);

      if (inAppOnly && targetUsers.length < totalAudience) {
        const missingCount = totalAudience - targetUsers.length;
        failed += missingCount;
        allUsersWithNames
          .filter(u => !u.id)
          .forEach(u => errors.push(`${u.email}: No matching student account found for in-app notification`));
      }

      if (targetUsers.length > 0) {
        const notifications = targetUsers.map((u) => {
          const personalizedTitle = personalizeText(title, u.full_name);
          const personalizedBody = personalizeText(bodyText, u.full_name);
          return {
            user_id: u.id!,
            title: personalizedTitle,
            description: personalizedBody,
            type: 'system',
            is_read: false
          };
        });

        const NOTIF_BATCH = 500;
        for (let i = 0; i < notifications.length; i += NOTIF_BATCH) {
          const batch = notifications.slice(i, i + NOTIF_BATCH);
          const { error: notifErr } = await supabase.from('upsa_notifications').insert(batch);
          if (notifErr) {
            console.error('[Broadcast In-App Notification Error]', notifErr);
            errors.push(`In-app notification batch failed: ${notifErr.message}`);
            if (inAppOnly) failed += batch.length;
          } else {
            inAppSent += batch.length;
          }
        }
      }

      if (inAppOnly) {
        sent = inAppSent;
      }
    }

    const finalSent = inAppOnly ? inAppSent : (Number(cumulativeSent) || 0) + sent;
    const finalFailed = inAppOnly ? failed : (Number(cumulativeFailed) || 0) + failed;

    if (isLastChunk) {
      await supabase.from('upsa_admin_notifications').insert({
        title: inAppOnly
          ? (isIndividual ? '🔔 Individual In-App Notification Sent' : '🔔 Broadcast In-App Notification Sent')
          : (isIndividual ? '📧 Individual Email Sent' : '📧 Broadcast Email Sent'),
        message: inAppOnly
          ? `Title: "${title}" — Delivered to ${inAppSent}/${totalAudience} ${isIndividual ? 'recipient(s)' : 'students'}.`
          : `Subject: "${subject}" — Sent to ${finalSent}/${totalAudience} ${isIndividual ? 'recipient(s)' : 'students'}. ${finalFailed > 0 ? `${finalFailed} failed.` : ''}${inAppSent > 0 ? ` In-app notifications: ${inAppSent}.` : ''}`,
        type: 'info',
      });
    }

    res.status(200).json({
      message: hasMore ? 'Chunk complete.' : 'Broadcast complete.',
      total: totalAudience,
      chunkCount: usersWithNames.length,
      sent,
      sentViaBrevo,
      sentViaGmail,
      failed,
      inAppSent,
      inAppOnly: Boolean(inAppOnly),
      hasMore,
      nextOffset: hasMore ? offset + limit : null,
      broadcastId,
      errors: errors.slice(0, 10)
    });
  } catch (err: any) {
    console.error('Broadcast error:', err);
    res.status(500).json({ error: 'Failed to send broadcast.' });
  }
});

// ── Broadcast Retry ───────────────────
// Resend only the failed addresses from a previous broadcast run.
router.post('/broadcast/retry', async (req: AuthRequest, res: Response) => {
  const { broadcastId, subject, title, body: bodyText } = req.body;

  if (!broadcastId || !subject || !title || !bodyText) {
    res.status(400).json({ error: 'broadcastId, subject, title, and body are required.' });
    return;
  }

  try {
    // Fetch the failed addresses for this broadcast
    const { data: failures, error: fetchErr } = await supabase
      .from('broadcast_failures')
      .select('email')
      .eq('broadcast_id', broadcastId);

    if (fetchErr) throw fetchErr;

    if (!failures || failures.length === 0) {
      res.status(200).json({ message: 'No failures found for this broadcast.', sent: 0, failed: 0 });
      return;
    }

    // Fetch names from DB for failed emails
    const failedEmails = failures.map((f: any) => f.email);
    const { data: dbUsers } = await supabase
      .from('upsa_users')
      .select('id, email, full_name')
      .in('email', failedEmails);

    const userMap = new Map<string, string | undefined>();
    if (dbUsers) {
      dbUsers.forEach((u: any) => {
        if (u.email) userMap.set(u.email.toLowerCase(), u.full_name);
      });
    }

    const personalizeText = (text: string, fullName?: string) => {
      const name = fullName?.trim() || 'PastQ Student';
      const firstName = fullName?.trim().split(/\s+/)[0] || 'Student';
      return text
        .replace(/\{\{name\}\}/gi, name)
        .replace(/\{\{first_name\}\}/gi, firstName)
        .replace(/Hello PastQ Student/gi, `Hello ${firstName}`)
        .replace(/dear student/gi, firstName);
    };

    let sent = 0;
    let stillFailed = 0;
    const newFailureRows: { broadcast_id: string; email: string; error_reason: string }[] = [];
    const newBroadcastId = crypto.randomUUID();

    const BATCH_SIZE = 10;
    for (let i = 0; i < failedEmails.length; i += BATCH_SIZE) {
      const batch = failedEmails.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map((email: string) => {
          const fullName = userMap.get(email.toLowerCase());
          return sendGeneralEmail(
            email,
            personalizeText(subject, fullName),
            personalizeText(title, fullName),
            personalizeText(bodyText, fullName)
          );
        })
      );
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled') {
          sent++;
        } else {
          stillFailed++;
          newFailureRows.push({
            broadcast_id: newBroadcastId,
            email: batch[idx],
            error_reason: r.reason?.message || 'Unknown error'
          });
        }
      });
      if (i + BATCH_SIZE < failedEmails.length) {
        await new Promise((r) => setTimeout(r, 1000));
      }
    }

    // Remove old failures that were resolved
    await supabase.from('broadcast_failures').delete().eq('broadcast_id', broadcastId);

    // Persist any new failures under the new broadcast_id
    if (newFailureRows.length > 0) {
      await supabase.from('broadcast_failures').insert(newFailureRows);
    }

    res.status(200).json({
      message: 'Retry complete.',
      total: failedEmails.length,
      sent,
      failed: stillFailed,
      broadcastId: stillFailed > 0 ? newBroadcastId : null,
    });
  } catch (err: any) {
    console.error('Broadcast retry error:', err);
    res.status(500).json({ error: 'Failed to retry broadcast.' });
  }
});

// ── Test Weekly Digest Cron Job ───────
router.post('/test-weekly-digest', protect, adminOnly, async (_req: AuthRequest, res: Response) => {
  try {
    await runWeeklyDigestJob();
    res.status(200).json({ message: 'Weekly digest job triggered successfully.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to run weekly digest.' });
  }
});

// ── Cron Failures Management ─────────────────────────────────────

// List all cron failures
router.get('/cron-failures', protect, adminOnly, async (_req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from('cron_failures')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.status(200).json({ failures: data || [] });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch cron failures.' });
  }
});

// Retry sending failed cron emails
router.post('/cron-failures/retry', protect, adminOnly, async (_req: AuthRequest, res: Response) => {
  try {
    const { data: failures, error: fetchErr } = await supabase
      .from('cron_failures')
      .select('*');

    if (fetchErr) throw fetchErr;
    if (!failures || failures.length === 0) {
      res.status(200).json({ message: 'No cron failures to retry.', sent: 0, failed: 0 });
      return;
    }

    let sent = 0;
    let stillFailed = 0;
    const newFailures: { email: string; user_type: string; error_reason: string }[] = [];

    for (const failure of failures) {
      try {
        const subject = failure.user_type === 'active'
          ? 'Biweekly Activity Digest - PastQ 📊'
          : 'We miss you at PastQ! 📚';

        const title = failure.user_type === 'active'
          ? 'Your Biweekly Study Digest'
          : 'Come back to PastQ';

        const bodyText = failure.user_type === 'active'
          ? 'We tried to send you your biweekly study digest but it failed to deliver. Log in to PastQ to see your latest stats, leaderboard ranking, and more!'
          : 'It\'s been a while since your last visit to PastQ. Consistent practice is the key to exam success! Log in today to claim your daily streaks and try the AI tutor.';

        await sendGeneralEmail(failure.email, subject, title, bodyText);
        sent++;
      } catch (retryErr: any) {
        stillFailed++;
        newFailures.push({
          email: failure.email,
          user_type: failure.user_type,
          error_reason: retryErr.message || 'Retry failed',
        });
      }
    }

    // Clear old failures
    await supabase.from('cron_failures').delete().neq('id', '00000000-0000-0000-0000-000000000000');

    // Re-insert any that still failed
    if (newFailures.length > 0) {
      await supabase.from('cron_failures').insert(newFailures);
    }

    // Admin notification
    await supabase.from('upsa_admin_notifications').insert({
      title: sent > 0 && stillFailed === 0 ? '✅ Cron Retry Successful' : '⚠️ Cron Retry Partial',
      message: `Retried ${failures.length} failed cron email(s). ${sent} sent successfully, ${stillFailed} still failed.`,
      type: stillFailed > 0 ? 'alert' : 'info',
    });

    res.status(200).json({ message: 'Retry complete.', total: failures.length, sent, failed: stillFailed });
  } catch (err: any) {
    console.error('Cron retry error:', err);
    res.status(500).json({ error: 'Failed to retry cron emails.' });
  }
});

// Delete a single cron failure
router.delete('/cron-failures/:id', protect, adminOnly, async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const { error } = await supabase.from('cron_failures').delete().eq('id', id);
    if (error) throw error;
    res.status(200).json({ message: 'Cron failure dismissed.' });
  } catch {
    res.status(500).json({ error: 'Failed to delete cron failure.' });
  }
});

// Clear all cron failures
router.delete('/cron-failures', protect, adminOnly, async (_req: AuthRequest, res: Response) => {
  try {
    const { error } = await supabase.from('cron_failures').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) throw error;
    res.status(200).json({ message: 'All cron failures cleared.' });
  } catch {
    res.status(500).json({ error: 'Failed to clear cron failures.' });
  }
});

export default router;