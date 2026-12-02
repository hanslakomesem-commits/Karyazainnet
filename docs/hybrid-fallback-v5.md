# Hybrid fallback V5

Optional administrator configuration: LOCAL_TRANSLATE_URL is the full /translate endpoint of a trusted privately managed LibreTranslate-compatible service; LOCAL_TRANSLATE_API_KEY is optional. No public translation service is selected by default. Only the abstract and keywords are sent; the thesis is not sent to this service. Browser translation uses only a model already available locally. If neither is available, the English-required export remains blocked with the draft preserved. ID-only journal templates can export without an English abstract.

Standard fallback targets the requested page count using at most three actual DOCX/PDF conversions; no guaranteed exact count or invented filler. The nearest measured candidate is retained. Existing reservation/confirmation rules are unchanged.
