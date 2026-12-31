from importlib import import_module
import json
import os
import re
import sys
from pathlib import Path

from core.archive import require_file
from games.hellapagos.pack import main as hellapagos
from games.nyamens.pack import main as nyamens
from games.quacks.pack import main as quacks


def main(name):
    if not re.fullmatch("[a-zA-Z0-9_-]+", name):
        raise ValueError("収録名を指定してください")
    path = require_file(Path(".studio") / name / "record.json")
    game = json.loads(path.read_text(encoding="utf-8")).get("game", "hellapagos")
    if game == "quacks":
        quacks(name)
    elif game == "time-bomb":
        import_module("games.time-bomb.pack").main(name)
    elif game == "nyamens":
        nyamens(name)
    elif game == "hellapagos":
        hellapagos(name)
    else:
        raise ValueError("未対応のゲームです")


if __name__ == "__main__":
    os.umask(0o077)
    main(sys.argv[1])
