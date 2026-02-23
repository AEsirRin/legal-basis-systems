from repositories.legal_type_repository import LegalTypeRepository, get_legal_type_repo
from repositories.legal_repository import LegalDocRepository, get_legal_repo
from models.legal_type import LegalTypeDB, LegalTypeCreate, LegalTypeUpdate
from models.legal_doc import LegalDocSchema
from typing import List
from core.db import get_postgres_db
from fastapi import Depends
from utils.hepler import normalize_type
from fastapi import APIRouter, Depends, HTTPException


class LegalTypeService:

    def __init__(
        self,
        legal_type_repo: LegalTypeRepository,
        legal_repo: LegalDocRepository,
    ):
        self.legal_type_repo = legal_type_repo
        self.legal_repo = legal_repo

        # if not LegalTypeService._map:  # chỉ load 1 lần
        #     LegalTypeService._map = {lt.name: lt.id for lt in self.legal_type_repo.list_all()}

    def get_all(self):
        results: List[LegalTypeDB] = self.legal_type_repo.list_all()
        return [result.to_dict() for result in results]

    def update(self, legal_type: LegalTypeUpdate):
        db_obj = self.legal_type_repo.filter_by({"id": legal_type.id}, first=True)
        if not db_obj:
            raise HTTPException(status_code=404, detail="Loại văn bản không tồn tại")
        updated = self.legal_type_repo.update(db_obj, legal_type.model_dump())
        return updated.to_dict()

    def create(self, legal_type: LegalTypeCreate):
        type_norm = normalize_type(legal_type.name)
        db_obj = self.legal_type_repo.filter_by({"code": type_norm}, first=True)
        if db_obj:
            raise HTTPException(status_code=400, detail="Lỗi! Mã loại văn bản đã tồn tại")

        new_obj = self.legal_type_repo.create({"code": type_norm, "name": legal_type.name, "priority": legal_type.priority, "is_active": True})
        if not new_obj:
            raise HTTPException(status_code=400, detail="Lỗi! Không thể thêm thông tin loại văn bản hãy thử cái khác.")

        return new_obj.to_dict()

    def get_by_id(self, type_id: int):
        db_obj = self.legal_type_repo.filter_by({"id": type_id}, first=True)
        if not db_obj:
            raise HTTPException(status_code=404, detail="Loại văn bản không tồn tại")
        return db_obj.to_dict()

    def delete(self, type_id: int):
        db_obj = self.legal_type_repo.filter_by({"id": type_id}, first=True)
        if not db_obj:
            raise HTTPException(status_code=404, detail="Loại văn bản không tồn tại")

        # Check if there are any legal documents associated with this type
        if self.legal_repo.exists_by_type_id(type_id):
            raise HTTPException(status_code=500, detail="Lỗi! Không thể xóa loại văn bản có văn bản liên quan.")

        deleted = self.legal_type_repo.delete(db_obj)
        if not deleted:
            raise HTTPException(status_code=500, detail="Lỗi! Không thể xóa loại văn bản.")
        return {"message": "Xóa thành công"}

    def resolve_multi_type(self, raw_type: str | None) -> list[int]:
        if not raw_type:
            return []

        # tách và chuẩn hóa các type
        types = [normalize_type(t.strip()) for t in raw_type.split(";") if t.strip()]
        if not types:
            return []

        # query 1 lần tất cả code có trong danh sách
        objs = self.legal_type_repo.db.query(LegalTypeDB).filter(LegalTypeDB.code.in_(types), LegalTypeDB.is_active).all()

        # trả về list id
        return [obj.id for obj in objs]

    def resolve(self, raw_type: str | None) -> int | None:
        if not raw_type:
            return None

        code = normalize_type(raw_type)

        obj = self.legal_type_repo.db.query(LegalTypeDB).filter(LegalTypeDB.code == code, LegalTypeDB.is_active).first()

        return obj.id if obj else None

    def resolve_many(self, raw_types: list[str | None]) -> dict[str, dict[str, int | str]]:
        codes = {normalize_type(rt) for rt in raw_types if rt}

        if not codes:
            return {}

        rows = self.legal_type_repo.db.query(LegalTypeDB.code, LegalTypeDB.id, LegalTypeDB.name).filter(LegalTypeDB.code.in_(codes), LegalTypeDB.is_active).all()

        return {code: {"id": id_, "name": name_} for code, id_, name_ in rows}

    def resolve_all_legaldoc(
        self,
        legal_header: LegalDocSchema,
        references: list[LegalDocSchema],
    ):
        all_types = [legal_header.type] + [r.type for r in references if r.type]

        code_map = self.resolve_many(all_types)

        # resolve header
        if legal_header.type:
            key = normalize_type(legal_header.type)
            type_info = code_map.get(key)
            if type_info:
                legal_header.type_id = type_info["id"]
                legal_header.type = type_info["name"]

        # resolve references
        for ref in references:
            if not ref.type:
                continue

            key = normalize_type(ref.type)
            type_info = code_map.get(key)
            if type_info:
                ref.type_id = type_info["id"]
                ref.type = type_info["name"]

        return legal_header, references


def get_legal_type_service(
    type_repo: LegalTypeRepository = Depends(get_legal_type_repo),
    legal_repo: LegalDocRepository = Depends(get_legal_repo),
):
    return LegalTypeService(type_repo, legal_repo)
