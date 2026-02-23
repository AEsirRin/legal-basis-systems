from typing import Any, Optional, List, Dict
from pydantic import BaseModel


class ApiResponse(BaseModel):
    success: bool = True
    status_code: int = 200
    message: str = "Success"
    data: Optional[Any] = None
    errors: Optional[List[Dict[str, str]]] = None
