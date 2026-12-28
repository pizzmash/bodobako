"""ニャーメンズの公開物７点と、非公開の再編集・試写用データを分離する。"""
import json
import re
from pathlib import Path

from core.archive import archive, checksum, require_file

COLORS = dict(RED="#ff8683", BLUE="#70caff", YELLOW="#ffda43", GREEN="#69e8ae", PURPLE="#ccacff")
PUBLIC = ("film/movie.mp4", "film/subtitles.srt", "thumbnail.jpg", "titles.txt", "description.txt", "credits.txt", "chapters.txt")
AUDITED = ("record.json", "edit.json", "chapters.txt", "film/movie.mp4", "film/subtitles.srt",
           "film/readings.tsv", "film/sounds.json", "film/timeline.json", "film/render.json")
PRIVATE = ("production.json", "cover.json", "film/mix.mp3", "film/mix.wav", "film/chapters.ffmeta",
           "replay/verification.json", "replay/editor.html", "replay/spectator.html", "replay/replay.json",
           "qc/report.json", "qc/coverage.json", "qc/captions.json", "qc/motion.json")
FONTS = ("BarlowCondensed-ExtraBold.ttf", "DelaGothicOne-Regular.ttf", "ZenKakuGothicNew-Black.ttf",
         "ZenKakuGothicNew-Bold.ttf", "barlowcondensed-OFL.txt", "delagothicone-OFL.txt", "zenkakugothicnew-OFL.txt")
DOCS = ("docs/studio/README.md", "docs/studio/credits.md", "docs/studio/design.md", "docs/games/nyamens.md",
        *(f".agents/skills/bodobako-{role}/{leaf}" for role in ("play", "video")
          for leaf in ("SKILL.md", "agents/openai.yaml", "references/nyamens.md")))
ART = ("nyamens", "assassin", "shirokuma", "okami", "tuning")


def library(record, timeline, order):
    cast = record["cast"]
    people = {pid: {"name": cast[pid]["name"], "color": COLORS[pid]} for pid in order}
    people["NARRATOR"] = {"name": "解説", "color": "#ffce58"}
    clips = []
    for i, c in enumerate(timeline):
        turn, speaker = c["turn"], c["speaker"]
        source = c.get("source")
        original = ""
        label = ""
        if source:
            row = record["rounds"][turn-1]
            reply = next(p for p in row["replies"] if p["id"] == speaker)
            if source == "review":
                original = reply["review"][c["answer"]]
                label = "結果開示前の取材"
            elif source == "privateComment":
                original = reply[source]
                label = "対局中の個別コメント"
            elif source == "publicSpeech":
                original = reply[source]
                label = "感想戦" if row["stage"] == "salon" else "公開発言"
                if c.get("to"):
                    label += " → " + "・".join(people[p]["name"] for p in c["to"])
                if c.get("together") or c["scene"] == "duo":
                    label += "　同じ巡に別々に書いた文"
            else:
                raise ValueError("未対応の発言元です")
        # 公開直後に置けず失敗する別案は、配置手の一覧が空になる。
        if c.get("alternate") is not None or c.get("assume") or c["scene"] == "fork":
            label = "仮定の検算"
        steps = (c.get("end", turn) - turn) if c["scene"] == "place" else 0
        clips.append(dict(i=i, at=c["start"]/30, id=speaker, turn=turn, position=c["position"], steps=steps,
                          pace=round(c.get("pace", .96)*30)/30, label=label, original=original,
                          text=c["text"].replace("|", "").replace("\n", ""), title=c.get("title", "盤面"),
                          chapter=c.get("chapter", "" if i else "オープニング")))
    data = json.dumps(dict(clips=clips, players=people), ensure_ascii=True, separators=(",", ":"))
    template = Path(__file__).with_name("collection.html").read_text(encoding="utf-8")
    # HTML 内の台詞はデータとして埋め、テンプレート内で textContent として表示する。
    return template.replace("__DATA__", data.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026"))


def read(file):
    return json.loads(require_file(file).read_text(encoding="utf-8"))


def main(name):
    if not re.fullmatch("[A-Za-z0-9_-]+", name):
        raise ValueError("収録名を指定してください")
    root = Path(".studio") / name
    out = Path(".studio/delivery") / name
    record = read(root / "record.json")
    order = read(root / "replay/replay.json")["ids"]
    if (record["game"] != "nyamens" or record["cast"].keys() != COLORS.keys()
            or len(order) != 5 or set(order) != set(COLORS)):
        raise ValueError("対戦記録と５席を確認してください")
    timeline = read(root / "film/timeline.json")
    report = read(root / "qc/report.json")
    summary = report["summary"]
    if (not report.get("ok") or summary["shots"] != len(timeline) or
            summary["frames"] != timeline[-1]["start"] + timeline[-1]["frames"] or
            any(report["files"].get(key) != checksum(require_file(root/key)) for key in AUDITED)):
        raise ValueError("完成版を studio:audit で検査してください")
    description = require_file(root/"description.txt").read_text(encoding="utf-8")
    if ("VOICEVOX Nemo" not in description or
            require_file(root/"chapters.txt").read_text(encoding="utf-8").strip() not in description):
        raise ValueError("概要欄の章と音声クレジットを確認してください")
    public = {root / f: Path(f).name for f in PUBLIC}
    files = [root / f for f in (*PUBLIC, *PRIVATE, *AUDITED)]
    files.extend(root / "replay" / (key + ".html") for key in order)
    files.extend(root / "art" / (key + ".svg") for key in ART)
    if read(root / "cover.json").get("layout") == "lineup":
        files.extend(root / "art" / f"cover-{key}.png" for key in ("background", "players"))
    files.extend(Path(".studio/fonts") / leaf for leaf in FONTS)
    files.extend(Path(leaf) for leaf in DOCS)
    for opt in ("qc/final-review.md", "qc/frames.json", "qc/cues.tsv", "sound/prompts.json", "sample.json"):
        if (root / opt).is_file():
            files.append(root / opt)
    used = set()
    for clip in timeline:
        if clip["audio"]:
            if not re.fullmatch(r"\.studio/voice/[a-f0-9]{32}\.wav", clip["audio"]):
                raise ValueError("音声キャッシュのパスが不正です")
            files.extend((Path(clip["audio"]), Path(clip["audio"]+".kana")))
        if clip["music"] != "none":
            used.add(clip["music"])
        used.update(s["effect"] for s in clip["sounds"])
    sounds = read(root / "film/sounds.json")
    if not isinstance(sounds, list) or {Path(f).stem for f in sounds} != used or len(sounds) != len(used):
        raise ValueError("使用した音源の一覧を確認してください")
    for file in sounds:
        wav = Path(file)
        if not (re.fullmatch("[a-z]+[.]wav", wav.name) and wav.parent in (root/"sound", Path(".studio/sound"))):
            raise ValueError("音源のパスが不正です")
        files.append(wav)
    for file in files:
        require_file(file)
    local = root/"index.html"
    if local.is_symlink():
        raise ValueError("再生ページの書き込み先を確認してください")
    page = library(record, timeline, order)
    local.write_text(page, encoding="utf-8")
    files.append(local)
    start = page.replace("<title>", f'<base href=".studio/{name}/">\n<title>', 1)
    out.mkdir(parents=True, exist_ok=True)
    archive(out/"youtube.zip", {key: Path(value) for key, value in public.items()})
    archive(out/"production-private.zip", {f: f for f in files}, start)
