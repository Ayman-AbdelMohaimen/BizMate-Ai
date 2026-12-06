import { z } from 'zod';
import { env } from '../env.ts';
import { GeminiLLMProvider } from './providers/gemini-provider.ts';
import { renderPromptTemplate } from './templates.ts';
import type {
  LLMConversationTurn,
  LLMGenerateResponse,
  LLMProvider,
  LLMToolDeclaration,
  LLMToolParameterSchema,
  ModelProfileId,
  ModelRouteConfig,
  PromptTemplateDefinition,
} from './types.ts';

const DEFAULT_MODEL = env.BIZMATE_AI_MODEL || 'gemini-2.5-flash';

const DEFAULT_ROUTES: Record<ModelProfileId, ModelRouteConfig> = {
  support_realtime: {
    profileId: 'support_realtime',
    providerId: 'gemini',
    model: DEFAULT_MODEL,
    thinkingLevel: 'LOW',
    timeoutMs: 25000,
    maxRetries: 2,
    inputCostPer1MUsd: 0.15,
    outputCostPer1MUsd: 0.6,
  },
  sales_qualification: {
    profileId: 'sales_qualification',
    providerId: 'gemini',
    model: DEFAULT_MODEL,
    thinkingLevel: 'LOW',
    timeoutMs: 25000,
    maxRetries: 2,
    inputCostPer1MUsd: 0.15,
    outputCostPer1MUsd: 0.6,
  },
  operations_monitor: {
    profileId: 'operations_monitor',
    providerId: 'gemini',
    model: DEFAULT_MODEL,
    thinkingLevel: 'LOW',
    timeoutMs: 25000,
    maxRetries: 2,
    inputCostPer1MUsd: 0.15,
    outputCostPer1MUsd: 0.6,
  },
  report_structured: {
    profileId: 'report_structured',
    providerId: 'gemini',
    model: DEFAULT_MODEL,
    thinkingLevel: 'MEDIUM',
    timeoutMs: 30000,
    maxRetries: 2,
    inputCostPer1MUsd: 0.15,
    outputCostPer1MUsd: 0.6,
  },
  executive_briefing: {
    profileId: 'executive_briefing',
    providerId: 'gemini',
    model: DEFAULT_MODEL,
    thinkingLevel: 'LOW',
    timeoutMs: 25000,
    maxRetries: 2,
    inputCostPer1MUsd: 0.15,
    outputCostPer1MUsd: 0.6,
  },
};

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('429') ||
    msg.includes('timeout') ||
    msg.includes('econnreset')
  );
}

export class AIServiceRouter {
  private providers = new Map<string, LLMProvider>();
  private routes: Record<ModelProfileId, ModelRouteConfig>;

  constructor(
    initialProviders?: LLMProvider[],
    routeOverrides?: Partial<Record<ModelProfileId, Partial<ModelRouteConfig>>>
  ) {
    const list = initialProviders ?? [new GeminiLLMProvider()];
    for (const provider of list) {
      this.providers.set(provider.id, provider);
    }
    this.routes = { ...DEFAULT_ROUTES };
    if (routeOverrides) {
      for (const [profile, patch] of Object.entries(routeOverrides)) {
        const key = profile as ModelProfileId;
        if (this.routes[key] && patch) {
          this.routes[key] = { ...this.routes[key], ...patch };
        }
      }
    }
  }

  registerProvider(provider: LLMProvider): void {
    this.providers.set(provider.id, provider);
  }

  switchModelRoute(profileId: ModelProfileId, patch: Partial<ModelRouteConfig>): ModelRouteConfig {
    const current = this.routes[profileId];
    if (!current) {
      throw new Error(`Unknown model profile "${profileId}"`);
    }
    const next = { ...current, ...patch, profileId };
    if (!this.providers.has(next.providerId)) {
      throw new Error(`Provider "${next.providerId}" is not registered in AIServiceRouter`);
    }
    this.routes[profileId] = next;
    return next;
  }

  getRoute(profileId: ModelProfileId): ModelRouteConfig {
    return this.routes[profileId];
  }

  listRoutes(): ModelRouteConfig[] {
    return Object.values(this.routes);
  }

  estimateCostUsd(profileId: ModelProfileId, inputTokens: number, outputTokens: number): string {
    const route = this.routes[profileId];
    const cost =
      (inputTokens / 1_000_000) * route.inputCostPer1MUsd +
      (outputTokens / 1_000_000) * route.outputCostPer1MUsd;
    return cost.toFixed(4);
  }

  async executeTurn(params: {
    profileId: ModelProfileId;
    systemInstruction: string;
    turns: LLMConversationTurn[];
    tools?: LLMToolDeclaration[];
    expectJson?: boolean;
    responseJsonSchema?: LLMToolParameterSchema;
  }): Promise<LLMGenerateResponse> {
    const route = this.routes[params.profileId];
    const provider = this.providers.get(route.providerId);
    if (!provider) {
      throw new Error(`AI provider "${route.providerId}" is unavailable.`);
    }

    let lastError: unknown;
    for (let attempt = 0; attempt <= route.maxRetries; attempt++) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await Promise.race([
          provider.generate({
            model: route.model,
            systemInstruction: params.systemInstruction,
            turns: params.turns,
            thinkingLevel: route.thinkingLevel,
            tools: params.tools,
            expectJson: params.expectJson,
            responseJsonSchema: params.responseJsonSchema,
          }),
          new Promise<never>((_resolve, reject) => {
            timer = setTimeout(
              () => reject(new Error(`AI provider timeout after ${route.timeoutMs}ms`)),
              route.timeoutMs
            );
          }),
        ]);
        if (timer) clearTimeout(timer);
        return result;
      } catch (err) {
        if (timer) clearTimeout(timer);
        lastError = err;
        if (attempt < route.maxRetries && isTransientError(err)) {
          const delayMs = 400 * Math.pow(2, attempt);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }
        throw err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('AI generation failed');
  }

  async generateValidatedJSON<TVars extends Record<string, string>, TOut>(params: {
    template: PromptTemplateDefinition<TVars>;
    vars: TVars;
    schema: z.ZodType<TOut>;
    jsonSchema: LLMToolParameterSchema;
    profileOverride?: ModelProfileId;
  }): Promise<{
    data: TOut;
    usage: { inputTokens: number; outputTokens: number };
    model: string;
    providerId: string;
    templateId: string;
    templateVersion: string;
    estimatedCostUsd: string;
    latencyMs: number;
  }> {
    const profileId = params.profileOverride || params.template.defaultProfile;
    const rendered = renderPromptTemplate(params.template, params.vars);
    const turns: LLMConversationTurn[] = [
      { role: 'user', text: rendered.userPrompt || '' },
    ];

    let totalIn = 0;
    let totalOut = 0;
    let totalLatency = 0;
    let lastValidationError = '';

    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await this.executeTurn({
        profileId,
        systemInstruction: rendered.systemInstruction,
        turns,
        expectJson: true,
        responseJsonSchema: params.jsonSchema,
      });

      totalIn += response.usage.inputTokens;
      totalOut += response.usage.outputTokens;
      totalLatency += response.latencyMs;

      try {
        const cleaned = response.text
          .replace(/^```json\s*/i, '')
          .replace(/\s*```$/, '')
          .trim();
        const parsedRaw = JSON.parse(cleaned);
        const validated = params.schema.safeParse(parsedRaw);
        if (validated.success) {
          return {
            data: validated.data,
            usage: { inputTokens: totalIn, outputTokens: totalOut },
            model: response.model,
            providerId: response.providerId,
            templateId: rendered.templateId,
            templateVersion: rendered.templateVersion,
            estimatedCostUsd: this.estimateCostUsd(profileId, totalIn, totalOut),
            latencyMs: totalLatency,
          };
        }
        lastValidationError = validated.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ');
      } catch (err) {
        lastValidationError =
          err instanceof Error ? err.message : 'Output was not valid JSON';
      }

      // One corrective repair turn if validation failed
      turns.push({ role: 'model', text: response.text });
      turns.push({
        role: 'user',
        text: `Your previous response failed schema validation (${lastValidationError}). Return strictly valid JSON satisfying all required fields.`,
      });
    }

    throw new Error(`AI response validation failed: ${lastValidationError}`);
  }
}

export const aiServiceRouter = new AIServiceRouter();
