from fastapi import APIRouter, Depends, HTTPException, Query
from models.api_response import ApiResponse
from services.legal_service import LegalService, get_legal_service

router = APIRouter()


@router.post("/upload-chuck-json")
def upload_chuck_json(is_update_qrant: bool = False, service: LegalService = Depends(get_legal_service)):
    message, result = service.upload_chuck_json_legal_doc(is_update_qrant)
    return ApiResponse(message=message, data=result)
