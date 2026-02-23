from services.reranker_model import RerankerModel

from typing import List, Dict, Any
import numpy as np
from models.legal_doc import LegalDocSchema


class RerankingService:
    def __init__(self, reranker_model: RerankerModel):
        self.reranker_model = reranker_model

    def _create_query_document_text(self, legals_map: Dict[str, Any]) -> Dict[str, str]:
        full_texts: Dict[str, str] = {}

        for data in legals_map:
            uid = data.get("uid")
            meta = data.get("metadata")
            legal = LegalDocSchema.from_dict(meta)

            document_text = f"[TITLE] {legal.name*3}\n" f"[META] {legal.type} số {legal.id} ngày {legal.doc_date} của {legal.org}"

            full_texts[uid] = document_text

        return full_texts

    def _normalize_scores(self, scores: List[float]) -> np.ndarray:
        scores_arr = np.array(scores, dtype=np.float32)
        if scores_arr.size == 0:
            return np.array([])

        min_score, max_score = scores_arr.min(), scores_arr.max()

        if max_score > min_score:
            normalized_scores = (scores_arr - min_score) / (max_score - min_score)
        else:
            normalized_scores = np.ones_like(scores_arr)

        return normalized_scores

    def rerank(self, query: str, legals_map: List[Dict], top_k_final: int = 5) -> List[Dict[str, Any]]:
        # 1. Trích xuất ID và ánh xạ dữ liệu ban đầu
        legal_uids = [doc["uid"] for doc in legals_map]
        if not legal_uids:
            return []

        # 2. Lấy nội dung đầy đủ của tài liệu (CẦN THAY THẾ)
        doc_texts = self._create_query_document_text(legals_map)

        # 3. Tính điểm Re-ranker
        pairs = [(query, doc_texts.get(id, "")) for id in legal_uids]
        reranker_raw_scores = self.reranker_model.get_scores(pairs)

        # 4. Chuẩn hóa điểm Re-ranker
        normalized_reranker_scores = self._normalize_scores(reranker_raw_scores)

        results = []
        for i, data in enumerate(legals_map):
            norm_rerank_score = normalized_reranker_scores[i] if i < len(normalized_reranker_scores) else 0.0
            data["rerank_score"] = float(norm_rerank_score)
            results.append(data)

        results.sort(key=lambda x: x["rerank_score"], reverse=True)

        return results[:top_k_final]
