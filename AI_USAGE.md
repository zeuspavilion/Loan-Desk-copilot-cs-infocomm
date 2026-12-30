# AI use

OpenAI Codex authored and revised the implementation, fixtures, evaluation harness, documentation and browser demo automation with the candidate's brief. Windows text-to-speech narrates screenshots captured during an actual browser test. The original prototype and its Git history are preserved.

Runtime offline mode uses a small curated narration vocabulary, deterministic parsing and a grounded note template. Optional live mode requests structured interpretations from a configured model. Provider-error and proposal-verification tests use explicit test doubles. The published evaluation uses offline mode and actual Tesseract OCR; it makes no live-model performance claim.
