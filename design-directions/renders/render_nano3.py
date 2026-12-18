"""Render the nine-directions contact sheet via OpenRouter images API.

Reads OPENROUTER_API_KEY from the credentials YAML (never printed), posts the
prompt, saves the raw JSON response, and decodes b64_json into a PNG.
"""
import base64
import json
import os
import struct
import sys
from pathlib import Path

import requests
import yaml

ROOT = Path(r"C:\Users\kobby\Dev\home_src\design-directions\renders")
CRED = Path(r"C:\Users\kobby\.dsh\.credentials.yaml")
PROMPT = ROOT / "nano3-prompt.txt"
RAW = ROOT / "nano3-response.json"
OUT = ROOT / "nine-directions-nano3.png"
MODEL = "google/gemini-nano-banana-3"
URL = "https://openrouter.ai/api/v1/images"


def find_key(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if str(k).upper() == "OPENROUTER_API_KEY" and isinstance(v, str):
                return v
            got = find_key(v)
            if got:
                return got
    elif isinstance(obj, list):
        for item in obj:
            got = find_key(item)
            if got:
                return got
    return None


def png_size(path):
    data = path.read_bytes()[:33]
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG signature"
    w, h = struct.unpack(">II", data[16:24])
    return w, h, len(path.read_bytes())


def main():
    try:
        creds = yaml.safe_load(CRED.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"CREDENTIAL_READ_ERROR: {type(exc).__name__}")
        return 2
    key = find_key(creds)
    if not key:
        print("CREDENTIAL_KEY_MISSING")
        return 2
    os.environ["OPENROUTER_API_KEY"] = key

    prompt = PROMPT.read_text(encoding="utf-8")
    payload = {
        "model": MODEL,
        "prompt": prompt,
        "aspect_ratio": "1:1",
        "size": "2K",
        "response_format": "b64_json",
        "n": 1,
    }
    headers = {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": "http://127.0.0.1:23443",
        "X-Title": "design-directions contact sheet",
    }
    print(f"POST {URL} model={MODEL} prompt_chars={len(prompt)}")
    try:
        resp = requests.post(URL, headers=headers, json=payload, timeout=300)
    except Exception as exc:
        print(f"REQUEST_ERROR: {type(exc).__name__}: {exc}")
        return 3

    RAW.write_text(resp.text, encoding="utf-8")
    print(f"HTTP {resp.status_code} raw_bytes={len(resp.text)}")
    try:
        body = resp.json()
    except Exception:
        print("NON_JSON_RESPONSE (first 600 chars):", resp.text[:600])
        return 4
    if resp.status_code >= 400 or "error" in body:
        err = body.get("error", body)
        print("API_ERROR:", json.dumps(err)[:800])
        return 5

    # Print non-sensitive metadata only.
    print("top_level_keys:", sorted(body.keys()))
    if "usage" in body:
        u = body["usage"]
        safe = {k: v for k, v in u.items() if k.lower() != "cost_details"} if isinstance(u, dict) else u
        print("usage:", json.dumps(safe)[:600])
    data = body.get("data") or []
    if not data:
        print("NO_DATA_ARRAY")
        return 6
    item = data[0]
    print("item_keys:", sorted(item.keys()) if isinstance(item, dict) else type(item).__name__)

    if item.get("b64_json"):
        png = base64.b64decode(item["b64_json"])
        OUT.write_bytes(png)
        print("decoded b64_json ->", OUT)
    elif item.get("url"):
        r = requests.get(item["url"], timeout=180)
        r.raise_for_status()
        OUT.write_bytes(r.content)
        print("downloaded url ->", OUT)
    else:
        print("NO_IMAGE_PAYLOAD")
        return 7

    w, h, n = png_size(OUT)
    print(f"PNG_OK bytes={n} dimensions={w}x{h}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
