import os
import json
import glob
from pathlib import Path
from typing import List, Dict
from dotenv import load_dotenv
from neo4j import GraphDatabase
from tqdm import tqdm
import uuid
import re

# =============== CONFIG ===============
load_dotenv()

NEO4J_URI = os.getenv("NEO4J_URI")
NEO4J_USER = os.getenv("NEO4J_USER")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD")

CURRENT_DIR = Path(__file__).resolve().parent
DATASET_DIR = CURRENT_DIR.parent / "dataset"

NODE_LABEL = "LegalDoc"
LEGAL_UID_PATTERN = re.compile(
    r"^("
    r"\d{1,5}(?:/[A-ZÀ-Ỹ0-9\-]+)+(?:-\d{8})?"  # VD: 36/2025/QĐ-UBND-01082025, 378/QĐ-ĐHVH
    r"|\d{1,5}-[A-ZÀ-Ỹ]+(?:/[A-ZÀ-Ỹ0-9]+)*(?:-\d{8})?"
    r"|[A-ZÀ-Ỹ]+-\d{8}(?:-\d{8})?"  # VD: LUAT-23062014-23062014
    r")$",
    re.IGNORECASE,
)
LEGAL_ID_PATTERN = re.compile(
    r"^("
    r"\d{1,5}(?:/[A-ZÀ-Ỹ0-9\-]+)+"  # VD: 36/2025/QĐ-UBND-01082025, 378/QĐ-ĐHVH
    r"|[A-ZÀ-Ỹ]+-\d{8}"  # VD: LUAT-23062014-23062014
    r"|\d{1,5}-[A-ZÀ-Ỹ]+(?:/[A-ZÀ-Ỹ0-9]+)*"
    r")$",
    re.IGNORECASE,
)


def normalize_id(s: str) -> str:
    # Xóa khoảng trắng quanh / hoặc -
    s = re.sub(r"\s*([/-])\s*", r"\1", s)
    # Thay khoảng trắng còn lại bằng -
    s = re.sub(r"\s+", "-", s)
    return s


class Neo4jImporter:
    def __init__(self, uri, user, password):
        try:
            self.driver = GraphDatabase.driver(uri, auth=(user, password))
            self.driver.verify_connectivity()
            print(f"[Neo4j] Connected to {uri} ✔")
        except Exception as e:
            print(f"[Neo4j] Connection Failed: {e}")
            raise e

    def close(self):
        self.driver.close()

    def import_relationships(self, relations: List[Dict]):
        if not relations:
            return

        with self.driver.session() as session:
            for rel in relations:
                head_id = rel.get("head_id")
                tail_id = rel.get("tail_id")
                rel_type = rel.get("type")

                if not verify_relation_record(normalize_id(head_id), normalize_id(tail_id), rel_type):
                    print(f"[SKIP] Invalid relation: {head_id} - {rel_type} -> {tail_id}")
                    continue

                rel_type_safe = rel_type.upper().replace(" ", "_").replace("-", "_")

                query = f"MERGE (h:{NODE_LABEL} {{id: $head_id}}) " f"MERGE (t:{NODE_LABEL} {{id: $tail_id}}) " f"MERGE (h)-[:{rel_type_safe}]->(t)"

                try:
                    session.run(query, head_id=head_id, tail_id=tail_id)
                except Exception as e:
                    print(f"[ERROR] Failed to import: {head_id} -[{rel_type_safe}]-> {tail_id}: {e}")


def is_uuid_like(uid):
    """Kiểm tra xem chuỗi có phải dạng UUID hay không"""
    try:
        uuid_obj = uuid.UUID(uid)
        return True
    except (ValueError, TypeError):
        return False


def verify_relation_record(head_id, tail_id, rel_type):
    # Kiểm tra rỗng
    if not head_id or not tail_id or not rel_type:
        return False
    # Kiểm tra theo pattern LEGAL_ID_PATTERN
    if not LEGAL_ID_PATTERN.match(head_id):
        return False
    if not LEGAL_ID_PATTERN.match(tail_id):
        return False

    # Kiểm tra nếu head_id hoặc tail_id là UUID mặc định (00000000-0000-0000-0000-000000000000)

    if is_uuid_like(head_id) or is_uuid_like(tail_id):
        return False

    return True


def main():
    try:
        importer = Neo4jImporter(NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD)
    except Exception:
        return

    print(f"Scanning JSON files in: {DATASET_DIR}")
    json_files = list(DATASET_DIR.glob("**/*.json"))

    if not json_files:
        print("[WARN] No JSON files found.")
        return

    print(f"Found {len(json_files)} files. Importing relationships...")

    total_rels = 0

    for json_path in tqdm(json_files, desc="Importing to Neo4j"):
        try:
            with open(json_path, "r", encoding="utf-8") as f:
                data = json.load(f)

            items = data if isinstance(data, list) else [data]

            for item in items:
                relations = item.get("relations", [])
                if relations:
                    importer.import_relationships(relations)
                    total_rels += len(relations)

        except Exception as e:
            print(f"\n[Error] File {json_path.name}: {e}")

    importer.close()
    print(f"\nDone! Imported {total_rels} relationships into Neo4j.")


if __name__ == "__main__":
    main()
