# Module: packet-builder

**Task graph step:** Phase 2 / step 2.2
**Status:** Stub — not implemented

## Owns
- Packet records (deal fields snapshot, document list, AI summary, export artifact link)
- Packet generation logic
- Revision packet creation

## AI summary rule
- AI summary is requested from `@/modules/ai-assist` asynchronously
- If AI fails, `generatedSummary` is null and the reviewer edits it manually
- Summary is always displayed with source citations if AI-generated
