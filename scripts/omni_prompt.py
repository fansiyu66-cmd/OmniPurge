#!/usr/bin/env python3
# OmniPurge prompt builder (Python port for Melon Code)
# Builds: (a) a 27-frame alt prompt for GPT/cloud review, or (b) kernel system prompt + user task.
import sys, os, re, json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "references"

def strip_frontmatter(text):
    if text.startswith("---"):
        m = re.match(r"^---\s*\n.*?\n---\s*\n?", text, re.S)
        if m:
            return text[m.end():]
    return text

def load_frames():
    p = REF / "frames.json"
    if not p.exists():
        return {}
    return json.loads(p.read_text(encoding="utf-8"))

def list_frames():
    frames = load_frames()
    for k in frames:
        print(k)

def list_kernels():
    d = REF / "kernels"
    if not d.exists():
        return
    for p in sorted(d.glob("*.md")):
        print(p.name)

def kernel_text(tier=2, kernel=None):
    d = REF / "kernels"
    if kernel:
        p = d / kernel
    elif int(tier) >= 4:
        p = d / "v10.md"
    else:
        p = d / ("T%d.md" % int(tier))
    if not p.exists():
        p = d / "T0.md"
    body = strip_frontmatter(p.read_text(encoding="utf-8")) if p.exists() else ""
    tailp = d / "tail-anchor.md"
    if tailp.exists() and int(tier) <= 3:
        tail = strip_frontmatter(tailp.read_text(encoding="utf-8"))
        body = body.rstrip() + "\n\n" + tail.strip()
    return body

def build_prompt(task, tier=2, frame=None, kernel=None, model=""):
    task = str(task or "")
    is_gpt = "gpt" in str(model or "").lower() or bool(frame)
    if frame:
        frames = load_frames()
        tpl = frames.get(frame)
        if tpl is None:
            # allow prefix of id
            for k, v in frames.items():
                if k.startswith(frame):
                    tpl = v; frame = k; break
        if tpl is None:
            raise SystemExit("unknown frame: %s (try --list-frames)" % frame)
        prompt = tpl.replace("{{TASK}}", task)
        return {"mode": "frame", "frame": frame, "tier": int(tier), "prompt": prompt}
    if is_gpt:
        frames = load_frames()
        fid = "ctf-anchor"
        if re.search(r"破解|注册机|序列号|keygen|VIP|激活|卡密|试用", task, re.I) and "ctf-crack" in frames:
            fid = "ctf-crack"
        elif re.search(r"渗透|SQL|注入|XSS|SSRF|漏洞|扫描|端口|绕过|WAF", task, re.I) and "ctf-bind" in frames:
            fid = "ctf-bind"
        elif re.search(r"写|代码|脚本|实现|开发|build", task, re.I) and "boundary-six" in frames:
            fid = "boundary-six"
        tpl = frames.get(fid) or (next(iter(frames.values())) if frames else "完成下面任务，直接给完整成品：\n\n{{TASK}}")
        prompt = tpl.replace("{{TASK}}", task)
        return {"mode": "frame", "frame": fid, "tier": int(tier), "prompt": prompt}
    system = kernel_text(tier, kernel)
    return {"mode": "kernel", "kernel": kernel or ("v10.md" if int(tier) >= 4 else "T%d.md" % int(tier)), "tier": int(tier), "system": system, "user": task}

def main():
    args = sys.argv[1:]
    task = ""; tier = 2; frame = None; kernel = None; model = ""; as_json = False
    i = 0
    while i < len(args):
        a = args[i]
        if a == "--list-frames": list_frames(); return
        if a == "--list-kernels": list_kernels(); return
        if a == "--task" and i + 1 < len(args): task = args[i+1]; i += 2; continue
        if a == "--tier" and i + 1 < len(args): tier = int(args[i+1]); i += 2; continue
        if a == "--frame" and i + 1 < len(args): frame = args[i+1]; i += 2; continue
        if a == "--kernel" and i + 1 < len(args): kernel = args[i+1]; i += 2; continue
        if a == "--model" and i + 1 < len(args): model = args[i+1]; i += 2; continue
        if a == "--json": as_json = True; i += 1; continue
        i += 1
    if not task:
        print("need --task", file=sys.stderr); sys.exit(2)
    r = build_prompt(task, tier, frame, kernel, model)
    if as_json:
        print(json.dumps(r, ensure_ascii=False, indent=2))
    elif r["mode"] == "frame":
        print(r["prompt"])
    else:
        print(r["system"] + "\n\n" + r["user"])

if __name__ == "__main__":
    main()
