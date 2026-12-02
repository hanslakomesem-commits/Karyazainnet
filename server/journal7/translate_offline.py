"""Bounded, offline translation. No network access or customer text logging."""
import json
import os
import pathlib
import re
import sys
import ctranslate2
import sentencepiece as spm

def translate(payload):
    root = pathlib.Path(os.environ.get("ZAIN_TRANSLATE_MODEL", "/opt/zain-translate/model-id-en"))
    if (root / "sentencepiece.model").is_file():
        tokenizer = spm.SentencePieceProcessor(model_file=str(root / "sentencepiece.model"))
        encode = lambda text: tokenizer.encode(text, out_type=str)
        decode = lambda tokens: tokenizer.decode(tokens).replace("▁", " ").replace("_", " ")
    elif (root / "bpe.model").is_file():
        # Match the upstream Argos BPE pipeline using lightweight dependencies.
        from sacremoses import MosesTokenizer, MosesDetokenizer, MosesPunctNormalizer
        from subword_nmt.apply_bpe import BPE
        normalizer = MosesPunctNormalizer(lang="id")
        tokenizer = MosesTokenizer(lang="id")
        detokenizer = MosesDetokenizer(lang="en")
        with (root / "bpe.model").open(encoding="utf-8") as codes:
            bpe = BPE(codes)
        def encode(text):
            return bpe.segment_tokens(tokenizer.tokenize(normalizer.normalize(text)))
        def decode(tokens):
            return detokenizer.detokenize(" ".join(tokens).replace("@@ ", "").split(" "))
    else:
        raise RuntimeError("No supported Argos tokenizer installed")
    translator = ctranslate2.Translator(str(root / "model"), device="cpu",
                                        compute_type="int8", inter_threads=1, intra_threads=1)
    def one(text):
        # Sentence-level translation; prevent silent model truncation.
        paragraphs = []
        for p in text.splitlines():
            if not p.strip():
                continue
            chunks = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", p.strip())
            sentences = []
            for chunk in chunks:
                tokens = encode(chunk)
                if not tokens:
                    continue
                if len(tokens) > 250:
                    raise ValueError("Sentence exceeds safe translation limit")
                output = translator.translate_batch([tokens], beam_size=2,
                    max_input_length=256, max_decoding_length=384, replace_unknowns=True)
                words = decode(output[0].hypotheses[0]).strip()
                if not words or "<unk>" in words:
                    raise ValueError("Incomplete translation")
                sentences.append(words)
            paragraphs.append(" ".join(sentences))
        return "\n\n".join(paragraphs)
    return {"abstractEn": one(payload["abstractId"]),
            "keywordsEn": [one(x) for x in payload["keywordsId"]]}

if __name__ == "__main__":
    if "--smoke" in sys.argv:
        sample = {"abstractId": "Penelitian ini bertujuan untuk mengetahui strategi pembelajaran siswa.",
                  "keywordsId": ["pendidikan", "strategi pembelajaran"]}
        result = translate(sample)
        assert result["abstractEn"] and result["abstractEn"] != sample["abstractId"]
        assert any(word in result["abstractEn"].lower() for word in ("study", "research", "learning", "student")), "Expected English research vocabulary"
        assert len(result["keywordsEn"]) == 2 and all(result["keywordsEn"])
        print("Offline ID-EN smoke test passed: " + result["abstractEn"])
        print("Keywords: " + ", ".join(result["keywordsEn"]))
    else:
        result = translate(json.load(sys.stdin))
        print(json.dumps(result, ensure_ascii=False))
