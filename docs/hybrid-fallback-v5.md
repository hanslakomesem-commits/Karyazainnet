# Hybrid fallback V5

Optional administrator configuration: LOCAL_TRANSLATE_URL is the full /translate endpoint of a trusted privately managed LibreTranslate-compatible service; LOCAL_TRANSLATE_API_KEY is optional. No public translation service is selected by default. Only the abstract and keywords are sent; the thesis is not sent to this service. Browser translation uses only a model already available locally. If neither is available, the English-required export remains blocked with the draft preserved. ID-only journal templates can export without an English abstract.

Standard fallback targets the requested page count using at most three actual DOCX/PDF conversions; no guaranteed exact count or invented filler. The nearest measured candidate is retained. Existing reservation/confirmation rules are unchanged.

## Built-in translation (V5.1)
Docker now installs the official Argos ID→EN 1.9 model at build time and smoke-tests CPU inference. Runtime uses CTranslate2 int8 with one thread and one translation job per process; no API key or external transfer of document text. `/api/journal7/translation-status` reports installation (not translation quality). Optional `LOCAL_TRANSLATE_URL` remains a secondary private service. If the build or memory constraints prevent installation, retain the draft and report the problem. The offline model is not a generative academic writer; review translations. Numeric verification remains mandatory. Deploy the Docker image before testing on production.

## V5.3 tokenizer compatibility
Argos packages may use either SentencePiece or Moses/BPE. Both are supported using the corresponding tokenizer pipeline. CI still fails if actual model inference fails; the production Docker build instead keeps other services available and marks offline translation unavailable if model installation or smoke test fails. A `.smoke-ok` marker is required before the status endpoint reports the local model installed. No customer text is used for smoke tests.
