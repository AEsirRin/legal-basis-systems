from pydantic import BaseModel
from typing import List, Optional


class GraphRelation(BaseModel):
    relation: str
    direction: str
    related_doc_id: str


class LegalDocMetadata(BaseModel):
    doc_uid: str
    doc_id: str
    doc_title: str
    doc_type: Optional[str] = None
    doc_org: Optional[str] = None
    doc_date: Optional[str] = None


class SearchResultItem(BaseModel):
    score: float = 0.0
    metadata: LegalDocMetadata
    content_snippet: str
    graph_context: List[GraphRelation] = []


class SearchResponse(BaseModel):
    results: List[SearchResultItem]


class ContentResponse(BaseModel):
    id: str
    content: Optional[str]
