import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type Schema,
} from '@google/genai';
import type {
  LLMGenerateRequest,
  LLMGenerateResponse,
  LLMProvider,
  LLMToolParameterSchema,
} from '../types.ts';

function toGeminiType(t: LLMToolParameterSchema['type']): Type {
  switch (t) {
    case 'OBJECT':
      return Type.OBJECT;
    case 'STRING':
      return Type.STRING;
    case 'NUMBER':
      return Type.NUMBER;
    case 'INTEGER':
      return Type.INTEGER;
    case 'BOOLEAN':
      return Type.BOOLEAN;
    case 'ARRAY':
      return Type.ARRAY;
  }
}

function toGeminiSchema(schema: LLMToolParameterSchema): Schema {
  const out: Schema = {
    type: toGeminiType(schema.type),
    description: schema.description,
  };
  if (schema.properties) {
    out.properties = Object.fromEntries(
      Object.entries(schema.properties).map(([k, v]) => [k, toGeminiSchema(v)])
    );
  }
  if (schema.items) {
    out.items = toGeminiSchema(schema.items);
  }
  if (schema.required) {
    out.required = schema.required;
  }
  return out;
}

function toThinkingLevel(level?: 'LOW' | 'MEDIUM' | 'HIGH'): ThinkingLevel {
  if (level === 'HIGH') return ThinkingLevel.HIGH;
  if (level === 'MEDIUM') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.LOW;
}

export class GeminiLLMProvider implements LLMProvider {
  public readonly id = 'gemini';

  private createClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets.'
      );
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  async generate(request: LLMGenerateRequest): Promise<LLMGenerateResponse> {
    const ai = this.createClient();
    const started = Date.now();

    const contents: Content[] = request.turns.map((turn) => {
      if (turn.rawProviderContent) {
        return turn.rawProviderContent as Content;
      }
      if (turn.functionResponses && turn.functionResponses.length > 0) {
        return {
          role: 'user',
          parts: turn.functionResponses.map((fr) => ({
            functionResponse: {
              id: fr.id,
              name: fr.name,
              response: fr.response,
            },
          })),
        };
      }
      return {
        role: turn.role,
        parts: [{ text: turn.text || '' }],
      };
    });

    const tools =
      request.tools && request.tools.length > 0
        ? [
            {
              functionDeclarations: request.tools.map(
                (tool): FunctionDeclaration => ({
                  name: tool.name,
                  description: tool.description,
                  parameters: toGeminiSchema(tool.parameters),
                })
              ),
            },
          ]
        : undefined;

    const response = await ai.models.generateContent({
      model: request.model,
      contents,
      config: {
        systemInstruction: request.systemInstruction,
        thinkingConfig: { thinkingLevel: toThinkingLevel(request.thinkingLevel) },
        ...(tools ? { tools } : {}),
        ...(request.expectJson ? { responseMimeType: 'application/json' } : {}),
        ...(request.responseJsonSchema
          ? { responseSchema: toGeminiSchema(request.responseJsonSchema) }
          : {}),
      },
    });

    const functionCalls = (response.functionCalls || []).map((fc) => ({
      id: fc.id,
      name: fc.name || '',
      args: (fc.args || {}) as Record<string, unknown>,
    }));

    return {
      text: (response.text || '').trim(),
      functionCalls,
      rawCandidateContent: response.candidates?.[0]?.content,
      usage: {
        inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
      },
      providerId: this.id,
      model: request.model,
      latencyMs: Date.now() - started,
    };
  }
}
