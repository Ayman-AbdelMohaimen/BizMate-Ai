import { and, eq } from 'drizzle-orm';
import { GoogleGenAI } from '@google/genai';
import { db } from '../db/index.ts';
import { knowledgeChunks, knowledgeSources } from '../db/schema.ts';
import { env } from './env.ts';

function splitIntoChunks(text: string, maxChars = 600, overlap = 80): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < clean.length) {
    const end = Math.min(clean.length, cursor + maxChars);
    chunks.push(clean.slice(cursor, end).trim());
    if (end >= clean.length) break;
    cursor = Math.max(cursor + 1, end - overlap);
  }
  return chunks;
}

async function computeEmbedding(text: string): Promise<number[]> {
  if (!env.hasGeminiKey) return [];
  try {
    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const res = await ai.models.embedContent({
      model: 'text-embedding-004',
      contents: text,
    });
    const values = res.embeddings?.[0]?.values;
    return Array.isArray(values) ? values : [];
  } catch {
    return [];
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function lexicalScore(query: string, text: string): number {
  const tokens = query
    .toLowerCase()
    .split(/[\s,.;:!?()]+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return 1;
  const hay = text.toLowerCase();
  let hits = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) hits++;
  }
  return hits / tokens.length;
}

/**
 * Rebuilds tenant-scoped knowledge chunks whenever a knowledge source is created or updated.
 * Unpublished or archived sources have their chunks marked non-published so they are never retrieved.
 */
export async function syncKnowledgeChunksForSource(
  tenantId: number,
  sourceId: number
): Promise<number> {
  const [source] = await db
    .select()
    .from(knowledgeSources)
    .where(and(eq(knowledgeSources.id, sourceId), eq(knowledgeSources.tenantId, tenantId)))
    .limit(1);

  await db
    .delete(knowledgeChunks)
    .where(and(eq(knowledgeChunks.sourceId, sourceId), eq(knowledgeChunks.tenantId, tenantId)));

  if (!source || source.status !== 'published') {
    return 0;
  }

  const enChunks = splitIntoChunks(`${source.title}\n${source.content}`).map((text, idx) => ({
    locale: 'en',
    chunkIndex: idx,
    chunkText: text,
  }));

  const arChunks = source.contentAr.trim()
    ? splitIntoChunks(`${source.titleAr || source.title}\n${source.contentAr}`).map(
        (text, idx) => ({
          locale: 'ar',
          chunkIndex: enChunks.length + idx,
          chunkText: text,
        })
      )
    : [];

  const all = [...enChunks, ...arChunks];
  for (const item of all) {
    const vec = await computeEmbedding(item.chunkText);
    await db.insert(knowledgeChunks).values({
      tenantId,
      sourceId: source.id,
      chunkIndex: item.chunkIndex,
      locale: item.locale,
      chunkText: item.chunkText,
      status: 'published',
      embeddingJson: JSON.stringify(vec),
    });
  }
  return all.length;
}

export interface RetrievedPolicyChunk {
  sourceId: number;
  title: string;
  titleAr: string;
  category: string;
  version: number;
  effectiveDate: string;
  content: string;
  contentAr: string;
  score: number;
}

export async function retrievePublishedPolicies(
  tenantId: number,
  topic: string,
  limit = 6
): Promise<RetrievedPolicyChunk[]> {
  const sources = await db
    .select()
    .from(knowledgeSources)
    .where(
      and(
        eq(knowledgeSources.tenantId, tenantId),
        eq(knowledgeSources.status, 'published')
      )
    );

  if (sources.length === 0) return [];

  const cleanTopic = topic.trim();
  if (!cleanTopic) {
    return sources.slice(0, limit).map((s) => ({
      sourceId: s.id,
      title: s.title,
      titleAr: s.titleAr,
      category: s.category,
      version: s.version,
      effectiveDate: s.effectiveDate,
      content: s.content,
      contentAr: s.contentAr,
      score: 1,
    }));
  }

  const chunks = await db
    .select()
    .from(knowledgeChunks)
    .where(
      and(
        eq(knowledgeChunks.tenantId, tenantId),
        eq(knowledgeChunks.status, 'published')
      )
    );

  const queryVec = await computeEmbedding(cleanTopic);
  const bestBySource = new Map<number, number>();

  for (const chunk of chunks) {
    let vecScore = 0;
    if (queryVec.length > 0 && chunk.embeddingJson !== '[]') {
      try {
        const parsed = JSON.parse(chunk.embeddingJson) as number[];
        vecScore = cosineSimilarity(queryVec, parsed);
      } catch {
        vecScore = 0;
      }
    }
    const lex = lexicalScore(cleanTopic, chunk.chunkText);
    const combined = queryVec.length > 0 ? vecScore * 0.65 + lex * 0.35 : lex;
    const prev = bestBySource.get(chunk.sourceId) ?? -1;
    if (combined > prev) {
      bestBySource.set(chunk.sourceId, combined);
    }
  }

  // Fallback directly over published sources if chunks haven't been built yet
  for (const s of sources) {
    if (!bestBySource.has(s.id)) {
      const lex = lexicalScore(
        cleanTopic,
        `${s.title} ${s.titleAr} ${s.category} ${s.content} ${s.contentAr}`
      );
      bestBySource.set(s.id, lex);
    }
  }

  return sources
    .map((s) => ({
      sourceId: s.id,
      title: s.title,
      titleAr: s.titleAr,
      category: s.category,
      version: s.version,
      effectiveDate: s.effectiveDate,
      content: s.content,
      contentAr: s.contentAr,
      score: Number((bestBySource.get(s.id) ?? 0).toFixed(4)),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
