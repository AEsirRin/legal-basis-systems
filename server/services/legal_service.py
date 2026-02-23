import torch
import numpy as np
import re
import time

from typing import List, Dict, Any, Tuple, Optional
from services.legal_type_sevice import LegalTypeService, get_legal_type_service
from services.legal_org_service import LegalORGService, get_legal_org_service
from sqlalchemy.orm import Session
from collections import defaultdict
from repositories.legal_vector_graph import LegalDocVectorRepository, LegalDocGraphRepository
from models.legal_doc import LegalDocDB
from models.schemas import SearchResultItem, LegalDocMetadata, GraphRelation
from services.embedding_service import EmmbeddingService
from services.reranking_service import RerankingService
from repositories.legal_repository import LegalDocRepository, get_legal_repo
from app_state import AppState, state
from fastapi import Depends
from models.legal_doc import LegalDocSchema
from fastapi import FastAPI, UploadFile, File, HTTPException
from utils.constants import FIX_ID_PATTERN, LEGAL_UID_PATTERN
from utils.hepler import parse_doc_date
from models.legal_relation import LegalRelation
from qdrant_client.models import Distance, VectorParams, PointStruct, Filter, FieldCondition, Range
from models.legal_file import LegalFile
import uuid
from sqlalchemy import Column, Date, inspect
from pathlib import Path
from tqdm import tqdm
import json
import logging

from datetime import date

logger = logging.getLogger(__name__)


class LegalService:
    def __init__(
        self,
        vector_repo: LegalDocVectorRepository,
        graph_repo: LegalDocGraphRepository,
        embedding_service: EmmbeddingService,
        reranking_service: RerankingService,
        legal_repo: LegalDocRepository,
        legal_type_service: LegalTypeService,
        legal_org_service: LegalORGService,
    ):
        self.vector_repo = vector_repo
        self.graph_repo = graph_repo
        self.embedding_service = embedding_service
        self.reranking_service = reranking_service
        self.legal_repo = legal_repo
        self.legal_type_service = legal_type_service
        self.legal_org_service = legal_org_service

    # -------------  Các hàm bổ trợ thêm và cập nhật csdl ---------------------------

    def upload_chuck_json_legal_doc(self, is_update_qrant: bool):
        CURRENT_DIR = Path(__file__).resolve().parent
        DATASET_DIR = CURRENT_DIR.parent / "dataset"

        print(f"Scanning JSON files in: {DATASET_DIR}")
        json_files = list(DATASET_DIR.glob("**/*.json"))

        if not json_files:
            print("[WARN] No JSON files found.")
            return

        print(f"Found {len(json_files)} files. Importing relationships...")
        total_rels = 0
        all_points_buffer = []
        results = []
        for json_path in tqdm(json_files, desc="Importing"):
            try:
                with open(json_path, "r", encoding="utf-8") as f:
                    data = json.load(f)

                file_name = json_path.name
                legal_header = LegalDocSchema.from_dict(data.get("main_legal", {}))
                references = [LegalDocSchema.from_dict(ref) for ref in data.get("legal", [])]
                relations = [LegalRelation.from_dict(rel) for rel in data.get("relations", [])]

                # Xử lý lại các type trc khi add vào
                legal_header, references = self.legal_type_service.resolve_all_legaldoc(legal_header, references)
                legal_header, references = self.legal_org_service.resolve_all_legaldoc(legal_header, references)

                verify_legal_doc = self.verify_legal_doc(legal_header, references, relations)
                if verify_legal_doc:
                    map_error = {"file_name": file_name, "status": "failed", "error": verify_legal_doc}
                    results.append(map_error)
                    continue

                ## bọc lại không bị văng lỗi khi rỗng hoặc thiếu truy xuất
                points_doc = None
                try:
                    points_doc = self.upload_batch(legal_header, references, relations, is_update_qrant)
                except HTTPException as e:
                    results.append({"file_name": file_name, "status": "failed", "error": e.detail})
                except Exception as e:
                    results.append({"file_name": file_name, "status": "failed", "error": str(e)})

                if not points_doc:
                    continue

                all_points_buffer.extend(points_doc)
                results.append({"file_name": file_name, "status": "success"})

                if is_update_qrant and len(all_points_buffer) >= 100:
                    self.vector_repo.upsert(all_points_buffer)
                    total_rels += len(all_points_buffer)
                    all_points_buffer = []

            except Exception as e:
                results.append({"file_name": file_name, "status": "failed", "error": str(e)})

        if is_update_qrant and all_points_buffer:
            self.vector_repo.upsert(all_points_buffer)
            total_rels += len(all_points_buffer)

        return f"Hoàn tất toàn bộ! Đã insert tổng cộng {total_rels} vectors vào collection vbpl1" if is_update_qrant else "Hoàn tất toàn bộ! Đã cập nhật dữ liệu vào csdl và neoj4", results

    def upload_single_legal_doc(self, legal_file: LegalFile):
        total_rels = 0
        all_points_buffer = []

        try:
            # Xử lý lại các type trc khi add vào
            legal_header, references = self.legal_type_service.resolve_all_legaldoc(legal_file.main_legal, legal_file.legal)
            legal_header, references = self.legal_org_service.resolve_all_legaldoc(legal_header, references)
            self.legal_type_service.get_all()
            msg_error: List[str] = self.verify_legal_doc(legal_file.main_legal, legal_file.legal, legal_file.relations)
            if msg_error:
                map_error = {
                    "file_name": legal_file.file_name,
                    "status": "failed",
                    "error": msg_error,
                }
                raise HTTPException(status_code=400, detail=map_error)

            all_points_buffer = self.upload_batch(legal_header, references, legal_file.relations)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

        # Với 1 file thì giá trị up thường không bao nhiêu
        if all_points_buffer:
            self.vector_repo.upsert(all_points_buffer)
            total_rels += len(all_points_buffer)

        return f"Hoàn tất toàn bộ! Đã insert tổng cộng {total_rels} csdl!"

    def upload_multiple_legal_doc(self, legal_file_list: List[LegalFile]):
        total_rels = 0
        all_points_buffer = []
        results = []
        for legal_file in legal_file_list:
            print("[INFO] Importing", legal_file.file_name)
            try:
                legal_header, references = self.legal_type_service.resolve_all_legaldoc(legal_file.main_legal, legal_file.legal)
                legal_header, references = self.legal_org_service.resolve_all_legaldoc(legal_header, references)
                msg_error: List[str] = self.verify_legal_doc(legal_file.main_legal, legal_file.legal, legal_file.relations)
                if msg_error:
                    map_error = {"file_name": legal_file.file_name, "status": "failed", "error": msg_error}
                    results.append(map_error)
                    continue

                all_points_buffer = self.upload_batch(legal_header, references, legal_file.relations)
            except HTTPException as e:
                results.append({"file_name": legal_file.file_name, "status": "failed", "error": e.detail})
            except Exception as e:
                results.append({"file_name": legal_file.file_name, "status": "failed", "error": str(e)})
            if not all_points_buffer:
                continue

            all_points_buffer.extend(all_points_buffer)
            if len(all_points_buffer) >= 100:
                self.vector_repo.upsert(all_points_buffer)
                total_rels += len(all_points_buffer)
                all_points_buffer = []

        if all_points_buffer:
            self.vector_repo.upsert(all_points_buffer)
            total_rels += len(all_points_buffer)

        return f"Hoàn tất toàn bộ! Đã thêm tổng cộng {total_rels} vectors vào collection vbpl1", results

    def verify_legal_doc(self, header: LegalDocSchema, references: List[LegalDocSchema], relations: List[LegalRelation]):
        all_error = []

        if msg := header.verify():
            all_error.append(f"Lỗi ở văn bản chính: {msg}")
        for ref in references:
            if msg := ref.verify():
                all_error.append(f"Lỗi ở các văn bản căn cứ: {msg}")
        for rel in relations:
            if msg := rel.verify():
                all_error.append(f"Lỗi ở các quan hệ: {msg}")
        return all_error

    def upload_batch(self, header: LegalDocSchema, references: List[LegalDocSchema], relations: List[LegalRelation], is_udpate_qrant: bool = True):

        update_map, header = self.update_legal_doc(header, relations)
        legals: List[LegalDocDB] = [header] if header else []
        all_points_buffer = []
        # Cập nhật references và sửa lại các quan hệ đã có
        for ref in references:
            # 1. Kiểm tra hợp lệ

            # return all_points_buffer, msg

            ref_map, legal = self.update_legal_doc(ref, relations)
            if ref_map:
                update_map.update(ref_map)
            if legal:
                legals.append(legal)

        # Cập nhật quan hệ
        for rel in relations:
            if msg := rel.verify():
                print(f"[Error] {msg}: ", rel.to_string())
                continue
                # return all_points_buffer, msg
            self.graph_repo.add_relationship(rel.head, rel.tail, rel.type)

        # Đối với những văn bản cũ thực cần cập nhật và tạo point cho văn bản mới
        if is_udpate_qrant:
            all_points_buffer = self.create_points_qrant(update_map, legals)
        return all_points_buffer

    def create_points_qrant(self, update_map: Dict[str, Any], legals: List[LegalDocDB]):
        all_points_buffer = []

        uids_key = list(update_map.keys())
        # Đổi với nhưng văn bản mới thực hiện vector và embedding
        for legal in legals:
            if legal.uid in uids_key:
                continue
            # Lấy org trường hợp có id và sửa lại
            if legal.org_id and (org := self.legal_org_service.get_org_name(legal.org_id)):
                legal.org = org

            payload = legal.to_dict()
            vec = self.embedding_service.encode_with_name_boost([legal.to_string()], [legal.name], alpha=0.8)[0]
            all_points_buffer.append(PointStruct(id=uuid.uuid4(), vector=vec, payload=payload))

        # If there are no existing records to update (uids_key empty),
        if not uids_key:
            return all_points_buffer

        records = self.vector_repo.get_by_uids(uids_key)
        if not records:
            return all_points_buffer

        # Đối với những văn bản cũ thực cần cập nhật
        for r in records:
            uid = r.payload.get("uid")
            payload_update = update_map.get(uid)
            # Lấy org trường hợp có id và sửa lại
            if org_id := payload_update.get("org_id"):
                payload_update["org"] = self.legal_org_service.get_org_name(org_id)

            if not payload_update or payload_update == r.payload:
                continue

            # Merge payloads
            new_payload = {**r.payload, **payload_update}

            # Encode vector
            temp_legal: LegalDocSchema = LegalDocSchema.from_dict(new_payload)
            vec = self.embedding_service.encode_with_name_boost([temp_legal.to_string()], [temp_legal.name], alpha=0.8)[0]

            # Tạo PointStruct và thêm vào buffer
            all_points_buffer.append(PointStruct(id=r.id, vector=vec, payload=new_payload))

        return all_points_buffer

    def update_legal_doc(self, doc: LegalDocSchema, relations: List[LegalRelation]):
        update_map = {}
        legal: LegalDocDB = None

        if msg := doc.verify():
            print(f"[Error] {msg} ", doc.to_string())
            return update_map, legal

        # 3. Trường hợp bình thường (có UID)
        is_missing_id = FIX_ID_PATTERN.match(doc.id) is not None
        is_missing_date = doc.uid == doc.id

        # 2. Trường hợp thiếu ID hoặc DATE
        if is_missing_id or is_missing_date:
            if is_missing_id:
                filter_cond = {"type_id": doc.type_id, "doc_date": doc.doc_date, "status": 0}
                fields_to_check = ["position", "org", "name"]
            else:
                filter_cond = {"id": doc.id, "type_id": doc.type_id, "status": 0}
                fields_to_check = ["position", "org", "name", "doc_date"]

            record = self.legal_repo.filter_by(filter_cond, first=True)
            if record:
                existing_map = record.to_dict()
                new_map = doc.model_dump()
                update_fields = self.create_upload_fields(existing_map, new_map, fields_to_check)  # Không có ID chuyển Luat-1
                update_fields["uid"] = record.generate_uid()
                update_fields["id"] = record.id if is_missing_id else doc.id

                legal = self.legal_repo.update(record, update_fields)
                update_map[legal.uid] = legal.to_dict()

                if LEGAL_UID_PATTERN.fullmatch(legal.uid):
                    self.graph_repo.replace_node_id(doc.id, legal.uid)
                    for rel in relations:
                        if doc.uid == rel.head:  # LUAT = LUAT
                            rel.head = legal.uid
                        if doc.uid == rel.tail:  # LUAT = LUAT
                            rel.tail = legal.uid

                return update_map, legal

        record = self.legal_repo.filter_by({"uid": doc.uid, "status": 0}, first=True)
        if record:
            existing_map = record.to_dict()
            update_fields = self.create_upload_fields(existing_map, doc.model_dump(), ["position", "org", "name", "doc_date"])
            legal = self.legal_repo.update(record, update_fields)
            update_map[doc.uid] = legal.to_dict()
            return update_map, legal

        # 4. Trường hợp truy xuất trong csdl đã có luật đó (LUAT) và trường hợp doc mới đầy đủ thông tin
        record_delete = self.legal_repo.filter_by({"type_id": doc.type_id, "doc_date": doc.doc_date, "status": 0}, first=True)
        if record_delete and FIX_ID_PATTERN.match(record_delete.id):
            self.graph_repo.replace_node_id(record_delete.uid, doc.uid)  # doc.id mới
            self.legal_repo.delete(record_delete)
            # Kết thừa doc date nếu thiếu
            if not doc.doc_date and record_delete.doc_date:
                doc.doc_date = record_delete.doc_date

        # Tra cứu trường hợp trùng id trong csdl nếu có thì sẽ update lại nơi đó
        record_for_update = self.legal_repo.filter_by({"id": doc.id, "uid": doc.id, "type_id": doc.type_id, "status": 0}, first=True)
        if record_for_update:  # có phần tử trong db thiếu date
            existing_map = record_for_update.to_dict()
            update_fields = self.create_upload_fields(existing_map, doc.model_dump(), ["position", "org", "name", "doc_date"])
            update_fields["uid"] = doc.generate_uid()
            update_fields["id"] = doc.id
            legal = self.legal_repo.update(record_for_update, update_fields)
            update_map[legal.uid] = legal.to_dict()

            if LEGAL_UID_PATTERN.fullmatch(legal.uid):
                self.graph_repo.replace_node_id(doc.id, legal.uid)
                for rel in relations:
                    if doc.uid == rel.head:  # LUAT = LUAT
                        rel.head = legal.uid
                    if doc.uid == rel.tail:  # LUAT = LUAT
                        rel.tail = legal.uid
            return update_map, legal

        # 5. Tạo mới hoàn toàn
        legal = self.legal_repo.create(doc.model_dump())
        return update_map, legal

    def create_upload_fields(self, existing_map: Dict[str, Any], new_map: Dict[str, Any], fields_to_check: List[str]) -> Dict[str, Any]:
        updated_fields = {}
        for field in fields_to_check:
            new_value = new_map.get(field)
            existing_value = existing_map.get(field)
            new_str = str(new_value) if new_value is not None else ""
            existing_str = str(existing_value) if existing_value is not None else ""

            # Prioritize non-empty, longer string
            if len(new_str) > len(existing_str):
                updated_fields[field] = new_value
            else:
                updated_fields[field] = existing_value
        return updated_fields

    # -------------  Hàm search và truy suất ---------------------------
    def search_full_flow(self, query: str, top_k: int, final_top_k: int):
        # 1. Vector Search (Qdrant)
        query_vector = self.embedding_service.encode(query)
        legals_map = self.vector_repo.search_legal_doc(query_vector, top_k)
        if not legals_map:
            return []

        rerank_legals_map = self.reranking_service.rerank(query, legals_map, top_k_final=final_top_k)
        # 3. Query nhanh vào Postgres để lấy Content (Snippet)
        legal_uids = [doc["uid"] for doc in rerank_legals_map]
        contents_map = {}
        if legal_uids:
            rows = self.legal_repo.db.query(LegalDocDB.id, LegalDocDB.content).filter(LegalDocDB.uid.in_(legal_uids)).all()
            for r in rows:
                contents_map[r.id] = r.content or ""

        # 4. Tổng hợp kết quả
        results: List[SearchResultItem] = []
        legal_id = []
        for uid, data in legals_map.items():
            meta = data.get("metadata")
            title_val = meta.get("doc_name") or "Không tiêu đề"
            id = meta.get("doc_id", "")
            legal_id.append(id)
            full_text = contents_map.get(uid, "")
            snippet_val = str(full_text)[:250] + "..." if full_text else ""

            # Sau có uid thì thêm vào
            meta = LegalDocMetadata(
                doc_uid=uid,
                doc_id=id,
                doc_title=title_val,
                doc_type=meta.get("doc_type", ""),
                doc_org=meta.get("doc_org", ""),
                doc_date=meta.get("doc_date", ""),
            )

            results.append(
                SearchResultItem(score=data.get("vector_score", 0.0), metadata=meta, content_snippet=snippet_val, graph_context=[]),
            )

        # 5. Enrich with Graph Data (Neo4j)
        graph_records = self.graph_repo.get_related_nodes(legal_id)

        res_dict = {r.metadata.doc_id: r for r in results}
        for record in graph_records:
            src = record["src"]
            if src in res_dict and record["rel"]:
                rel_obj = GraphRelation(relation=record["rel"], direction="outgoing" if record["out"] else "incoming", related_doc_id=record["dest"])
            res_dict[src].graph_context.append(rel_obj)
        return results

    def search_documnents(
        self,
        top_k: int,
        top_k_final: int,
        is_reraking: bool,
        query: str,
        from_date: date = None,
        to_date: date = None,
        type: str = None,
        sort_by: str = None,
        sort_order: str = None,
        search_type: int = 0,
        status: int = 0,
        org: str = None,
    ):
        if status not in (0, 1):
            raise HTTPException(status_code=400, detail="Trạng thái không hợp lệ")

        ALLOWED_SORT_FIELDS = {
            "doc_date": LegalDocDB.doc_date,
            "uid": LegalDocDB.uid,
            "type_id": LegalDocDB.type_id,
            "id": LegalDocDB.id,
            "created_at": LegalDocDB.created_at,
            "updated_at": LegalDocDB.updated_at,
        }

        type_ids = [int(x) for x in type.split(";") if x.strip().isdigit()] if org else []
        sort_col = ALLOWED_SORT_FIELDS.get(sort_by, LegalDocDB.doc_date)
        if not sort_col:
            raise HTTPException(status_code=400, detail="Sắp xếp không hợp lệ")

        # =========================
        # 1. SEARCH PHASE
        # =========================

        # Vector search (không sort SQL)
        if not query:
            # Không có query → chỉ lọc theo ngày + type
            legals = self.legal_repo.search_legal_docs(
                search_field=None,
                from_date=from_date,
                to_date=to_date,
                type_ids=type_ids,
                limits=top_k,
                sort_col=sort_col,
                sort_order=sort_order,
                status=status,
                org=org,
            )
            legal_map = self.build_legal_map(legals)
        elif search_type == 0:
            # Vector search
            legal_map = self.search_by_text_query(
                query=query,
                top_k=top_k,
                top_k_final=top_k_final,
                is_reraking=is_reraking,
                from_date=from_date,
                to_date=to_date,
                type_ids=type_ids,
                status=status,
                org=org,
            )

        else:
            # Map search_type → repo function
            search_fn_map = {
                1: lambda **kw: self.legal_repo.search_legal_docs(search_field="name", **kw),
                2: lambda **kw: self.legal_repo.search_legal_docs(search_field="summary", **kw),
                3: lambda **kw: self.legal_repo.search_legal_docs(search_field="id", **kw),
                4: lambda **kw: self.legal_repo.search_legal_docs(search_field="org", **kw),
            }

            search_fn = search_fn_map.get(search_type)
            if not search_fn:
                legal_map = {}
            else:
                legals = search_fn(
                    word=query,
                    from_date=from_date,
                    to_date=to_date,
                    type_ids=type_ids,
                    limits=top_k,
                    sort_col=sort_col,
                    sort_order=sort_order,
                    status=status,
                    org=org,
                )
                legal_map = self.build_legal_map(legals)

        if not legal_map:
            return {"results": []}

        legal_uids = [v["uid"] for v in legal_map]
        nodes_path, node_dif = self.graph_repo.get_amended_legal(legal_uids)

        records = self.legal_repo.filter_by({"uid": node_dif, "status": 0})
        record_map = {r.uid: r for r in records}

        contents_map: Dict[str, List[str]] = defaultdict(list)
        for node_path in nodes_path:
            content = self.build_content_summary(record_map, node_path)
            contents_map[node_path[0]].append(content)

        for item in legal_map:
            legal_doc = LegalDocSchema.from_dict(item["metadata"])
            contents = contents_map.get(legal_doc.uid)
            item["metadata"]["content"] = contents if contents else [f"Căn cứ {legal_doc.to_string()};"]

        return {"results": legal_map}

    def search_by_text_query(
        self,
        query: str,
        top_k: int,
        top_k_final: int,
        is_reraking: bool,
        from_date: Date,
        to_date: Date,
        type_ids: List[int],
        status: int = 0,
        org: str = None,
    ):
        # 1. Encode & vector search (lấy nhiều candidate hơn top_k_final)
        query_vector = self.embedding_service.encode(query)
        vector_candidates = self.vector_repo.search_legal_doc(query_vector, top_k) or []
        if not vector_candidates:
            return []

        # 2. Rerank nếu bật
        if is_reraking:
            vector_candidates = self.reranking_service.rerank(query, vector_candidates, top_k_final=top_k_final)

        uids = [v["uid"] for v in vector_candidates]

        records = self.legal_repo.find_by_uid(uids=uids, from_date=from_date, to_date=to_date, type_ids=type_ids, status=status, org=org)
        legal_map = []
        for legal, org_name in records:
            metadata = legal.to_dict_all()

            # override org nếu có org_name chuẩn
            if org_name:
                metadata["org"] = org_name

            # Lấy vector_score từ vector_candidates
            candidate = next((v for v in vector_candidates if v["uid"] == legal.uid), None)
            if candidate:
                vector_score = (candidate.get("rerank_score") if is_reraking else candidate.get("vector_score", 0)) if candidate else 0

            legal_map.append({"uid": legal.uid, "vector_score": vector_score, "metadata": metadata})

        # Sắp xếp legal_map giảm dần theo vector_score
        legal_map.sort(key=lambda x: x["vector_score"], reverse=True)
        return legal_map

    def get_single_legal(self, uid: str):
        # Lấy thông tin chi tiết văn bản và quan hệ văn bản đi kèm
        legal = self.legal_repo.filter_by({"uid": uid}, first=True)
        if not legal:
            raise HTTPException(status_code=404, detail="Không tìm thấy văn bản")

        nodes_path, node_dif = self.graph_repo.get_amended_legal([legal.uid])

        records = self.legal_repo.filter_by({"uid": node_dif, "status": 0})
        record_map = {r.uid: r for r in records}

        contents_map: Dict[str, List[str]] = defaultdict(list)
        for node_path in nodes_path:
            content = self.build_content_summary(record_map, node_path)
            contents_map[node_path[0]].append(content)

        contents = contents_map.get(legal.uid)
        legal.content = contents if contents else [f"Căn cứ {legal.to_string()};"]

        rel = self.graph_repo.get_details_by_id(uid)

        return {
            **legal.to_dict_all(),
            "relations": rel,
        }

    def build_legal_map(self, legals: List[Tuple[LegalDocDB, Optional[str]]]):
        result = []

        for legal, org_name in legals:
            metadata = legal.to_dict_all()

            # nếu có org_name chuẩn thì override org
            if org_name:
                metadata["org"] = org_name

            result.append(
                {
                    "uid": legal.uid,
                    "vector_score": 0,
                    "metadata": metadata,
                }
            )
        return result

    # ------------- Hàm hàm thường có----------------------
    def delete_legal_doc(self, uid: str):
        records = self.legal_repo.filter_by({"uid": uid})
        if not records:
            return
        # Xóa bên db trc -> xóa neoj4 -> xóa qrant
        try:
            self.legal_repo.delete(records[0])
            self.graph_repo.delete(records[0].uid)
            self.vector_repo.delete_by_uids([uid])
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Lỗi khi xóa dữ liệu: {e}")

        return f"Đã xóa thành công văn bản với mã {uid}"

    def update_single_legal(self, old_legal: LegalDocSchema, new_legal: LegalDocSchema):
        errors = []
        # user nên gửi lại id type, id org
        if not new_legal.type_id:
            raise HTTPException(detail="Lỗi! cập nhật văn bản. Cần có loại văn bản!", status_code=500)

        if new_legal.type_id:
            record = self.legal_type_service.legal_type_repo.filter_by({"id": new_legal.type_id}, first=True)
            if not record:
                raise HTTPException(detail="Lỗi! cập nhật văn bản. Loại văn bản không tồn tại!", status_code=500)

        # if not old_legal.org_id or not new_legal.org_id: # Tái trích xuất từ tên nếu org_id ko có
        #     old_legal, new_legal = self.legal_org_service.resolve_two_legal_doc(old_legal, new_legal)

        err_old = old_legal.verify()
        if err_old:
            errors.append({"old_legal": err_old})

        err_new = new_legal.verify()
        if err_new:
            errors.append({"new_legal": err_new})

        if errors:
            raise HTTPException(status_code=400, detail=errors)

        if old_legal.model_dump() == new_legal.model_dump():
            raise HTTPException(status_code=400, detail="Các thuộc tính giống nhau! Không thực hiện cập nhât")

        # 1. Trường hợp bình thường (có UID)
        records = self.legal_repo.filter_by({"uid": [old_legal.uid, new_legal.uid]})
        record_map = {r.uid: r for r in records}
        old_record = record_map.get(old_legal.uid)
        new_record = record_map.get(new_legal.uid)

        if not old_record:  # is not None
            raise HTTPException(status_code=404, detail="Văn bản cũ không tồn tại")

        # 1. DB (bắt buộc)
        try:
            # KHÔNG đổi ID → update bình thường
            if old_legal.uid == new_legal.uid:
                self.legal_repo.update(old_record, new_legal.model_dump())
            else:
                if new_record:  # Có
                    # Xóa cái cũ và cập nhật cái đã có vào
                    self.legal_repo.delete(old_record)
                    self.legal_repo.update(new_record, new_legal.model_dump())
                else:
                    self.legal_repo.create(new_legal.model_dump())
                    self.legal_repo.delete(old_record)
        except Exception as e:
            logger.error("Cập nhật DB thất bại : ", e)
            raise HTTPException(status_code=500, detail="Cập nhật DB thất bại")

        # 2. Neo4j
        if old_legal.uid != new_legal.uid:
            try:
                self.graph_repo.replace_node_id(old_legal.uid, new_legal.uid)
            except Exception:
                logger.error("Neo4j update failed")
                raise HTTPException(status_code=502, detail="Cập nhật Neo4j thất bại")

        # Khi cập nhật thành công sửa lại org để cập nhật vector
        if new_legal.org_id and (org := self.legal_org_service.get_org_name(new_legal.org_id)):
            new_legal.org = org

        # 3. Qdrant
        if old_legal.to_dict() != new_legal.to_dict():
            try:
                records = self.vector_repo.get_by_uids([old_legal.uid])
                if not records:
                    logger.warning("Qdrant record not found")
                    raise HTTPException(status_code=424, detail="Không tồn tại dữ liệu vector để cập nhật")

                r = records[0]
                vec = self.embedding_service.encode_with_name_boost([new_legal.to_string()], [new_legal.name], alpha=0.8)[0]

                point = PointStruct(id=r.id, vector=vec, payload=new_legal.to_dict())
                self.vector_repo.upsert([point])

            except HTTPException:
                raise
            except Exception:
                raise HTTPException(status_code=503, detail="Qdrant service không khả dụng")

        return f"Cập nhật thành công {old_legal.uid} -> {new_legal.uid}."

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

    def get_content_postgres(self, doc_id: str):
        return self.legal_repo.get(doc_id)

    def get_details_graph(self, doc_id: str):
        return self.graph_repo.get_details_by_id(doc_id)


# legal_service = LegalService()
def get_legal_service(
    repo: LegalDocRepository = Depends(get_legal_repo),
    legal_type_service: LegalTypeService = Depends(get_legal_type_service),
    legal_org_service: LegalORGService = Depends(get_legal_org_service),
    app_state: AppState = Depends(lambda: state),
):
    return LegalService(
        vector_repo=app_state.vector_repo,
        graph_repo=app_state.graph_repo,
        embedding_service=app_state.embedding_service,
        reranking_service=app_state.reranking_service,
        legal_repo=repo,
        legal_type_service=legal_type_service,
        legal_org_service=legal_org_service,
    )  # inject repo per-request
