"""Copy failure screenshots and redact fixture credentials from trace archives."""

import re
import shutil
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

FIXTURE_CREDENTIALS = re.compile(rb"e2e-token-t06-[a-f0-9]{32}|SyntheticPassword123")


def prepare_artifacts(source: Path, destination: Path) -> None:
    for file in source.rglob("*"):
        if not file.is_file() or file.suffix not in {".png", ".zip"}:
            continue
        target = destination / file.relative_to(source)
        target.parent.mkdir(parents=True, exist_ok=True)
        if file.suffix == ".png":
            shutil.copyfile(file, target)
        elif file.name == "trace.zip":
            with ZipFile(file) as trace, ZipFile(target, "w", ZIP_DEFLATED) as cleaned:
                for name in trace.namelist():
                    data = FIXTURE_CREDENTIALS.sub(b"[redacted-fixture-credential]", trace.read(name))
                    cleaned.writestr(name, data)


if __name__ == "__main__":
    prepare_artifacts(Path(sys.argv[1]), Path(sys.argv[2]))
