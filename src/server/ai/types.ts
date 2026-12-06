export type AgentRole = 'support' | 'sales' | 'operations' | 'analyst' | 'executive';

export type ModelProfileId =
  | 'support_realtime'
  | 'sales_qualification'
  | 'operations_monitor'
  | 'report_structured'
  | 'executive_briefing';

export interface ModelRouteConfig {
  profileId: ModelProfileId;
  providerId: string;
  model: string;
  thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  timeoutMs: number;
  maxRetries: number;
  inputCostPer1MUsd: number;
  outputCostPer1MUsd: number;
}

export interface LLMToolParameterSchema {
  type: 'OBJECT' | 'STRING' | 'NUMBER' | 'INTEGER' | 'BOOLEAN' | 'ARRAY';
  description?: string;
  properties?: Record<string, LLMToolParameterSchema>;
  items?: LLMToolParameterSchema;
  required?: string[];
}

export interface LLMToolDeclaration {
  name: string;
  description: string;
  parameters: LLMToolParameterSchema;
}

export interface LLMFunctionCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LLMFunctionResponsePart {
  id?: string;
  name: string;
  response: Record<string, unknown>;
}

export interface LLMConversationTurn {
  role: 'user' | 'model';
  text?: string;
  rawProviderContent?: unknown;
  functionResponses?: LLMFunctionResponsePart[];
}

export interface LLMGenerateRequest {
  model: string;
  systemInstruction: string;
  turns: LLMConversationTurn[];
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  tools?: LLMToolDeclaration[];
  responseJsonSchema?: LLMToolParameterSchema;
  expectJson?: boolean;
}

export interface LLMUsageMetrics {
  inputTokens: number;
  outputTokens: number;
}

export interface LLMGenerateResponse {
  text: string;
  functionCalls: LLMFunctionCall[];
  rawCandidateContent?: unknown;
  usage: LLMUsageMetrics;
  providerId: string;
  model: string;
  latencyMs: number;
}

export interface LLMProvider {
  readonly id: string;
  generate(request: LLMGenerateRequest): Promise<LLMGenerateResponse>;
}

export interface PromptTemplateDefinition<TVars extends Record<string, string>> {
  id: string;
  version: string;
  description: string;
  defaultProfile: ModelProfileId;
  systemTemplate: string;
  userTemplate?: string;
  requiredVars: ReadonlyArray<keyof TVars>;
}
