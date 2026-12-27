"""公開範囲は呼び出し元で決め、指定されたファイルだけを検査して梱包する。"""
import hashlib
import zipfile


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
