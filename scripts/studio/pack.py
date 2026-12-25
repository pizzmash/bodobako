"""収録の公開用ファイルと再編集用の非公開ファイルを、許可した項目から別々にまとめる。"""
import hashlib
import json
import os
import re
import sys
import zipfile
from pathlib import Path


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


def archive(destination, entries):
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
        package.writestr("SHA256SUMS.txt", "".join(manifest))
    with zipfile.ZipFile(temp) as check:
        if check.testzip() is not None:
            raise ValueError("ZIP の検査に失敗しました")
    temp.replace(destination)
    print(f"{destination} {len(entries)}ファイル {destination.stat().st_size:,} bytes")


def main(name):
    if not re.fullmatch("[a-zA-Z0-9_-]+", name):
        raise ValueError("収録名を指定してください")
    root = Path(".studio") / name
    out = Path(".studio/delivery") / name
    out.mkdir(parents=True, exist_ok=True)
    public = ["film/movie.mp4", "film/subtitles.srt", "thumbnail.jpg", "titles.txt", "description.txt",
              "credits.txt", "chapters.txt"]
    public_entries = {root / f: Path(f).name for f in public}
    private = public + ["record.json", "edit.json", "cover.json", "review.html", "film/timeline.json",
                        "film/readings.tsv", "film/chapters.ffmeta", "film/mix.wav", "film/mix.mp3", "replay/replay.json",
                        "replay/stats.json", "replay/verification.json", "replay/editor.html",
                        "replay/spectator.html", "qc/report.json", "qc/labels.json", "production.json"]
    entries = {root / f: root / f for f in private}
    record = json.loads(require_file(root / "record.json").read_text())
    for player in record["cast"]:
        if not re.fullmatch("[A-Z][A-Z0-9_]{0,19}", player):
            raise ValueError("プレイヤー ID を確認してください")
        frame = root / "replay" / (player + ".html")
        entries[frame] = frame
    timeline = json.loads(require_file(root / "film/timeline.json").read_text())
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
        for sound in [cue.get("music"), cue.get("effect")]:
            if sound and sound != "none":
                if not re.fullmatch("[a-z]+", sound):
                    raise ValueError("音源名を確認してください")
                wav = Path(".studio/sound") / (sound + ".wav")
                entries[wav] = wav
    art = ["VEGA", "SIRIUS", "ALTAIR", "RIGEL", "SPICA"]
    if any(cue["scene"] == "harbor" for cue in timeline):
        art.append("HARBOR")
    for insert in ["RIBBON", "KEY", "LEAVES"]:
        if any(cue.get("image") == insert for cue in timeline):
            art.append(insert)
    for role in art:
        for ext in [".png", ".txt"]:
            source = Path(".studio/art") / (role + ext)
            entries[source] = source
    for source in Path(".studio/fonts").iterdir():
        if source.suffix == ".ttf" or source.name.endswith("-OFL.txt"):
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
    archive(out / "production-private.zip", entries)


if __name__ == "__main__":
    os.umask(0o077)
    main(sys.argv[1])
