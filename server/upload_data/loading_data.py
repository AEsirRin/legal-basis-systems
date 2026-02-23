import json
import uuid
from pathlib import Path
from typing import List, Any
from tqdm import tqdm
from dotenv import load_dotenv

from app_state import state
from core.db import SessionLocal
from repositories.legal_repository import LegalDocRepository
from services.embedding_service import EmmbeddingService
from models.legal_file import LegalFile
from models.legal_doc import LegalDocSchema
from models.legal_relation import LegalRelation
from services.legal_type_sevice import LegalTypeService
from repositories.legal_type_repository import LegalTypeRepository

load_dotenv()


class DummyGraphRepo:
    def add_relationship(self, *a, **k):
        return None

    def replace_node_id(self, *a, **k):
        return None

    def delete(self, *a, **k):
        return None

    def get_related_nodes(self, *a, **k):
        return []


def upload_quick_to_qdrant(is_update_qrant: bool = True) -> str:
    """Scan dataset JSONs, update Postgres and upsert vectors to Qdrant with embeddings.

    This mirrors `LegalService.upload_chuck_json_legal_doc` but disables Neo4j.
    """
    DATASET_DIR = Path("dataset")

    print(f"Scanning JSON files in: {DATASET_DIR}")
    json_files = list(DATASET_DIR.glob("**/*.json"))

    if not json_files:
        print("[WARN] No JSON files found.")
        return "No files"

    # Prepare services/repos
    db = SessionLocal()
    try:
        legal_repo = LegalDocRepository(db)
        legal_type_repo = LegalTypeRepository(db)
        vector_repo = state.vector_repo
        embedding_service: EmmbeddingService = state.embedding_service
        # instantiate LegalService with a dummy graph repo to avoid Neo4j
        from services.reranking_service import RerankingService
        from services.reranker_model import RerankerModel
        from services.legal_service import LegalService

        legal_type_service = LegalTypeService(legal_type_repo)
        reranker_model = RerankerModel()
        reranking_service = RerankingService(reranker_model)

        legal_service = LegalService(vector_repo=vector_repo, graph_repo=DummyGraphRepo(), embedding_service=embedding_service, reranking_service=reranking_service, legal_repo=legal_repo, legal_type_service=legal_type_service)

        print(f"Found {len(json_files)} files. Importing and upserting vectors...")
        total_vectors = 0
        points_buffer: List[Any] = []

        for json_path in tqdm(json_files, desc="Importing"):
            try:
                with open(json_path, "r", encoding="utf-8") as f:
                    data = json.load(f)

                print(f"[INFO] Đang xử lý file {json_path.name}")
                legal_file_name = json_path.name
                main_legal = LegalDocSchema.from_dict(data.get("main_legal", {}))
                references = [LegalDocSchema.from_dict(ref) for ref in data.get("legal", [])]
                relations = [LegalRelation.from_dict(rel) for rel in data.get("relations", [])]
                points = []

                # Xử lý lại các type trc khi add vào
                legal_header, references = legal_service.legal_type_service.resolve_all_legaldoc(main_legal, references)

                verify_legal_doc = legal_service.verify_legal_doc(legal_header, references, relations)
                if verify_legal_doc:
                    for i, item in enumerate(verify_legal_doc, 1):
                        print(f"[ERROR] {item}")
                    # map_error = {"file_name": legal_file_name, "status": "failed", "error": verify_legal_doc}
                    # print(map_error)
                    continue
                try:
                    points = legal_service.upload_batch(legal_header, references, relations, is_update_qrant)
                    print("\n")
                    print(50 * "*")
                    print("len point ", len(points))
                    print("points_buffer point ", len(points) + len(points_buffer))
                    print(50 * "*")
                except Exception as e:
                    print(f"[Error] {legal_file_name}: {e}")
                    continue

                if not points:
                    continue

                points_buffer.extend(points)

                if is_update_qrant and len(points_buffer) >= 100:
                    vector_repo.upsert(points_buffer)
                    total_vectors += len(points_buffer)

                    points_buffer = []
                    print(50 * "*")
                    print("points_buffer đã đc cập nhật ", total_vectors)
                    print(50 * "*")

            except Exception as e:
                print(f"\n[Error] File {json_path.name}: {e}")

        if is_update_qrant and points_buffer:
            vector_repo.upsert(points_buffer)
            total_vectors += len(points_buffer)

        return f"Hoàn tất! Đã insert tổng cộng {total_vectors} vectors vào collection" if is_update_qrant else "Hoàn tất! Cập nhật csdl"

    finally:
        db.close()


def main():
    res = upload_quick_to_qdrant(is_update_qrant=True)
    print(res)


if __name__ == "__main__":
    main()
