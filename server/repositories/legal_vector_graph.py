from typing import List, Dict, Set
from core.db import neo4j_conn, qdrant_client, COLLECTION_NAME
from collections import defaultdict, deque
from typing import List, Tuple, Dict, Set
from qdrant_client.http.models import PointStruct, Filter, FieldCondition, MatchValue
import time
import logging

logger = logging.getLogger(__name__)


# 2. Qdrant Repository (Vector DB)
class LegalDocVectorRepository:
    def __init__(self):
        self.client = qdrant_client
        self.collection = COLLECTION_NAME
        self.UPSERT_BATCH_SIZE = 100
        self.RETRY_UPSERT = 3
        self.RETRY_SLEEP_BASE = 2

    def upsert(self, points: List[PointStruct]):
        if not points:
            return

        for i in range(0, len(points)):
            batch = points[i : i + self.UPSERT_BATCH_SIZE]
            for attempt in range(1, self.RETRY_UPSERT + 1):
                try:
                    self.client.upsert(collection_name=COLLECTION_NAME, points=batch, wait=True)
                    break
                except Exception as e:
                    if attempt == self.RETRY_UPSERT:
                        print(f"Failed batch: {e}")
                    time.sleep(self.RETRY_SLEEP_BASE * attempt)

    def get_by_uids(self, uids: List[str]):
        try:
            points, _ = self.client.scroll(
                collection_name=COLLECTION_NAME,
                scroll_filter={"should": [{"key": "uid", "match": {"value": uid}} for uid in uids]},
                limit=len(uids),  # hoặc số bạn muốn giới hạn
                with_payload=True,
                with_vectors=False,
            )
            return points
        except Exception as e:
            print(f"Qdrant Error: {e}")
        return None

    def delete_by_uids(self, uids: List[str]):
        if not uids:
            return

        filter_condition = Filter(should=[FieldCondition(key="uid", match=MatchValue(value=uid)) for uid in uids])

        for attempt in range(1, self.RETRY_UPSERT + 1):
            try:
                self.client.delete(collection_name=self.collection, points_selector=filter_condition, wait=True)
                break
            except Exception as e:
                if attempt == self.RETRY_UPSERT:
                    print(f"Failed to delete uids {uids}: {e}")
                time.sleep(self.RETRY_SLEEP_BASE * attempt)

    def _search(self, vector: List[float], top_k: int = 5):
        try:
            return self.client.query_points(collection_name=self.collection, query=vector, limit=top_k, with_payload=True).points
        except Exception as e:
            print(f"Qdrant Error: {e}")
            return []

    def search_legal_doc(self, query: List[float], top_k: int = 5):
        hits = self._search(query, top_k)
        if not hits:
            return []

        # 2. Lấy danh sách ID từ Qdrant
        legals = []
        for hit in hits:
            p = hit.payload or {}
            d_uid = p.get("uid")
            if d_uid:
                legals_map = {
                    "uid": d_uid,
                    "vector_score": hit.score,
                    "metadata": p,
                }
                legals.append(legals_map)

        return legals


# 3. Neo4j Repository (Graph DB)
class LegalDocGraphRepository:
    def __init__(self):
        self.conn = neo4j_conn
        self.NODE_LABEL = "LegalDoc"

    def delete(self, id: str):
        query = f"""
        MATCH (n:{self.NODE_LABEL} {{id: $id}})
        WITH n, count(n) AS updatedCount
        DETACH DELETE n
        RETURN updatedCount
        """
        with self.conn.driver.session() as session:
            result = session.run(query, id=id)
            record = result.single()
            return bool(record and record["updatedCount"] > 0)

    def replace_node_id(self, old_id: str, new_id: str) -> int:
        """
        Thay thế node cũ có id = old_id bằng node mới id = new_id.
        Giữ nguyên tất cả quan hệ từ node cũ.
        Trả về số node đã được chuyển quan hệ (1 nếu thành công, 0 nếu không tìm thấy old_id)
        """
        query = f"""
            // tạo node mới nếu chưa tồn tại
            MERGE (new:{self.NODE_LABEL} {{id: $new_id}})
            WITH new
            MATCH (old:{self.NODE_LABEL} {{id: $old_id}})
            WITH old, new
            CALL apoc.refactor.mergeNodes([new, old], {{
                properties: {{
                    id: 'discard',
                    otherProps: 'overwrite'
                }},
                mergeRels: true
            }})
            YIELD node
            RETURN 1 AS updatedCount;
            """
        with self.conn.driver.session() as session:
            result = session.run(query, old_id=old_id, new_id=new_id)
            record = result.single()
            return record["updatedCount"] if record else 0

    def add_relationship(self, head_id: str, tail_id: str, rel_type: str):
        query = f"MERGE (h:{self.NODE_LABEL} {{id: $head_id}}) " f"MERGE (t:{self.NODE_LABEL} {{id: $tail_id}}) " f"MERGE (h)-[:{rel_type}]->(t)"
        with self.conn.driver.session() as session:
            try:
                session.run(query, head_id=head_id, tail_id=tail_id)
            except Exception as e:
                print(f"[ERROR] Failed to import: {head_id} -[{rel_type}]-> {tail_id}: {e}")

    def resolve_legal_references(self, start_ids: List[str]) -> Dict[str, List[str]]:
        """
        Trả về mapping CAN_CU_uid -> list of doc_ids dẫn tới CAN_CU đó
        """
        can_cu_to_docs: Dict[str, List[str]] = defaultdict(list)

        for doc_id in start_ids:
            query = f"""
            MATCH (node:{self.NODE_LABEL} {{id: $doc_id}}) 
            MATCH (node)-[:CAN_CU]->(ref_node) 
            OPTIONAL MATCH path = (ref_node)-[:BO_SUNG|KEM_THEO*]->(end) 
            RETURN CASE WHEN path IS NULL THEN ref_node ELSE end END AS final_node
            """
            try:
                with self.conn.driver.session() as session:
                    result = session.run(query, doc_id=doc_id)
                    for record in result:
                        final_node = record["final_node"]
                        if final_node:
                            # Lưu doc_id dẫn tới CAN_CU
                            can_cu_to_docs[final_node["id"]].append(doc_id)
            except Exception as e:
                logger.error(f"Neo4j Error: {e}")

        return dict(can_cu_to_docs)

    def get_amended_legal(self, start_ids: List[str]) -> Tuple[List[List[str]], List[str]]:
        query = f"""
        MATCH (node:{self.NODE_LABEL})
        WHERE node.id IN $start_ids
        MATCH path= (amd_node:{self.NODE_LABEL})-[:BO_SUNG|KEM_THEO*]->(node) 
        RETURN CASE WHEN path IS NULL THEN node ELSE path END AS PATH
        """
        path_lists = []
        unique_ids = set()
        try:
            with self.conn.get_session() as session:
                result = session.run(query, start_ids=start_ids)
                for record in result:
                    path = record["PATH"]
                    nodes = path.nodes
                    nodes_name = []
                    for node in nodes:
                        id = node.get("id")
                        if id is not None:
                            nodes_name.append(id)
                            unique_ids.add(id)
                    path_lists.append(nodes_name)
        except Exception as e:
            logger.error(f"Neo4j Error: {e}")
            return []
        return path_lists, list(unique_ids)

    def get_outgoing_relations(self, doc_ids: List[str], relation_types: List[str]):
        if not doc_ids:
            return []
        query = """
        MATCH (d:LegalDoc)-[r]->(o:LegalDoc)
        WHERE d.id IN $doc_ids AND type(r) IN $relation_types
        RETURN d.id AS src, o.id AS dest, type(r) AS rel
        """
        results = []
        try:
            with self.conn.get_session() as session:
                res = session.run(query, doc_ids=doc_ids, relation_types=relation_types)
                for record in res:
                    results.append({"src": record["src"], "dest": record["dest"], "rel": record["rel"]})
        except Exception as e:
            print(f"Neo4j Error: {e}")
        return results

    def get_related_nodes(self, doc_ids: List[str]):
        query = """
        MATCH (d:LegalDoc) WHERE d.id IN $doc_ids
        OPTIONAL MATCH (d)-[r]-(related:LegalDoc)
        RETURN d.id as src, type(r) as rel, related.id as dest, startNode(r) = d as out
        """
        results = []
        try:
            with self.conn.get_session() as session:
                res = session.run(query, doc_ids=doc_ids)
                for record in res:
                    results.append(record)
        except Exception as e:
            print(f"Neo4j Error: {e}")
        return results

    def get_details_by_id(self, doc_id: str):
        query = """
        MATCH (d:LegalDoc {id: $id})-[r]-(o:LegalDoc)
        RETURN type(r) as rel, o.id as dest, startNode(r)=d as out
        """
        relations = []
        try:
            with self.conn.get_session() as session:
                res = session.run(query, id=doc_id)
                for record in res:
                    relations.append(
                        {
                            "type": record["rel"],
                            "direction": "outgoing" if record["out"] else "incoming",
                            "related_doc_id": record["dest"],
                        }
                    )
        except Exception as e:
            print(f"Neo4j Error: {e}")
        return relations
