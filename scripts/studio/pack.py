"""収録の公開用ファイルと再編集用の非公開ファイルを、許可した項目から別々にまとめる。"""
import hashlib
import html
import json
import os
import re
import sys
import zipfile
from pathlib import Path


PIECES = dict(RED="#ff5b56", BLUE="#54baff", YELLOW="#ffda43", GREEN="#56df97", PURPLE="#bb8bff")


def require_file(path):
    if not path.is_file() or path.is_symlink() or not path.stat().st_size:
        raise ValueError(f"ファイルを確認してください {path}")
    return path


def checksum(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def library(root, timeline, cast, reports):
    title = require_file(root / "titles.txt").read_text().splitlines()[0]

    def clock(frame):
        minutes, seconds = divmod(frame // 30, 60)
        return f"{minutes:02d}:{seconds:02d}"

    chapters = []
    for cue in timeline:
        if cue["start"] and not cue.get("chapter"):
            continue
        label = html.escape(cue.get("chapter", "オープニング"))
        chapters.append(f'<button data-start="{cue["start"] / 30:.6f}"><time>{clock(cue["start"])}</time>{label}</button>')
    seats = []
    colors = dict(VEGA="#ff98b8", SIRIUS="#c39bff", ALTAIR="#ffab49", RIGEL="#6bc3ff", SPICA="#79e4a4")
    sample = dict(zip("ABCDE", colors))
    contest = cast.keys() == PIECES.keys()
    if contest:
        colors = PIECES
    for seat, info in cast.items():
        role = sample.get(seat, seat)
        if role not in colors:
            raise ValueError("映像用の配役を確認してください")
        style = f"--color:{colors[role]};--image:url('../art/{role}.png')"
        if contest:
            style = f"--color:{colors[role]};--image:url('faces/{role}.png');background-size:contain;background-color:transparent"
        seats.append(f'<a class="row seatlink" href="replay/{seat}.html"><b class="seat">'
                     f'<i class="face" style="{style}"></i>{html.escape(info["name"])}</b><span>本人の視点</span></a>')
    links = [f'<a class="row" href="{path}">{label}<span>{Path(path).suffix[1:].upper()}</span></a>'
             for path, label in reports.items()]
    if contest:
        links.insert(0, '<a class="row" href="qc/coverage.json">全手番とカードの掲載記録<span>JSON</span></a>')
    guide = '<a class="row" href="guide.html">編集用の手札・選択肢の照合<span>全５席 ↗</span></a>' if contest else ""
    if contest:
        guide += '<a class="row" href="../../docs/studio/viewer.md">本編の編集方針と再生成手順<span>MD</span></a>'
        guide += '<a class="row" href="../../docs/games/hellapagos.md">ルールとカード一覧<span>MD</span></a>'
        guide += '<a class="row" href="../../docs/studio/recut.md">前の試写版の検証記録<span>MD</span></a>'
    values = {"TITLE": html.escape(title), "TIME": clock(timeline[-1]["start"] + timeline[-1]["frames"]), "GUIDE": guide,
              "PROGRESS": "island02" if contest else "progress",
              "CHAPTERS": "".join(chapters), "SEATS": "".join(seats), "REPORTS": "".join(links)}
    template = Path(__file__).with_name("collection.html").read_text()
    page = re.sub(r"__([A-Z]+)__", lambda m: values[m[1]], template)
    index = root / "index.html"
    if index.is_symlink():
        raise ValueError("制作資料の出力先を確認してください")
    index.write_text(page)
    # 展開後すぐに開けるよう、隠しフォルダーの外にも相対参照の入口を用意する。
    return page.replace("<title>", f'<base href=".studio/{root.name}/">\n<title>', 1)


def archive(destination, entries, start_page=None):
    temp = destination.with_suffix(".part")
    manifest = []
    with zipfile.ZipFile(temp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=3) as package:
        for original, member in entries.items():
            require_file(original)
            if member.is_absolute() or ".." in member.parts:
                raise ValueError("相対パスを指定してください")
            compressed = {".png", ".mp4", ".mp3", ".jpg", ".html"}
            mode = zipfile.ZIP_STORED if original.suffix in compressed else zipfile.ZIP_DEFLATED
            package.write(original, member.as_posix(), compress_type=mode)
            manifest.append(f"{checksum(original)}  {member.as_posix()}\n")
        if start_page is not None:
            body = start_page.encode("utf-8")
            package.writestr("START.html", body)
            manifest.append(f"{hashlib.sha256(body).hexdigest()}  START.html\n")
        package.writestr("SHA256SUMS.txt", "".join(manifest))
    with zipfile.ZipFile(temp) as check:
        if check.testzip() is not None:
            raise ValueError("ZIP の検査に失敗しました")
    temp.replace(destination)
    print(f"{destination} {len(manifest)}ファイル {destination.stat().st_size:,} bytes")


def main(name):
    if not re.fullmatch("[a-zA-Z0-9_-]+", name):
        raise ValueError("収録名を指定してください")
    root = Path(".studio") / name
    out = Path(".studio/delivery") / name
    out.mkdir(parents=True, exist_ok=True)
    public = ["film/movie.mp4", "film/subtitles.srt", "thumbnail.jpg", "titles.txt", "description.txt",
              "credits.txt", "chapters.txt"]
    public_entries = {root / f: Path(f).name for f in public}
    private = public + ["record.json", "edit.json", "cover.json", "review.html", "index.html", "film/timeline.json",
                        "film/readings.tsv", "film/chapters.ffmeta", "film/mix.wav", "film/mix.mp3", "replay/replay.json",
                        "replay/stats.json", "replay/verification.json", "replay/editor.html",
                        "replay/spectator.html", "qc/report.json", "qc/labels.json", "production.json"]
    entries = {root / f: root / f for f in private}
    record = json.loads(require_file(root / "record.json").read_text())
    contest = record["cast"].keys() == PIECES.keys()
    if contest:
        for f in ["guide.html", "qc/coverage.json", *("faces/" + k + ".png" for k in PIECES)]:
            entries[root / f] = root / f
        for source in ["docs/studio/island02.md", "docs/studio/recut.md", "docs/studio/viewer.md",
                       "docs/games/hellapagos.md",
                       ".agents/skills/bodobako-play/SKILL.md",
                       ".agents/skills/bodobako-play/agents/openai.yaml",
                       ".agents/skills/bodobako-video/SKILL.md",
                       ".agents/skills/bodobako-video/agents/openai.yaml",
                       *(f"docs/games/hellapagos/{topic}.md" for topic in ["art", "cards", "survival", "examples", "online"])]:
            entries[Path(source)] = Path(source)
    for player in record["cast"]:
        if not re.fullmatch("[A-Z][A-Z0-9_]{0,19}", player):
            raise ValueError("プレイヤー ID を確認してください")
        frame = root / "replay" / (player + ".html")
        entries[frame] = frame
    timeline = json.loads(require_file(root / "film/timeline.json").read_text())
    summary = json.loads(require_file(root / "qc/report.json").read_text())["summary"]
    if (summary["shots"] != len(timeline) or
            summary["frames"] != timeline[-1]["start"] + timeline[-1]["frames"]):
        raise ValueError("編集後の映像を studio:audit で検査してください")
    reports = {"qc/final-review.md": "完成版の確認記録", "qc/first-review.md": "初稿の独立レビュー"}
    if contest:
        reports["qc/local-verification.json"] = "収録記録と完成版の照合"
        reports["qc/frames.json"] = "全カットの編集時と書き出し後の比較"
        # 収録した卓以外のメモや、試写作業中の画像は含めない。
        for leaf, label in [
            ("viewer.md", "初版の批評　初見の視聴者"), ("dialogue.md", "初版の批評　会話と人物関係"),
            ("rules.md", "初版の批評　ルールと選択肢"), ("visual.md", "初版の批評　画面と文字"),
            ("editor.md", "初版の批評　音声と構成"), ("intro.md", "再編集途中の冒頭試写"),
            ("recut.md", "再試写　初見の視聴者"), ("recut-audio.md", "再試写　声と音響"),
            ("recut-story.md", "再試写　展開と画面"), ("wipes.json", "場面転換の全箇所の検査"),
            ("youtube-before.md", "前の試写版の再点検　初見で楽しめるか"),
            ("youtube-pilot.md", "本編の途中試写　冒頭・小画面・音声"),
            ("youtube-edit.md", "本編の途中試写　伏線と対戦記録の照合"),
            ("youtube-final.md", "完成映像の独立レビュー"),
            ("captions.json", "全フレームの字幕と無言区間の検査"),
            ("whole-motion.json", "全編を通した画面の逆戻りの検査"),
        ]:
            reports["qc/readability/" + leaf] = label
    reports = {path: label for path, label in reports.items() if (root / path).is_file()}
    for path in reports:
        entries[root / path] = root / path
    start_page = library(root, timeline, record["cast"], reports)
    for cue in timeline:
        for path in [cue["audio"], cue.get("second", {}).get("audio")]:
            if not path:
                continue
            if not re.fullmatch(r"\.studio/voice/[a-f0-9]{32}\.wav", path):
                raise ValueError("音声キャッシュのパスが不正です")
            audio = Path(path)
            entries[audio] = audio
            kana = audio.with_suffix(".wav.kana")
            if kana.is_file():
                entries[kana] = kana
        layers = ["thud"] if cue.get("effect") == "report" else []
        if contest and cue.get("source") == "privateComment" and not cue.get("effect"):
            layers.append("bell")
        for sound in [cue.get("music"), cue.get("effect"), *layers]:
            if sound and sound != "none":
                if not re.fullmatch("[a-z]+", sound):
                    raise ValueError("音源名を確認してください")
                wav = Path(".studio/sound") / (sound + ".wav")
                entries[wav] = wav
    art = [] if contest else ["VEGA", "SIRIUS", "ALTAIR", "RIGEL", "SPICA"]
    if any(cue["scene"] == "harbor" for cue in timeline):
        art.append("HARBOR")
    for insert in ["RIBBON", "KEY", "LEAVES"]:
        if any(cue.get("image") == insert for cue in timeline):
            art.append(insert)
    for role in art:
        for ext in [".png", ".txt"]:
            source = Path(".studio/art") / (role + ext)
            entries[source] = source
    for file in ["BarlowCondensed-ExtraBold.ttf", "DelaGothicOne-Regular.ttf", "ZenKakuGothicNew-Black.ttf",
                 "ZenKakuGothicNew-Bold.ttf", "barlowcondensed-OFL.txt", "delagothicone-OFL.txt",
                 "zenkakugothicnew-OFL.txt"]:
        source = Path(".studio/fonts") / file
        entries[source] = source
    for allowed in [".studio/sound/prompts.txt", "docs/studio/README.md", "docs/studio/credits.md",
                    "docs/studio/design.md", "docs/studio/progress.md"]:
        entries[Path(allowed)] = Path(allowed)
    for frame in (root / "film/boards").glob("*.png"):
        if re.fullmatch("[a-f0-9]{28}", frame.stem):
            entries[frame] = frame
    for path in entries:
        require_file(path)
    archive(out / "youtube.zip", {path: Path(leaf) for path, leaf in public_entries.items()})
    archive(out / "production-private.zip", entries, start_page)


if __name__ == "__main__":
    os.umask(0o077)
    main(sys.argv[1])
