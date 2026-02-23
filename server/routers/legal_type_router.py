from fastapi import APIRouter, Depends, HTTPException, Query
from models.api_response import ApiResponse
from services.legal_type_sevice import LegalTypeService, get_legal_type_service
from models.legal_type import LegalTypeUpdate, LegalTypeCreate


router = APIRouter()


@router.get("/get-all")
def get_all_type(service: LegalTypeService = Depends(get_legal_type_service)):
    result = service.get_all()
    return ApiResponse(message="Kết quả trả về", data=result)


@router.get("/get-by-id/{type_id}")
def get_by_id(type_id: int, service: LegalTypeService = Depends(get_legal_type_service)):
    result = service.get_by_id(type_id)
    return ApiResponse(message="Kết quả trả về", data=result)


@router.post("/add")
def add(legal_type: LegalTypeCreate, service: LegalTypeService = Depends(get_legal_type_service)):
    result = service.create(legal_type)
    return ApiResponse(message="Thêm thành công", data=result)


@router.put("/update/{type_id}")
def update(type_id: int, legal_type: LegalTypeCreate, service: LegalTypeService = Depends(get_legal_type_service)):
    result = service.update(type_id, legal_type)
    return ApiResponse(message="Cập nhật thành công", data=result)


@router.delete("/delete/{type_id}")
def delete(type_id: int, service: LegalTypeService = Depends(get_legal_type_service)):
    result = service.delete(type_id)
    return ApiResponse(message="Xóa thành công", data=result)
