"""タイムボムの投稿素材と、検算・再編集用の全視点の記録を分ける。"""
import json
import re
from pathlib import Path

from core.archive import archive, checksum, require_file

SEATS = {"RED", "BLUE", "GREEN", "YELLOW", "PURPLE"}
PUBLIC = ("film/movie.mp4", "film/subtitles.srt", "thumbnail.jpg", "titles.txt", "description.txt", "credits.txt", "chapters.txt")
AUDITED = ("record.json", "edit.json", "chapters.txt", "film/movie.mp4", "film/subtitles.srt", "replay/replay.json",
           "film/readings.tsv", "film/sounds.json", "film/timeline.json", "film/render.json")
PRIVATE = ("production.json", "cover.json", "film/mix.mp3", "film/mix.wav", "film/chapters.ffmeta",
           "replay/verification.json", "replay/editor.html", "replay/spectator.html",
           "qc/report.json", "qc/coverage.json", "qc/captions.json", "qc/frames.json", "qc/motion.json")
FONTS = ("BarlowCondensed-ExtraBold.ttf", "DelaGothicOne-Regular.ttf", "ZenKakuGothicNew-Black.ttf",
         "ZenKakuGothicNew-Bold.ttf", "barlowcondensed-OFL.txt", "delagothicone-OFL.txt", "zenkakugothicnew-OFL.txt")
DOCS = ("docs/studio/README.md", "docs/studio/credits.md", "docs/studio/design.md", "docs/games/time-bomb.md",
        *(f".agents/skills/bodobako-{role}/{leaf}" for role in ("play", "video")
          for leaf in ("SKILL.md", "agents/openai.yaml", "references/time-bomb.md")))


def read(path):
    return json.loads(require_file(path).read_text(encoding="utf-8"))


def library(record, timeline, order, previous=None):
    people = {pid: record["cast"][pid]["name"] for pid in order}
    people["NARRATOR"] = "解説"
    clips = []
    for c in timeline:
        speaker = c["speaker"]
        game_no = c.get("gameNo")
        quote = ""
        if c.get("source"):
            source = previous[1] if game_no == 1 else record
            row = source["rounds"][c["turn"] - 1]
            reply = next(p for p in row["replies"] if p["id"] == speaker)
            quote = reply[c["source"]]
            if c["source"] == "review":
                quote = quote[c["answer"]]
        clips.append(dict(game=game_no, at=c["start"]/30, speaker=speaker, turn=c["turn"], position=c["position"], original=quote,
                          cut=c["scene"] == "cut" and not c.get("flashback"), chapter=c.get("chapter"),
                          text=c["text"].replace("|", "").replace("\n", "")))
    first = f"../{previous[0]}/" if previous else ""
    data = json.dumps(dict(clips=clips, players=people, first=first), ensure_ascii=True, separators=(",", ":"))
    template = Path(__file__).with_name("collection.html").read_text(encoding="utf-8")
    return template.replace("__DATA__", data.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026"))


def previous_match(root, timeline, report, files):
    if all("gameNo" not in c for c in timeline):
        return None
    edit = read(root/"edit.json")
    name = edit.get("firstRecording", "")
    if (not re.fullmatch("[a-zA-Z0-9_-]+", name) or name == root.name or not edit["first"] or not edit["second"] or
            [c.get("gameNo") for c in timeline] != [1]*len(edit["first"]) + [2]*len(edit["second"])):
        raise ValueError("連戦の収録名と順序を確認してください")
    folder = root.parent/name
    for path in (folder/"record.json", folder/"replay/replay.json"):
        if report["files"].get(path.as_posix()) != checksum(require_file(path)):
            raise ValueError("１戦目も含めて studio:audit で検査してください")
        files.append(path)
    previous = read(folder/"record.json")
    if previous["game"] != "time-bomb" or previous["cast"].keys() != SEATS:
        raise ValueError("１戦目のゲームと席を確認してください")
    files.append(folder/"replay/verification.json")
    files.extend(folder/"replay"/(key+".html") for key in ("editor", "spectator", *sorted(SEATS)))
    return name, previous


def main(name):
    if not re.fullmatch("[a-zA-Z0-9_-]+", name):
        raise ValueError("収録名を指定してください")
    root = Path(".studio") / name
    out = Path(".studio/delivery") / name
    record = read(root / "record.json")
    order = read(root / "replay/replay.json")["ids"]
    if (record["game"] != "time-bomb" or record["cast"].keys() != SEATS or len(order) != 5 or set(order) != SEATS):
        raise ValueError("タイムボムの5人戦を指定してください")
    timeline = read(root / "film/timeline.json")
    report = read(root / "qc/report.json")
    if (not report.get("ok") or report["summary"]["shots"] != len(timeline) or
            report["summary"]["frames"] != timeline[-1]["start"] + timeline[-1]["frames"] or
            any(report["files"].get(key) != checksum(require_file(root/key)) for key in AUDITED)):
        raise ValueError("完成版を studio:audit で検査してください")
    description = require_file(root/"description.txt").read_text(encoding="utf-8")
    if ("VOICEVOX Nemo" not in description or
            require_file(root/"chapters.txt").read_text(encoding="utf-8").strip() not in description):
        raise ValueError("概要欄の章と音声クレジットを確認してください")
    files = [root / f for f in (*PUBLIC, *PRIVATE, *AUDITED)]
    previous = previous_match(root, timeline, report, files)
    files.extend(root / "replay" / (key + ".html") for key in order)
    files.extend(Path(".studio/fonts") / leaf for leaf in FONTS)
    files.extend(Path(leaf) for leaf in DOCS)
    for opt in ("qc/final-review.md", "sample.json", "sound/prompts.json", "studio.patch", "REBUILD.md"):
        if (root / opt).is_file():
            files.append(root / opt)
    used = set()
    for c in timeline:
        if c["audio"]:
            if not re.fullmatch(r"\.studio/voice/[a-f0-9]{32}\.wav", c["audio"]):
                raise ValueError("音声のパスを確認してください")
            files.extend((Path(c["audio"]), Path(c["audio"]+".kana")))
        if c["music"] != "none":
            used.add(c["music"])
        used.update(s["effect"] for s in c["sounds"])
    sounds = read(root / "film/sounds.json")
    if not isinstance(sounds, list) or {Path(f).stem for f in sounds} != used or len(sounds) != len(used):
        raise ValueError("使用した音源の一覧を確認してください")
    for file in sounds:
        wav = Path(file)
        if not (re.fullmatch("[a-z]+[.]wav", wav.name) and wav.parent in (root/"sound", Path(".studio/sound"))):
            raise ValueError("音源のパスを確認してください")
        files.append(wav)
    for file in files:
        require_file(file)
    local = root/"index.html"
    if local.is_symlink():
        raise ValueError("再生ページの書き込み先を確認してください")
    page = library(record, timeline, order, previous)
    local.write_text(page, encoding="utf-8")
    files.append(local)
    start = page.replace("<title>", f'<base href=".studio/{name}/">\n<title>', 1)
    out.mkdir(parents=True, exist_ok=True)
    archive(out/"youtube.zip", {root/f: Path(Path(f).name) for f in PUBLIC})
    archive(out/"production-private.zip", {f: f for f in files}, start)
