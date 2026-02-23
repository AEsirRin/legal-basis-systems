from models.schemas import LegalDocMetadata
from sqlalchemy.orm import Session
from repositories.legal_vector_graph import LegalDocVectorRepository, LegalDocGraphRepository
from services.embedding_service import EmmbeddingService
from models.schemas import SearchResultItem
from models.legal_doc import LegalDocDB, LegalDocSchema
import json
from repositories.legal_repository import LegalDocRepository, get_legal_repo
from services.reranking_service import RerankingService
from app_state import AppState, state
from fastapi import Depends
from typing import List, Dict, Tuple, Optional
from collections import defaultdict
from fastapi import FastAPI, UploadFile, File, HTTPException


class RecommenedService:
    def __init__(
        self,
        vector_repo: LegalDocVectorRepository,
        graph_repo: LegalDocGraphRepository,
        embedding_service: EmmbeddingService,
        reranking_service: RerankingService,
        legal_repo: LegalDocRepository,
    ):
        self.vector_repo = vector_repo
        self.graph_repo = graph_repo
        self.embedding_service = embedding_service
        self.reranking_service = reranking_service
        self.legal_repo = legal_repo

    def build_legal_map(self, legals: List[Tuple[LegalDocDB, Optional[str]]]):
        result = {}
        if not legals:
            return result

        for legal, org_name in legals:
            if org_name:
                legal.org = org_name
            result[legal.uid] = legal
        return result

    def get_recommended_items(self, doc: LegalDocSchema, top_k: int, top_k_final: int, is_reranking: bool):
        # 1. Đưa đúng và đủ yêu cầu
        if not doc:
            raise HTTPException(detail="Hãy điền đầy đủ yêu cầu để truy xuất", status_code=400)

        # 2. Truy xuất ở vector
        vec = self.embedding_service.encode_with_name_boost([doc.to_string()], [doc.name], alpha=0.8)[0]
        legal_map = self.vector_repo.search_legal_doc(vec, top_k)

        # 2.2 Reranking các document dựa trên điểm số từ vector DB
        if is_reranking:
            legal_map = self.reranking_service.rerank(doc.to_string(), legal_map, top_k_final=top_k_final)

        if not legal_map:
            return {"reference": [], "similarity": []}

        seed_docs = legal_map[:top_k_final]
        legal_uids = [doc["uid"] for doc in seed_docs]

        # 2. Resolve graph references
        can_cu_to_docs = self.graph_repo.resolve_legal_references(legal_uids)

        all_can_cu_uids = list(can_cu_to_docs.keys()) if can_cu_to_docs else []
        all_related_uids = list(set(legal_uids + all_can_cu_uids))

        # 3. Build graph content (DÙNG CHUNG)
        nodes_path, node_dif = self.graph_repo.get_amended_legal(all_related_uids)
        records = self.legal_repo.find_by_uid(uids=node_dif, status=0)
        record_map = self.build_legal_map(records)

        contents_map = {}
        for node_path in nodes_path:
            contents_map[node_path[-1]] = self.build_content_summary(record_map, node_path)

        # 4. Load all legal docs
        legal_docs = self.legal_repo.find_by_uid(uids=all_related_uids, status=0)
        legal_doc_map = self.build_legal_map(legal_docs)

        # 5. SIMILARITY (vector-based)
        similarity_results = []
        for item in legal_map:
            doc = legal_doc_map.get(item["uid"])
            if not doc:
                continue

            doc.content = contents_map.get(doc.uid, [f"Văn bản {doc.to_string()};"])

            d = doc.to_dict_all()
            d["vector_score"] = item["vector_score"]
            similarity_results.append(d)

        # 6. REFERENCE (graph-based)
        reference_results = []
        if can_cu_to_docs:
            max_count = max(len(v) for v in can_cu_to_docs.values())

            for can_cu_uid, doc_uids in can_cu_to_docs.items():
                can_cu = legal_doc_map.get(can_cu_uid)
                if not can_cu:
                    continue

                graph_score = len(doc_uids) / max_count if max_count > 0 else 0.0
                max_vector_score = max((d["vector_score"] for d in legal_map if d["uid"] in doc_uids), default=0.0)
                rerank_vector_score = max((d["rerank_score"] for d in legal_map if d["uid"] in doc_uids and d.get("rerank_score") is not None), default=None)

                final_score = 0.7 * graph_score + (0.2 * rerank_vector_score + 0.1 * max_vector_score if rerank_vector_score is not None else 0.3 * max_vector_score)

                can_cu.content = contents_map.get(can_cu.uid, [f"Căn cứ {can_cu.to_string()};"])

                d = can_cu.to_dict_all()
                d["final_score"] = final_score
                reference_results.append(d)

            reference_results.sort(key=lambda x: x["final_score"], reverse=True)

        return {"reference": reference_results, "similarity": similarity_results}

    def build_content_summary(self, legal_map: Dict[str, LegalDocDB], node_ids: List[str]) -> str:
        if not node_ids:
            return ""
        legals = [legal_map.get(nid) for nid in node_ids if legal_map.get(nid)]
        n = len(legals)

        if n == 0:
            return []
        contents = []
        if n == 1:
            contents.append(f"Căn cứ {legals[0].to_string()};")
            return contents

        if n == 2:
            l1, l2 = legals
            contents.append(f"Căn cứ {l1.to_string()};")
            contents.append(f"Căn cứ {l1.type}{l1.to_string_id()}{l1.to_string_date()}{l1.to_string_position_org()} " f"sửa đổi bổ sung cho {l2.type}{l2.to_string_id()}{l2.to_string_date()}{l2.to_string_position_org()} {l2.name};")
            contents.append(f"Căn cứ {l1.to_string()} và {l2.to_string()};")
            contents.append(f"Căn cứ {l2.to_string()} và {l1.to_string()};")
            return contents

        if n == 3:
            l1, l2, l3 = legals
            contents.append(f"Căn cứ {l1.to_string()};")
            contents.append(f"Căn cứ {l1.type}{l1.to_string_id()}{l1.to_string_date()}{l1.to_string_position_org()} " f"sửa đổi bổ sung cho {l2.type}{l2.to_string_id()}{l2.to_string_date()} " f"và {l3.type}{l3.to_string_id()}{l3.to_string_date()} {l3.name};")
            contents.append(f"Căn cứ {l1.to_string()}; {l2.to_string()}; {l3.to_string()};")
            contents.append(f"Căn cứ {l3.to_string()}; {l2.to_string()}; {l1.to_string()};")
            return contents

        joined = "; ".join(l.to_string() for l in legals)
        contents.append(f"Căn cứ {joined};")
        return contents


def get_recommened_service(repo: LegalDocRepository = Depends(get_legal_repo), app_state: AppState = Depends(lambda: state)):
    return RecommenedService(
        vector_repo=app_state.vector_repo,
        graph_repo=app_state.graph_repo,
        embedding_service=app_state.embedding_service,
        reranking_service=app_state.reranking_service,
        legal_repo=repo,
    )
