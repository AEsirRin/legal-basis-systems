from fastapi import APIRouter, Depends, HTTPException
from typing import List

from services.legal_org_service import LegalORGService, get_legal_org_service
from models.legal_org import (
    LegalOrgCreate,
    LegalOrgUpdate,
    LegalOrgAliasCreate,
    LegalOrgAliasUpdate,
)
from models.api_response import ApiResponse

router = APIRouter()


# Quản lý trích xuất các tổ chức
@router.get("/aliases", response_model=ApiResponse)
def get_all_aliases(service: LegalORGService = Depends(get_legal_org_service)):
    aliases = service.get_all_aliases()
    return ApiResponse(message="Tất cả các alias", data=aliases)


@router.get("/aliases/{org_id}", response_model=ApiResponse)
def get_aliases_by_org_id(org_id: int, service: LegalORGService = Depends(get_legal_org_service)):
    aliases = service.get_aliases_by_org_id(org_id)
    return ApiResponse(message=f"Các alias cho org_id {org_id}", data=aliases)


@router.post("/aliases", response_model=ApiResponse)
def create_alias(alias: LegalOrgAliasCreate, service: LegalORGService = Depends(get_legal_org_service)):
    new_alias = service.create_alias(alias)
    return ApiResponse(message="Tạo alias mới thành công", data=new_alias)


@router.put("/aliases-update", response_model=ApiResponse)
def update_alias(alias: LegalOrgAliasUpdate, service: LegalORGService = Depends(get_legal_org_service)):
    updated_alias = service.update_alias(alias)
    return ApiResponse(message="Cập nhật alias thành công", data=updated_alias)


@router.delete("/aliases/{alias_id}", response_model=ApiResponse)
def delete_alias(alias_id: int, service: LegalORGService = Depends(get_legal_org_service)):
    result = service.delete_alias(alias_id)
    return ApiResponse(message="Xoá alias thành công", data=result)


# Các quản lý tổ chức


@router.get("/", response_model=ApiResponse)
def get_all_legal_orgs(service: LegalORGService = Depends(get_legal_org_service)):
    orgs = service.get_all_org()
    return ApiResponse(message="Tất cả các cơ quan", data=orgs)


@router.get("/{org_id}", response_model=ApiResponse)
def get_legal_org_by_id(org_id: int, service: LegalORGService = Depends(get_legal_org_service)):
    org = service.get_org_by_id(org_id)
    if not org:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy cơ quan với id {org_id}")
    return ApiResponse(message=f"Cơ quan {org_id}", data=org)


@router.post("/", response_model=ApiResponse)
def create_legal_org(org: LegalOrgCreate, service: LegalORGService = Depends(get_legal_org_service)):
    new_org = service.create_org(org)
    return ApiResponse(message="Tạo cơ quan mới thành công", data=new_org)


@router.put("/{org_id}", response_model=ApiResponse)
def update_legal_org(org: LegalOrgUpdate, service: LegalORGService = Depends(get_legal_org_service)):
    updated_org = service.update_org(org)
    return ApiResponse(message="Cập nhật cơ quan thành công", data=updated_org)


@router.delete("/{org_id}", response_model=ApiResponse)
def delete_legal_org(org_id: int, service: LegalORGService = Depends(get_legal_org_service)):
    result = service.delete_org(org_id)
    return ApiResponse(message=result, data=result)
