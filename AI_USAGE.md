# AI Usage

This project was organized, integrated, and verified by Ronit Choudhary using the following tools across each stage of development:

## Frontend Design & Build
- **Figma:** Website layout, component structure, and design framework.
- **Website Designs (GitHub) & Unslop (GitHub):** Reference patterns and UI polish guidelines to keep the interface clean and intentional.
- **Claude:** Prompt design and iteration for the frontend workflow and copy.
- **GLM 3.5:** Synthesizing design references, prompts, and frontend requirements into the updated React/TypeScript UI.
- **Antigravity:** Automated frontend design setup, build verification (`tsc` + `vite build`), and integration with the existing backend.

## Backend Planning & Implementation
- **ChatGPT:** Backend architecture planning, policy-rule breakdown, and edge-case reasoning.
- **OpenAI Codex:** Authoring and revising the FastAPI backend, extraction pipeline, financial/policy engine, synthetic fixtures, evaluation harness, and initial tests/documentation.

## Final Cleanup, Packaging & Deployment
- **Antigravity:** Incremental backend hardening (format flexibility, strict closing-balance reconciliation, explicit rule-ID binding, unregistered-rule guard), OCR verification (`QA-204`), repository cleanup, secret/env checks, documentation streamlining, Docker/HF Spaces preparation, and GitHub pushes.

## Runtime AI vs Deterministic Code
- **Offline default:** Uses deterministic parsing, a curated narration vocabulary, exact Python `Decimal` math, and grounded note templates (no external API calls or paid credits).
- **Optional live mode:** Sends only ambiguous lines and unfamiliar narrations to an OpenAI-compatible endpoint (benchmarked locally with Qwen2.5 1.5B via Ollama; all outputs are schema-checked, quote-verified, and gated by human review).
- **Evidence & history:** Saved benchmark outputs and frozen expectations live in `evaluation/` and `data/ground_truth/`. Provider-error and injection tests use explicit test doubles.
