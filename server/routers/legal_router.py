from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List
from urllib.parse import unquote

from models.schemas import SearchResponse, ContentResponse
from models.api_response import ApiResponse
from services.legal_service import LegalService, get_legal_service
from services.recommened_service import RecommenedService, get_recommened_service
from models.legal_file import LegalFile
from models.legal_doc import LegalDocSchema
from datetime import date
from typing import Optional, Literal, List

router = APIRouter()


@router.post("/update-single-legal", description="Gửi thì cập nhật lại theo type_id (Bắt buộc) còn org_id có thể có hoặc không")
def update_legal_schema(old_doc: LegalDocSchema, new_doc: LegalDocSchema, service: LegalService = Depends(get_legal_service)):
    message = service.update_single_legal(old_doc, new_doc)
    return ApiResponse(message=message, data=message)


@router.post("/upload-single")
def upload_single_legal_docs(doc: LegalFile, service: LegalService = Depends(get_legal_service)):
    message = service.upload_single_legal_doc(doc)
    return ApiResponse(message=message, data=message)


@router.post("/upload-multiple")
def upload_multiple_legal_docs(doc: List[LegalFile], service: LegalService = Depends(get_legal_service)):
    message, results = service.upload_multiple_legal_doc(doc)
    return ApiResponse(message=message, data=results)


@router.get("/search-graph", response_model=SearchResponse)
def search_docs(query: str, top_k: int = 20, final_top_k: int = 10, service: LegalService = Depends(get_legal_service)):
    results = service.search_full_flow(query, top_k, final_top_k)
    return {"results": results}


@router.get("/search", response_model=ApiResponse)
def search_documents(
    query: str = Query("", description="Text search"),
    from_date: Optional[date] = Query(None, description="Từ ngày (YYYY-MM-dd)"),
    to_date: Optional[date] = Query(None, description="Đến ngày (YYYY-MM-dd)"),
    type: Optional[str] = Query("ALL", description="Type search: Luật;Nghị định"),
    org: Optional[str] = Query(default="ALL", description="ORG search: 0;1;2 các số lấy từ id hoặc 'None' lấy những cái chưa có org và 'ALL' lấy tất cả"),
    status: int = Query(0, description="Trạng thái văn bản: 0 đang hoạt động, 1: Ko hoạt động"),
    top_k: int = 20,
    top_k_final: int = 10,
    is_reraking: bool = False,
    sort_by: Literal["doc_date", "type_id", "id", "uid", "created_at", "updated_at"] = Query("doc_date", description="Trường sort: doc_date | type_id | id | uid | create_at | updated_at"),
    sort_order: Literal["asc", "desc"] = Query("desc"),
    search_type: int = Query(1, description="0: Truy xuất theo tương quan văn bản;\n 1: Truy xuất theo chính xác từ khóa ở tên;\n 2: Truy xuất theo chính xác từ khóa ở phần tóm tắt;\n\n3: Truy xuất theo chính xác id văn bản; 4: Truy xuất theo chính xác org "),
    service: LegalService = Depends(get_legal_service),
):
    results = service.search_documnents(top_k, top_k_final, is_reraking, query, from_date, to_date, type, sort_by, sort_order, search_type, status, org)
    return ApiResponse(message="Các văn bản tìm kiếm được", data=results)


@router.get("/content", response_model=ContentResponse)
def get_content(doc_id: str = Query(...), service: LegalService = Depends(get_legal_service)):
    clean_id = unquote(doc_id) if "%" in doc_id else doc_id
    doc = service.get_content_postgres(clean_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"id": doc.id, "content": doc.content}


@router.get("/details")
def get_graph_details(doc_id: str = Query(...), service: LegalService = Depends(get_legal_service)):
    relations = service.get_details_graph(doc_id)
    return {"id": doc_id, "relations": relations}


@router.post("/recommend", response_model=ApiResponse)
def get_recommended_items(doc: LegalDocSchema, top_k: int = 20, top_k_final: int = 5, is_reranking: bool = False, service: RecommenedService = Depends(get_recommened_service)):
    recommended_ids = service.get_recommended_items(doc, top_k, top_k_final, is_reranking)
    return ApiResponse(message="Các văn bản được đề xuất", data=recommended_ids)


# @router.delete("/delete/{uid}", description="Cho có nên đừng dùng")
# def delete_legal_doc(uid: str, service: LegalService = Depends(get_legal_service)):
#     message = service.delete_legal_doc(uid)
#     return ApiResponse(message=message, data=message)


@router.get("", description="")
def get_single_legal(uid: str = Query(..., description="UID văn bản pháp lý"), service: LegalService = Depends(get_legal_service)):
    data = service.get_single_legal(uid)
    return ApiResponse(message=f"Thông tin chi tiết của {uid}", data=data)
