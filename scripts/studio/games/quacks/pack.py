"""検査した本編を使い、手元で観る一式と投稿用の一式を分ける。"""
import json
from pathlib import Path

from core.archive import archive, checksum, require_file

PUBLIC = ("watch.html", "film/movie.mp4", "movie.srt", "thumbnail.jpg", "chapters.txt", "credits.txt")


def posting(root, folder):
    # 概要欄の目次とクレジットは同じ版の本編で検査した内容から作る。
    chapters = (root / "chapters.txt").read_text(encoding="utf-8").strip()
    credits = (root / "credits.txt").read_text(encoding="utf-8").strip()
    titles = folder / "titles.txt"
    description = folder / "description.txt"
    titles.write_text("【クアックサルバー】もう1枚引く？ 4人のAI対戦で覚える遊び方とコツ\n", encoding="utf-8")
    description.write_text(
        "白の合計が6。次が白の1ならセーフ、白の2なら鍋が爆発。あなたならもう1枚引きますか？\n\n"
        "袋から材料を引き、薬を作って点を集める「クアックサルバー」。\n"
        "まず1回の流れを図で覚えてから、4人のAIが挑んだ全9回の対戦を追います。\n"
        "最初の鍋は1枚ずつ。初めての買い物では、5色の値段と効果を見比べます。\n"
        "得点表でネズミのしっぽを数えたら、次の鍋でどこから始められるのかも見てみましょう。\n\n"
        + chapters + "\n\n" + credits + "\n\n#クアックサルバー #ボードゲーム #ルール説明\n",
        encoding="utf-8",
    )
    archive(folder / "youtube.zip", {
        root / "film/movie.mp4": Path("movie.mp4"),
        root / "movie.srt": Path("subtitles.srt"),
        root / "thumbnail.jpg": Path("thumbnail.jpg"),
        root / "chapters.txt": Path("chapters.txt"),
        root / "credits.txt": Path("credits.txt"),
        titles: Path(titles.name),
        description: Path(description.name),
    })


def main(name):
    root = Path(".studio") / name
    report = json.loads(require_file(root / "qc/report.json").read_text(encoding="utf-8"))
    if report.get("ok") is not True:
        raise ValueError("本編の検査が完了していません")
    for key in (*PUBLIC, "record.json", "edit.json", "film/timeline.json"):
        if checksum(require_file(root / key)) != report["files"].get(key):
            raise ValueError(f"検査後に変更されています {key}")
    folder = Path(".studio/delivery") / name
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    archive(folder / "viewer.zip", {root / key: Path(key) for key in PUBLIC})
    posting(root, folder)
