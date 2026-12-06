# ADR-005: Replaceable LLM Provider & Hybrid Grounded RAG

**Status:** Accepted Baseline (Already partially implemented in `src/server/ai/*`)  
**Date:** 2026-12-06  

## Decision
1. **Provider Abstraction:** Maintain `LLMProvider` (`src/server/ai/types.ts`) and `AIServiceRouter` (`src/server/ai/service.ts`) so `GeminiLLMProvider` can be swapped or supplemented (e.g., OpenAI/Anthropic/local fallback) via configuration without touching orchestration or UI code.
2. **Hybrid Grounding Rule:**
   - **Transactional Facts (Price, Stock, Order Status):** Queried live from PostgreSQL via deterministic SQL tools (`lookup_products`, `lookup_orders`, `get_business_summary`). Never answered from vector similarity alone.
   - **Unstructured Store Policies & FAQs:** Stored in `knowledge_sources`, chunked & embedded on `publish` into `knowledge_chunks` (`pgvector` `vector(768)`), and queried with `tenant_id` + `status = 'published'` filters + keyword fallback.
3. **Strict Epistemic Tagging:** Every agent reply surfaces its `fact_label` (`verified_data`, `policy_source`, `ai_suggestion`, `needs_human_review`) and source citations.
