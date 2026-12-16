"""
Лабораторна робота №6 (Рівень 3, завдання 6)
Скрипт: backup_mongodb.py
Мета: Автоматизоване резервне копіювання БД library (mongodump + mongoexport),
      ротація старих копій, верифікація відновлення через mongorestore та логування.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

HOST = "127.0.0.1"
PORT = 27017
DB_NAME = "library"
RESTORE_TEST_DB = "library_restore_test"
KEEP_BACKUPS = 5

TOOLS_FALLBACK_DIR = Path(r"C:\Program Files\MongoDB\Tools\100\bin")
MONGOSH_FALLBACK = Path(r"C:\Users\markg\AppData\Local\Programs\mongosh\mongosh.exe")

BASE_DIR = Path(__file__).resolve().parent.parent
BACKUPS_DIR = BASE_DIR / "backups"
LOG_FILE = BACKUPS_DIR / "backup.log"


def find_binary(name: str, fallback: Path) -> str:
    """Знаходить виконуваний файл у PATH або за резервним шляхом."""
    found = shutil.which(name)
    if found:
        return found
    if fallback.exists():
        return str(fallback)
    raise FileNotFoundError(f"Не знайдено утиліту '{name}' ані в PATH, ані за шляхом {fallback}")


def run_cmd(cmd: list[str], description: str) -> str:
    """Запускає зовнішню команду та повертає stdout при успіху."""
    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"Помилка під час '{description}' (код {result.returncode}):\n"
            f"STDOUT: {result.stdout}\nSTDERR: {result.stderr}"
        )
    return result.stdout.strip()


def dir_size_kb(path: Path) -> float:
    """Обчислює розмір каталогу в кілобайтах."""
    total_bytes = sum(f.stat().st_size for f in path.rglob("*") if f.is_file())
    return round(total_bytes / 1024.0, 2)


def rotate_backups(prefix: str, keep: int) -> list[str]:
    """Залишає останні `keep` каталогів резервних копій із заданим префіксом."""
    dirs = sorted(
        [p for p in BACKUPS_DIR.iterdir() if p.is_dir() and p.name.startswith(prefix)],
        key=lambda p: p.name,
        reverse=True,
    )
    removed: list[str] = []
    for old_dir in dirs[keep:]:
        shutil.rmtree(old_dir, ignore_errors=True)
        removed.append(old_dir.name)
    return removed


def get_collection_counts(mongosh_bin: str, db_name: str) -> dict[str, int]:
    """Отримує кількість документів у всіх звичайних колекціях (без views)."""
    js = (
        f"const target = db.getSiblingDB('{db_name}');"
        "const infos = target.getCollectionInfos({ type: 'collection' });"
        "const res = {};"
        "infos.forEach(c => { res[c.name] = target.getCollection(c.name).countDocuments(); });"
        "print(JSON.stringify(res));"
    )
    out = run_cmd(
        [mongosh_bin, "--host", HOST, "--port", str(PORT), "--quiet", "--eval", js],
        f"підрахунок документів у {db_name}",
    )
    return json.loads(out.splitlines()[-1])


def append_log(lines: list[str]) -> None:
    """Дописує запис про виконання резервного копіювання у backup.log."""
    with LOG_FILE.open("a", encoding="utf-8") as fh:
        for line in lines:
            fh.write(line + "\n")


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    mongodump_bin = find_binary("mongodump", TOOLS_FALLBACK_DIR / "mongodump.exe")
    mongorestore_bin = find_binary("mongorestore", TOOLS_FALLBACK_DIR / "mongorestore.exe")
    mongoexport_bin = find_binary("mongoexport", TOOLS_FALLBACK_DIR / "mongoexport.exe")
    mongosh_bin = find_binary("mongosh", MONGOSH_FALLBACK)

    full_dump_dir = BACKUPS_DIR / f"dump_{timestamp}"
    books_dump_dir = BACKUPS_DIR / f"books_dump_{timestamp}"
    json_export_path = BACKUPS_DIR / "books_export.json"

    print(f"=== Автоматизоване резервне копіювання БД '{DB_NAME}' ({timestamp}) ===")

    # 1. Повний стиснутий дамп усієї БД library
    run_cmd(
        [
            mongodump_bin,
            "--host", HOST,
            "--port", str(PORT),
            "--db", DB_NAME,
            "--gzip",
            "--out", str(full_dump_dir),
        ],
        "повний mongodump --gzip",
    )
    full_size_kb = dir_size_kb(full_dump_dir)
    print(f"[OK] Повний дамп (--gzip): {full_dump_dir.name} ({full_size_kb} KB)")

    # 2. Вибірковий дамп колекції books
    run_cmd(
        [
            mongodump_bin,
            "--host", HOST,
            "--port", str(PORT),
            "--db", DB_NAME,
            "--collection", "books",
            "--out", str(books_dump_dir),
        ],
        "вибірковий mongodump колекції books",
    )
    books_size_kb = dir_size_kb(books_dump_dir)
    print(f"[OK] Дамп колекції books: {books_dump_dir.name} ({books_size_kb} KB)")

    # 3. Експорт колекції books у JSON
    run_cmd(
        [
            mongoexport_bin,
            "--host", HOST,
            "--port", str(PORT),
            "--db", DB_NAME,
            "--collection", "books",
            "--out", str(json_export_path),
            "--jsonArray",
            "--pretty",
        ],
        "експорт books у JSON",
    )
    json_size_kb = round(json_export_path.stat().st_size / 1024.0, 2)
    print(f"[OK] JSON-експорт: {json_export_path.name} ({json_size_kb} KB)")

    # 4. Тестове відновлення у тимчасову БД для перевірки цілісності
    run_cmd(
        [
            mongorestore_bin,
            "--host", HOST,
            "--port", str(PORT),
            "--gzip",
            "--drop",
            f"--nsFrom={DB_NAME}.*",
            f"--nsTo={RESTORE_TEST_DB}.*",
            str(full_dump_dir),
        ],
        "тестове відновлення mongorestore",
    )

    src_counts = get_collection_counts(mongosh_bin, DB_NAME)
    dst_counts = get_collection_counts(mongosh_bin, RESTORE_TEST_DB)

    # Видаляємо тимчасову БД після перевірки
    run_cmd(
        [
            mongosh_bin,
            "--host", HOST,
            "--port", str(PORT),
            "--quiet",
            "--eval", f"db.getSiblingDB('{RESTORE_TEST_DB}').dropDatabase();",
        ],
        "видалення тимчасової БД відновлення",
    )

    print("\n--- Звірка кількості документів (оригінал vs відновлена БД) ---")
    all_match = True
    for coll in sorted(src_counts):
        s_cnt = src_counts.get(coll, -1)
        d_cnt = dst_counts.get(coll, -1)
        ok = s_cnt == d_cnt
        if not ok:
            all_match = False
        status = "MATCH" if ok else "MISMATCH"
        print(f"  {coll:<20} | оригінал: {s_cnt:<5} | відновлено: {d_cnt:<5} | {status}")

    if not all_match:
        raise RuntimeError("Виявлено розбіжність між оригінальною та відновленою БД!")

    # 5. Ротація старих резервних копій
    removed_full = rotate_backups("dump_", KEEP_BACKUPS)
    removed_books = rotate_backups("books_dump_", KEEP_BACKUPS)
    print(f"\n[OK] Ротація (зберігається {KEEP_BACKUPS} копій). Видалено: {removed_full + removed_books or 'немає'}")

    # 6. Запис у backup.log
    append_log([
        f"[{datetime.now().isoformat(timespec='seconds')}] SUCCESS db={DB_NAME} "
        f"full={full_dump_dir.name} ({full_size_kb} KB) "
        f"books_dump={books_dump_dir.name} ({books_size_kb} KB) "
        f"json={json_export_path.name} ({json_size_kb} KB) "
        f"verified_collections={json.dumps(dst_counts, ensure_ascii=False)}"
    ])
    print(f"[OK] Журнал оновлено: {LOG_FILE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
