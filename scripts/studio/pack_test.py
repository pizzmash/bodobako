"""Python 標準機能だけで収録用 ZIP とローカル再生ページの境界を検査する。"""
import hashlib
import json
import os
import tempfile
import unittest
import zipfile
from pathlib import Path

from pack import main


class PackTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(temp.name)
        self.root = Path(".studio/mock")
        self.output = Path(".studio/delivery/mock")
        self.root.mkdir(parents=True)
        for name in ["titles.txt", "credits.txt", "description.txt", "chapters.txt", "thumbnail.jpg",
                     "edit.json", "cover.json", "review.html", "production.json", "qc/labels.json",
                     "film/movie.mp4", "film/mix.wav", "film/mix.mp3", "film/chapters.ffmeta",
                     "film/subtitles.srt", "film/readings.tsv", "replay/editor.html", "replay/spectator.html",
                     "replay/replay.json", "replay/verification.json", "replay/stats.json", "table.bin",
                     "replay/A.html", "replay/SPICA.html", ".env"]:
            path = self.root / name
            path.parent.mkdir(exist_ok=True)
            path.write_text(name)
        (self.root / "titles.txt").write_text("見出し & <script>test</script>\n第二候補\n")
        (self.root / "record.json").write_text(json.dumps({
            "cast": {"A": {"name": "<A>"}, "SPICA": {"name": "スピカ", "profile": "private-role"}}}))
        (self.root / "qc/report.json").write_text('{"summary":{"frames":661,"shots":2}}')
        self.timeline = self.root / "film/timeline.json"
        self.timeline.write_text(json.dumps([
            {"start": 0, "frames": 332, "scene": "title", "audio": "", "music": "none"},
            {"start": 332, "frames": 329, "scene": "duet", "audio": "", "chapter": "A < B",
             "second": {"audio": ".studio/voice/" + "a" * 32 + ".wav"}}]))
        for person in ["VEGA", "SIRIUS", "ALTAIR", "RIGEL", "SPICA"]:
            for ext in ["png", "txt"]:
                path = Path(".studio/art") / (person + "." + ext)
                path.parent.mkdir(exist_ok=True)
                path.write_text(person)
        for f in ["BarlowCondensed-ExtraBold.ttf", "DelaGothicOne-Regular.ttf", "ZenKakuGothicNew-Black.ttf",
                  "ZenKakuGothicNew-Bold.ttf", "barlowcondensed-OFL.txt", "delagothicone-OFL.txt",
                  "zenkakugothicnew-OFL.txt", "other.ttf"]:
            path = Path(".studio/fonts") / f
            path.parent.mkdir(exist_ok=True)
            path.write_text(f)
        for f in [".studio/sound/prompts.txt", ".studio/sound/unrelated.wav", ".studio/voice/" + "a" * 32 + ".wav",
                  "docs/studio/README.md", "docs/studio/credits.md", "docs/studio/design.md", "docs/studio/progress.md"]:
            path = Path(f)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(f)

    def test_quacks_verified_viewer_and_upload(self):
        (self.root / "record.json").write_text('{"game":"quacks","cast":{"C":"private-role"}}')
        (self.root / "watch.html").write_text('<video src="film/movie.mp4" poster="thumbnail.jpg"></video>')
        (self.root / "movie.srt").write_text("字幕")
        public = {"watch.html", "film/movie.mp4", "movie.srt", "thumbnail.jpg", "chapters.txt", "credits.txt"}
        files = {k: hashlib.sha256((self.root / k).read_bytes()).hexdigest()
                 for k in public | {"record.json", "edit.json", "film/timeline.json"}}
        report = self.root / "qc/report.json"
        with self.assertRaisesRegex(ValueError, "検査が完了"):
            main("mock")
        report.write_text(json.dumps({"ok": True, "files": files}))
        main("mock")
        with zipfile.ZipFile(self.output / "viewer.zip") as z:
            self.assertEqual(set(z.namelist()), public | {"SHA256SUMS.txt"})
            self.assertNotIn(b"private-role", b"".join(z.read(k) for k in z.namelist()))
        with zipfile.ZipFile(self.output / "youtube.zip") as z:
            self.assertEqual(set(z.namelist()), {"movie.mp4", "subtitles.srt", "thumbnail.jpg", "chapters.txt",
                                                 "credits.txt", "titles.txt", "description.txt", "SHA256SUMS.txt"})
            self.assertNotIn(b"private-role", b"".join(z.read(k) for k in z.namelist()))
            for key in ["chapters.txt", "credits.txt"]:
                self.assertIn(z.read(key).strip(), z.read("description.txt"))
            self.assertEqual(z.read("movie.mp4"), (self.root / "film/movie.mp4").read_bytes())
        (self.root / "watch.html").write_text("別の編集版")
        with self.assertRaisesRegex(ValueError, "検査後に変更"):
            main("mock")

    def test_scope_and_links(self):
        main("mock")
        with zipfile.ZipFile(self.output / "youtube.zip") as public:
            self.assertEqual(set(public.namelist()), {"movie.mp4", "thumbnail.jpg", "subtitles.srt", "credits.txt",
                                                     "description.txt", "chapters.txt", "titles.txt", "SHA256SUMS.txt"})
        with zipfile.ZipFile(self.output / "production-private.zip") as private:
            entries = private.namelist()
            self.assertFalse(any(file.endswith((".env", "table.bin", "other.ttf", "unrelated.wav")) for file in entries))
            self.assertIn(".studio/voice/" + "a" * 32 + ".wav", entries)
            self.assertIn(".studio/mock/replay/A.html", entries)
            start = private.read("START.html").decode()
            self.assertIn('<base href=".studio/mock/">', start)
            local = private.read(".studio/mock/index.html").decode()
            self.assertNotIn("<base ", local)
            self.assertIn('data-start="11.066667"', local)
            self.assertIn("00:11", local)
            self.assertIn("A &lt; B", local)
            self.assertIn("見出し &amp; &lt;script&gt;", local)
            self.assertIn("&lt;A&gt;", local)
            self.assertNotIn("private-role", local)
            self.assertNotIn("第二候補", local)
            rows = private.read("SHA256SUMS.txt").decode().splitlines()
            self.assertEqual(len(rows), len(entries) - 1)
            for row in rows:
                checksum, file = row.split("  ")
                self.assertEqual(hashlib.sha256(private.read(file)).hexdigest(), checksum)

    def test_color_guide_is_private_and_does_not_depend_on_first_art(self):
        cast = {key: {"name": key} for key in ["GREEN", "YELLOW", "PURPLE", "RED", "BLUE"]}
        (self.root / "record.json").write_text(json.dumps({"cast": cast}))
        (self.root / "guide.html").write_text("全員の手札")
        (self.root / "qc/coverage.json").write_text("{}")
        Path("docs/studio/island02.md").write_text("二戦目")
        Path("docs/studio/recut.md").write_text("再編集")
        Path("docs/studio/viewer.md").write_text("本編")
        (self.root / "qc/frames.json").write_text("[]")
        (self.root / "qc/readability").mkdir()
        for leaf in ["recut.md", "other.md", "wipes.json", "captions.json", "whole-motion.json",
                     "youtube-final.md", "youtube-unrelated.md"]:
            (self.root / "qc/readability" / leaf).write_text(leaf)
        cues = json.loads(self.timeline.read_text())
        cues[0].update({"scene": "aside", "source": "privateComment"})
        cues[1]["effect"] = "report"
        self.timeline.write_text(json.dumps(cues))
        for sound in ["report", "thud", "bell"]:
            Path(".studio/sound/" + sound + ".wav").write_text(sound)
        for name in ["docs/games/hellapagos.md",
                     *(f".agents/skills/bodobako-{role}/{leaf}"
                       for role in ("play", "video")
                       for leaf in ("SKILL.md", "agents/openai.yaml", "references/hellapagos.md", "references/other.md")),
                     *(f"docs/games/hellapagos/{topic}.md" for topic in ["art", "cards", "survival", "examples", "online"])]:
            path = Path(name)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(name)
        (self.root / "faces").mkdir()
        for player in cast:
            (self.root / "faces" / (player + ".png")).write_text(player)
            (self.root / "replay" / (player + ".html")).write_text(player)
        main("mock")
        with zipfile.ZipFile(self.output / "youtube.zip") as public:
            self.assertEqual(set(public.namelist()), {"movie.mp4", "thumbnail.jpg", "subtitles.srt", "credits.txt",
                                                     "description.txt", "chapters.txt", "titles.txt", "SHA256SUMS.txt"})
        with zipfile.ZipFile(self.output / "production-private.zip") as private:
            self.assertIn(".studio/mock/guide.html", private.namelist())
            self.assertIn(".studio/mock/qc/coverage.json", private.namelist())
            self.assertFalse(any(".studio/art/" in n for n in private.namelist()))
            start = private.read("START.html").decode()
            self.assertIn('href="guide.html"', start)
            self.assertIn('href="qc/coverage.json"', start)
            self.assertIn('href="../../docs/studio/island02.md"', start)
            self.assertIn('href="../../docs/studio/recut.md"', start)
            self.assertIn('href="../../docs/studio/viewer.md"', start)
            self.assertIn('href="qc/frames.json"', start)
            for leaf in ["captions.json", "whole-motion.json", "youtube-final.md"]:
                self.assertIn(f'href="qc/readability/{leaf}"', start)
                self.assertIn(".studio/mock/qc/readability/" + leaf, private.namelist())
            self.assertIn('href="qc/readability/recut.md"', start)
            self.assertIn('href="qc/readability/wipes.json"', start)
            self.assertNotIn(".studio/mock/qc/readability/other.md", private.namelist())
            self.assertNotIn(".studio/mock/qc/readability/youtube-unrelated.md", private.namelist())
            self.assertIn(".studio/sound/thud.wav", private.namelist())
            self.assertIn(".studio/sound/bell.wav", private.namelist())
            self.assertIn('href="../../docs/games/hellapagos.md"', start)
            self.assertIn("docs/games/hellapagos/cards.md", private.namelist())
            for role in ("play", "video"):
                base = f".agents/skills/bodobako-{role}/"
                self.assertNotIn(base + "references/other.md", private.namelist())
                for leaf in ["SKILL.md", "agents/openai.yaml", "references/hellapagos.md"]:
                    path = base + leaf
                    self.assertEqual(private.read(path), Path(path).read_bytes())
            for k in cast:
                self.assertIn("faces/" + k + ".png", start)
                self.assertIn(".studio/mock/faces/" + k + ".png", private.namelist())

    def test_time_bomb_movie_and_private_replay(self):
        from importlib import import_module
        game = import_module("games.time-bomb.pack")
        quote = "隠していた言葉</script>"
        record = dict(game="time-bomb", cast={pid: {"name": pid} for pid in game.SEATS},
                      rounds=[{"replies": [{"id": "BLUE", "review": ["本人", quote]}]}])
        (self.root/"record.json").write_text(json.dumps(record))
        (self.root/"replay/replay.json").write_text(json.dumps({"ids": sorted(game.SEATS)}))
        (self.root/"description.txt").write_text("概要\nchapters.txt\nVOICEVOX Nemo")
        audio = ".studio/voice/" + "a"*32 + ".wav"
        timeline = [dict(start=0, frames=123, audio=audio, music="fuse", sounds=[dict(effect="card")], turn=1,
                         position=0, source="review", answer=1, scene="secret", speaker="BLUE", text="言葉")]
        self.timeline.write_text(json.dumps(timeline))
        (self.root/"film/sounds.json").write_text(json.dumps([".studio/mock/sound/fuse.wav", ".studio/sound/card.wav"]))
        for path in [*(self.root/f for f in (*game.AUDITED, *game.PRIVATE)),
                     *(self.root/"replay"/(key+".html") for key in game.SEATS), *(Path(f) for f in game.DOCS),
                     self.root/"sound/fuse.wav", self.root/"sound/fuse.dat", Path(".studio/sound/card.wav"), Path(audio+".kana")]:
            if not path.exists():
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(path.name)
        checks = {key: hashlib.sha256((self.root/key).read_bytes()).hexdigest() for key in game.AUDITED}
        (self.root/"qc/report.json").write_text(json.dumps(dict(ok=True, summary=dict(frames=123, shots=1), files=checks)))
        main("mock")
        with zipfile.ZipFile(self.output/"youtube.zip") as public:
            self.assertEqual(set(public.namelist()), {"movie.mp4", "thumbnail.jpg", "subtitles.srt", "credits.txt",
                                                     "titles.txt", "description.txt", "chapters.txt", "SHA256SUMS.txt"})
        with zipfile.ZipFile(self.output/"production-private.zip") as private:
            names = private.namelist()
            self.assertTrue(all(f".studio/mock/replay/{key}.html" in names for key in game.SEATS))
            for name in [audio, audio+".kana", ".studio/mock/sound/fuse.wav", ".studio/sound/card.wav"]:
                self.assertIn(name, names)
            self.assertFalse(any(f.endswith((".env", "table.bin", ".dat", "unrelated.wav")) for f in names))
            start = private.read("START.html").decode()
            self.assertIn('<base href=".studio/mock/">', start)
            self.assertIn(json.dumps(quote).replace("<", r"\u003c").replace(">", r"\u003e"), start)
            self.assertNotIn("<base ", private.read(".studio/mock/index.html").decode())
        (self.root/"description.txt").write_text("時刻の違う章\nVOICEVOX Nemo")
        with self.assertRaisesRegex(ValueError, "概要欄"):
            main("mock")
        (self.root/"description.txt").write_text("概要\nchapters.txt\nVOICEVOX Nemo")
        (self.root/"film/movie.mp4").write_text("差し替え")
        with self.assertRaisesRegex(ValueError, "studio:audit"):
            main("mock")

    def test_time_bomb_rematch_keeps_separate_quotes_and_records(self):
        from importlib import import_module
        game = import_module("games.time-bomb.pack")
        order = sorted(game.SEATS)
        first = self.root.parent/"first"
        def source(folder, quote):
            data = dict(game="time-bomb", cast={pid: {"name": pid} for pid in order},
                        rounds=[{"replies": [{"id": "RED", "publicSpeech": quote}]}])
            (folder/"replay").mkdir(parents=True, exist_ok=True)
            (folder/"record.json").write_text(json.dumps(data))
            (folder/"replay/replay.json").write_text(json.dumps({"ids": order}))
            for leaf in ["editor.html", "spectator.html", "verification.json", *(p+".html" for p in order)]:
                (folder/"replay"/leaf).write_text(leaf)
            (folder/"table.bin").write_text("private")
            return data
        source(first, "FIRST-QUOTE")
        source(self.root, "SECOND-QUOTE")
        (self.root/"description.txt").write_text("概要\nchapters.txt\nVOICEVOX Nemo")
        (self.root/"film/sounds.json").write_text("[]")
        (self.root/"edit.json").write_text(json.dumps(dict(firstRecording="first", first=[{}], second=[{}])))
        timeline = [dict(start=(i-1)*120, frames=120, gameNo=i, turn=1, position=0, speaker="RED",
                         source="publicSpeech", scene="talk", text="QUOTE", music="none", audio="", sounds=[]) for i in (1, 2)]
        self.timeline.write_text(json.dumps(timeline))
        for path in [*(self.root/f for f in (*game.AUDITED, *game.PRIVATE)), *(Path(f) for f in game.DOCS)]:
            if not path.exists():
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(path.name)
        sums = {k: hashlib.sha256((self.root/k).read_bytes()).hexdigest() for k in game.AUDITED}
        for path in [first/"record.json", first/"replay/replay.json"]:
            sums[path.as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
        report = dict(ok=True, summary=dict(shots=2, frames=240), files=sums)
        (self.root/"qc/report.json").write_text(json.dumps(report))
        main("mock")
        with zipfile.ZipFile(self.output/"production-private.zip") as private:
            self.assertIn(".studio/first/replay/editor.html", private.namelist())
            self.assertIn(".studio/first/record.json", private.namelist())
            self.assertFalse(any(f.endswith("table.bin") for f in private.namelist()))
            page = private.read("START.html").decode()
            self.assertIn("../first/", page)
            self.assertLess(page.index("FIRST-QUOTE"), page.index("SECOND-QUOTE"))
        with zipfile.ZipFile(self.output/"youtube.zip") as public:
            self.assertEqual(set(public.namelist()), {Path(f).name for f in game.PUBLIC} | {"SHA256SUMS.txt"})
        with self.assertRaisesRegex(ValueError, "順序"):
            game.previous_match(self.root, timeline[::-1], report, [])
        (first/"record.json").write_text("changed")
        with self.assertRaisesRegex(ValueError, "studio:audit"):
            main("mock")

    def test_nyamens_compare_without_a_placement(self):
        from games.nyamens.pack import COLORS, library
        record = {"cast": {key: {"name": key} for key in COLORS}}
        clip = dict(start=0, turn=1, position=1, scene="choice", speaker="NARRATOR", text="７なら？", alternate=[])
        html = library(record, [clip], list(COLORS))
        self.assertIn(json.dumps("仮定の検算"), html)

    def test_nyamens_private_materials_and_audit_version(self):
        from games.nyamens.pack import ART, AUDITED, COLORS, DOCS, PRIVATE, PUBLIC
        malicious = "</script><img src=x>"
        cast = {key: {"name": key} for key in COLORS}
        first = next(iter(cast))
        reply = {"id": first, "publicSpeech": malicious}
        record = {"game": "nyamens", "cast": cast, "rounds": [{"stage": "talk", "replies": [reply]}]}
        (self.root / "record.json").write_text(json.dumps(record))
        (self.root / "replay/replay.json").write_text(json.dumps({"ids": list(cast)}))
        (self.root / "cover.json").write_text('{"layout":"lineup","headline":"裏切り者は","accent":"誰だ？"}')
        existing = [*(self.root / leaf for leaf in (*AUDITED, *PRIVATE)),
                    *(self.root / "art" / (key + ".svg") for key in ART),
                    *(self.root / "art" / (key + ".png") for key in ("cover-background", "cover-players", "unrelated")),
                    *(self.root / "replay" / (key + ".html") for key in cast),
                    *(Path(f) for f in DOCS), Path("docs/games/hellapagos.md"),
                    Path(".agents/skills/bodobako-play/references/hellapagos.md")]
        audio = ".studio/voice/" + "a"*32 + ".wav"
        existing.extend([Path(audio+".kana"), self.root/"sound/lock.wav", Path(".studio/sound/huddle.wav"),
                         self.root/"qc/other.md", self.root/"sound/lock.dat", self.root/"sound/unused.wav"])
        for f in existing:
            if not f.exists():
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text(f.name)
        (self.root/"description.txt").write_text("本文\nchapters.txt\nVOICEVOX Nemo")
        timeline = [dict(start=0, frames=90, audio=audio, music="huddle", sounds=[dict(effect="lock")],
                         turn=1, position=0, source="publicSpeech", scene="close", speaker=first, text=malicious)]
        self.timeline.write_text(json.dumps(timeline))
        sounds = self.root/"film/sounds.json"
        sounds.write_text(json.dumps([".studio/mock/sound/lock.wav", ".studio/sound/huddle.wav"]))

        def mark_checked():
            checks = {key: hashlib.sha256((self.root/key).read_bytes()).hexdigest() for key in AUDITED}
            report = {"summary": {"frames": 90, "shots": 1}, "ok": True, "files": checks}
            (self.root/"qc/report.json").write_text(json.dumps(report))

        mark_checked()
        main("mock")
        with zipfile.ZipFile(self.output/"youtube.zip") as public:
            self.assertEqual(set(public.namelist()), {Path(f).name for f in PUBLIC} | {"SHA256SUMS.txt"})
        with zipfile.ZipFile(self.output/"production-private.zip") as private:
            names = private.namelist()
            self.assertIn(".studio/mock/art/cover-background.png", names)
            self.assertIn(".studio/mock/art/cover-players.png", names)
            self.assertNotIn(".studio/mock/art/unrelated.png", names)
            self.assertIn(".studio/mock/sound/lock.wav", names)
            self.assertIn(audio+".kana", names)
            self.assertTrue(set(DOCS).issubset(names))
            self.assertFalse(any("hellapagos" in n or n.endswith(("table.bin", ".env", ".dat", "other.md",
                                                                  "unused.wav", "unrelated.wav")) for n in names))
            page = private.read("START.html").decode()
            self.assertIn('<base href=".studio/mock/">', page)
            self.assertNotIn(malicious, page)
            self.assertIn("film/movie.mp4", page)
            self.assertNotIn("<base ", private.read(".studio/mock/index.html").decode())
        (self.root/"edit.json").write_text("changed")
        with self.assertRaisesRegex(ValueError, "studio:audit"):
            main("mock")
        sounds.write_text(json.dumps(["../lock.wav", ".studio/sound/huddle.wav"]))
        mark_checked()
        with self.assertRaisesRegex(ValueError, "音源のパス"):
            main("mock")

    def test_refuse_unchecked_cut_and_paths(self):
        with self.assertRaises(ValueError):
            main("../mock")
        data = json.loads(self.timeline.read_text())
        data[1]["frames"] -= 1
        self.timeline.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, "studio:audit"):
            main("mock")
        data[1]["frames"] += 1
        data[1]["second"]["audio"] = "../table.bin"
        self.timeline.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, "音声キャッシュ"):
            main("mock")
        self.assertFalse((self.output / "youtube.zip").exists())


if __name__ == "__main__":
    unittest.main()
