from models.legal_doc import LegalDocSchema
from models.legal_relation import LegalRelation
from pydantic import BaseModel
from typing import List


class LegalFile(BaseModel):
    file_name: str
    main_legal: LegalDocSchema
    legal: List[LegalDocSchema]
    relations: List[LegalRelation]

    @classmethod
    def from_dict(cls, data: dict):
        return cls(**data)
