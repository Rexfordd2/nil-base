# Module: ai-assist

**Task graph step:** Phase 4 / steps 4.1 and 4.2
**Status:** Stub — returns degraded/failure results safely

## Owns
- Document clause extraction (runs in worker, writes back to deals module)
- Packet summary draft generation
- Red-flag suggestion generation (writes to review module as Open issues)
- Prompt logs

## Safety invariants
1. ALL functions return a result with `success: false` instead of throwing
2. Source snippets are REQUIRED on every AI output shown to users
3. Prompts always pull from deal record + athlete record + document metadata
4. Called ONLY from worker job handlers — never from UI or server actions directly
5. No AI API keys in the web process; only the worker reads OPENAI_API_KEY

## Out of scope (never implement here)
- Floating chat interface
- Fine-tuning pipeline
- Model hosting
- Autonomous deal negotiation
