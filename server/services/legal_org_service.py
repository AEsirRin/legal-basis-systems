from repositories.legal_org_repository import LegalORGRepository, get_legal_org_repo
from repositories.legal_org_alias_repository import (
    LegalOrgAliasRepository,
    get_legal_org_alias_repo,
)
from repositories.legal_repository import LegalDocRepository, get_legal_repo
from models.legal_org import (
    LegalOrgCreate,
    LegalOrgUpdate,
    LegalOrgDB,
    LegalOrgAliasDB,
    LegalOrgAliasCreate,
    LegalOrgAliasUpdate,
)
from models.legal_doc import LegalDocSchema
from typing import List
from core.db import get_postgres_db
from fastapi import Depends, HTTPException
from utils.hepler import normalize_type
from sqlalchemy import func


class LegalORGService:
    def __init__(
        self,
        legal_org_repo: LegalORGRepository,
        legal_org_alias_repo: LegalOrgAliasRepository,
        legal_repo: LegalDocRepository,
    ):
        self.legal_org_repo = legal_org_repo
        self._org_map = None
        self.legal_org_alias_repo = legal_org_alias_repo
        self._alias_map = None
        self.legal_repo = legal_repo

    # Hàm quản lý các tổ chức trong hệ thống
    def get_all_org(self):
        results: List[LegalOrgDB] = self.legal_org_repo.list_all()
        return [result.to_dict() for result in results]

    def get_org_by_id(self, org_id: int):
        org = self.legal_org_repo.filter_by({"id": org_id}, first=True)
        if not org:
            raise HTTPException(status_code=404, detail="Tổ chức không tồn tại")
        return org.to_dict()

    def update_org(self, legal_org: LegalOrgUpdate):
        db_obj = self.legal_org_repo.filter_by({"id": legal_org.id}, first=True)
        if not db_obj:
            raise HTTPException(status_code=404, detail="Tổ chức không tồn tại")
        data = legal_org.model_dump(exclude_unset=True)
        updated = self.legal_org_repo.update(db_obj, data)
        # nếu có cập nhật is_active → sync alias
        if "is_active" in data:
            self.legal_org_alias_repo.set_active_by_org_id(legal_org.id, data["is_active"])
        return updated.to_dict()

    def create_org(self, legal_org: LegalOrgCreate):
        org_norm = normalize_type(legal_org.name)
        db_obj = self.legal_org_repo.filter_by({"code": org_norm}, first=True)
        if db_obj:
            raise HTTPException(status_code=400, detail="Lỗi! Mã tổ chức đã tồn tại")

        new_obj = self.legal_org_repo.create(
            {
                "code": org_norm,
                "name": legal_org.name,
                "priority": legal_org.priority,
                "is_active": True,
            },
        )
        if not new_obj:
            raise HTTPException(status_code=400, detail="Lỗi! Không thể thêm thông tin tổ chức hãy thử cái khác.")
        return new_obj.to_dict()

    def delete_org(self, org_id: int):
        db_obj = self.legal_org_repo.filter_by({"id": org_id}, first=True)
        if not db_obj:
            raise HTTPException(status_code=404, detail="Tổ chức không tồn tại")

        if self.legal_repo.exists_by_org_id(org_id):
            # soft delete
            self.legal_org_repo.update(db_obj, {"is_active": False})
            self.legal_org_alias_repo.set_active_by_org_id(org_id, False)
            return "Tổ chức đã tạm thời bị ẩn khỏi hệ thống"

        # hard delete (safe)
        self.legal_org_repo.delete(db_obj)
        return "Tổ chức đã xóa khỏi hệ thống"

    def load_org_map(self):
        """
        Load tất cả org active vào memory, sắp xếp priority + độ dài
        """
        orgs = self.legal_org_repo.db.query(LegalOrgDB.id, LegalOrgDB.name).filter(LegalOrgDB.is_active).order_by(func.length(LegalOrgDB.name).desc()).all()

        self._org_map = {id_: name_ for id_, name_ in orgs}

    # Hàm quản lý các trích nhanh hệ thống
    def get_all_aliases(self):
        aliases = self.legal_org_alias_repo.list_all()
        return [alias.to_dict() for alias in aliases]

    def get_aliases_by_org_id(self, org_id: int):
        aliases = self.legal_org_alias_repo.filter_by({"org_id": org_id})
        return [alias.to_dict() for alias in aliases]

    def create_alias(self, alias_create: LegalOrgAliasCreate):
        # check if org_id is valid
        org = self.legal_org_repo.filter_by({"id": alias_create.org_id}, first=True)
        if not org:
            raise HTTPException(status_code=404, detail="Tổ chức không tồn tại")
        alias_norm = normalize_type(alias_create.alias)
        db_alias = self.legal_org_alias_repo.create({"org_id": alias_create.org_id, "alias": alias_create.alias, "alias_norm": alias_norm})
        return db_alias.to_dict()

    def update_alias(self, alias_update: LegalOrgAliasUpdate):
        db_alias = self.legal_org_alias_repo.filter_by({"id": alias_update.id}, first=True)
        if not db_alias:
            raise HTTPException(status_code=404, detail="Mã tham chiếu không tồn tại")

        alias_norm = normalize_type(alias_update.alias)
        update_data = alias_update.model_dump(exclude_unset=True)
        update_data["alias_norm"] = alias_norm
        updated_alias = self.legal_org_alias_repo.update(db_alias, update_data)
        return updated_alias.to_dict()

    def delete_alias(self, alias_id: int):
        db_alias = self.legal_org_alias_repo.filter_by({"id": alias_id}, first=True)
        if not db_alias:
            raise HTTPException(status_code=404, detail="Mã tham chiếu không tồn tại")
        self.legal_org_alias_repo.delete(db_alias)
        return {"message": "Alias deleted successfully"}

    def load_alias_map(self):
        """
        Load tất cả alias active vào memory, sắp xếp priority + độ dài
        """
        aliases = self.legal_org_alias_repo.db.query(LegalOrgAliasDB).join(LegalOrgDB, LegalOrgDB.id == LegalOrgAliasDB.org_id).filter(LegalOrgAliasDB.is_active.is_(True), LegalOrgDB.is_active.is_(True)).order_by(func.length(LegalOrgAliasDB.alias_norm).desc()).all()

        # Lưu vào list [(alias_norm, org_id)]
        self._alias_map = [(a.alias_norm, a.org_id) for a in aliases]

    def get_org_name(self, org_id: int) -> str | None:
        if self._org_map is None:
            self.load_org_map()
        return self._org_map.get(org_id)

    def map_org(self, raw_text: str) -> int | None:
        if not raw_text:
            return None

        if self._alias_map is None:
            self.load_alias_map()

        norm_text = normalize_type(raw_text)

        for alias_norm, org_id in self._alias_map:
            if alias_norm in norm_text:
                return org_id

        return None

    def resolve_all_legaldoc(
        self,
        legal_header: "LegalDocSchema",
        references: list["LegalDocSchema"],
    ):
        # Tạo danh sách org cần map (chỉ các trường chưa có org_id)
        all_orgs = []
        if legal_header.org_id is None and legal_header.org:
            all_orgs.append(legal_header.org)
        for r in references:
            if r.org_id is None and r.org:
                all_orgs.append(r.org)

        # Build dict {norm_text: org_id}
        code_map = {org: self.map_org(org) for org in all_orgs}

        # Gán org_id nếu chưa có
        if legal_header.org_id is None and legal_header.org:
            legal_header.org_id = code_map.get(legal_header.org)

        for ref in references:
            if ref.org_id is None and ref.org:
                ref.org_id = code_map.get(ref.org)

        return legal_header, references

    def resolve_two_legal_doc(
        self,
        l1: LegalDocSchema,
        l2: LegalDocSchema,
    ) -> tuple[LegalDocSchema, LegalDocSchema]:

        org_texts = set()

        if l1.org_id is None and l1.org:
            org_texts.add(l1.org)

        if l2.org_id is None and l2.org:
            org_texts.add(l2.org)

        if not org_texts:
            return l1, l2  # không có gì cần resolve

        # normalize / map một lần
        org_id_map = {org: self.map_org(org) for org in org_texts}

        if l1.org_id is None and l1.org:
            l1.org_id = org_id_map.get(l1.org)

        if l2.org_id is None and l2.org:
            l2.org_id = org_id_map.get(l2.org)

        return l1, l2


def get_legal_org_service(
    type_repo: LegalORGRepository = Depends(get_legal_org_repo),
    alias_repo: LegalOrgAliasRepository = Depends(get_legal_org_alias_repo),
    legal_repo: LegalDocRepository = Depends(get_legal_repo),
):
    return LegalORGService(type_repo, alias_repo, legal_repo)
