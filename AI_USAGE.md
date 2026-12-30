# AI use

OpenAI Codex authored and revised the implementation, fixtures, evaluation harness, documentation and browser demo automation with the candidate's brief. Windows text-to-speech narrates screenshots captured during an actual browser test. The original prototype and its Git history are preserved.

Runtime offline mode uses a small curated narration vocabulary, deterministic parsing and a grounded note template. Optional live mode requests structured interpretations from a configured model. Provider-error and proposal-verification tests use explicit test doubles. The original OCR benchmark used offline extraction. The final technical audit also ran real Qwen2.5 1.5B inference through Ollama on synthetic inputs. Frozen expectations, first-run misses and final paired per-case outputs are in evaluation/ and data/ground_truth/. No hosted API or paid credits were used.
