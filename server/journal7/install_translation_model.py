"""Install only the official Indonesian -> English Argos model, at image build time."""
import json
import os
import pathlib
import shutil
import tempfile
import urllib.request
import zipfile

URLS = ("https://data.argosopentech.com/argospm/v1/translate-id_en-1_9.argosmodel",
        "https://argos-net.com/v1/translate-id_en-1_9.argosmodel")
root = pathlib.Path(os.environ.get("ZAIN_TRANSLATE_MODEL", "/opt/zain-translate/model-id-en"))
root.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    archive = pathlib.Path(tmp) / "model.argosmodel"
    for url in URLS:
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "ZAINNET-model-installer/1.0"})
            with urllib.request.urlopen(request, timeout=120) as response, archive.open("wb") as out:
                shutil.copyfileobj(response, out)
            if not zipfile.is_zipfile(archive):
                raise ValueError("Downloaded file is not an Argos package")
            break
        except (OSError, ValueError) as error:
            print(f"Official model host unavailable: {type(error).__name__}")
    else:
        raise RuntimeError("Both official model hosts unavailable")
    with zipfile.ZipFile(archive) as z:
        metadata = [n for n in z.namelist() if pathlib.PurePosixPath(n).name == "metadata.json"]
        assert len(metadata) == 1, "Unexpected package metadata"
        info = json.loads(z.read(metadata[0]))
        assert info["from_code"] == "id" and info["to_code"] == "en", "Incorrect language pair"
        prefix = str(pathlib.PurePosixPath(metadata[0]).parent)
        prefix = "" if prefix == "." else prefix + "/"
        for n in z.namelist():
            if not n.startswith(prefix) or n.endswith("/"):
                continue
            rel = pathlib.PurePosixPath(n[len(prefix):])
            if rel.is_absolute() or ".." in rel.parts:
                raise ValueError("Unsafe archive path")
            if str(rel) not in ("sentencepiece.model", "bpe.model", "metadata.json") and (not rel.parts or rel.parts[0] != "model"):
                continue
            dest = root.joinpath(*rel.parts)
            dest.parent.mkdir(parents=True, exist_ok=True)
            with z.open(n) as src, dest.open("wb") as out:
                shutil.copyfileobj(src, out)
assert (root / "model" / "model.bin").is_file()
tokenizers = [name for name in ("sentencepiece.model", "bpe.model") if (root / name).is_file()]
if not tokenizers:
    raise RuntimeError("No supported tokenizer found in Argos package")
print("Installed Argos Indonesian-English model 1.9; tokenizer: " + ", ".join(tokenizers))
