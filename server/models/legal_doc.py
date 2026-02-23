from sqlalchemy import Column, String, Text
from core.db import Base
from pydantic import BaseModel, computed_field
from typing import Optional
from sqlalchemy import Column, Date, inspect, Integer, ForeignKey, TIMESTAMP
from datetime import date, datetime
from utils.hepler import is_uuid
from utils.constants import LEGAL_UID_PATTERN, LEGAL_ID_PATTERN, FIX_ID_PATTERN
import uuid
import re
from sqlalchemy.sql import func


class LegalDocDB(Base):
    __tablename__ = "legal_docs"

    uid = Column("uid", String, primary_key=True, index=True)
    id = Column("id", String, index=True, nullable=False)
    type = Column("type", String, nullable=True)
    type_id = Column(Integer, ForeignKey("legal_type.id"), nullable=True)
    position = Column("position", String, nullable=True)
    org = Column("org", String, nullable=True)
    org_id = Column("org_id", ForeignKey("legal_org.id"), nullable=True)
    name = Column("name", String, nullable=True)
    doc_date = Column("doc_date", Date, nullable=True)
    content = Column("content", Text, nullable=True)
    summary = Column("summary", Text, nullable=True)
    status = Column("status", Integer, nullable=True)  # 0 là đang hoạt động, 1 là ko hoạt động nữa

    created_at = Column(TIMESTAMP, server_default=func.now(), nullable=False)
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now(), nullable=False)

    @classmethod
    def from_dict(cls, data: dict) -> "LegalDocDB":
        return cls(**data)

    def to_dict(self):
        return {
            "uid": self.uid,
            "id": self.id,
            "type": self.type,
            "type_id": self.type_id,
            "position": self.position,
            "org": self.org,
            "org_id": self.org_id,
            "name": self.name,
            "doc_date": self.doc_date,
            "content": self.content,
            "status": self.status,
        }

    def to_dict_all(self):
        return {
            "uid": self.uid,
            "id": self.id,
            "type": self.type,
            "type_id": self.type_id,
            "position": self.position,
            "org": self.org,
            "org_id": self.org_id,
            "name": self.name,
            "doc_date": self.doc_date,
            "content": self.content,
            "summary": self.summary,
            "status": self.status,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }

    def to_string(self) -> str:
        parts = []
        if self.type == "Luật":
            parts.append(self.type)
            if self.name:
                parts.append("Luật " + self.name)
            if not FIX_ID_PATTERN.match(self.id):
                parts.append(f"số {self.id}")
            if self.doc_date:
                parts.append(f"ngày {self.doc_date.strftime('%d/%m/%Y')}")
        else:
            if self.type:
                parts.append(self.type)
            if self.id:
                parts.append(f"số {self.id}")
            if self.doc_date:
                parts.append(f"ngày {self.doc_date.strftime('%d/%m/%Y')}")
            if self.org:
                parts.append(f"của {self.org}")
            if self.name:
                parts.append(self.name)

        return " ".join(parts)

    def to_string_id(self):
        return f" số {self.id}" if not FIX_ID_PATTERN.match(self.id) else ""

    def to_string_date(self):
        return f" ngày {self.doc_date.strftime('%d/%m/%Y')}" if not self.doc_date else ""

    def to_string_position_org(self):
        if not self.org:
            return ""
        if self.position and self.org:
            return f" của {self.position} {self.org}"
        return f" của {self.org}"

    def generate_uid(self) -> str:
        """
        Tạo UID dựa trên id và doc_date. Nếu không có, dùng UUID4 ngẫu nhiên.
        Định dạng date: ddmmyyyy
        """
        parts = []

        # Thêm id nếu có
        if self.id:
            parts.append(str(self.id))

        # Thêm doc_date nếu hợp lệ
        if isinstance(self.doc_date, date):
            parts.append(self.doc_date.strftime("%Y%m%d"))

        # Nếu có ít nhất một phần, ghép bằng dấu '-'
        if parts:
            return "-".join(parts)

        # Nếu không, trả về UUID ngẫu nhiên
        return str(uuid.uuid4())


class LegalDocSchema(BaseModel):
    uid: str
    id: str
    type: str | None = None
    type_id: int | None = None
    position: str | None = None
    org: str | None = None
    org_id: int | None = None
    name: str | None = None
    doc_date: date | None = None
    content: str | None = None
    summary: str | None = None
    status: int = 0

    model_config = {"from_attributes": True}  # thay cho orm_mode

    @classmethod
    def from_dict(cls, data: dict | None = None) -> "LegalDocSchema":
        # data = data.copy()

        # if "type" in data and data["type"]:
        #     data["type"] = capitalize_sentence(data["type"])
        return cls(**data)

    def to_dict(self):
        return {
            "uid": self.uid,
            "id": self.id,
            "type": self.type,
            "type_id": self.type_id,
            "position": self.position,
            "org": self.org,
            "org_id": self.org_id,
            "name": self.name,
            "doc_date": self.doc_date,
            "content": self.content,
            "status": self.status,
        }

    def to_string(self) -> str:
        parts = []
        if self.type == "Luật":
            parts.append(self.type)
            if self.name:
                parts.append("Luật " + self.name)
            if not FIX_ID_PATTERN.match(self.id):
                parts.append(f"số {self.id}")
            if self.doc_date:
                parts.append(f"ngày {self.doc_date.strftime('%d/%m/%Y')}")
        else:
            if self.type:
                parts.append(self.type)
            if self.id:
                parts.append(f"số {self.id}")
            if self.doc_date:
                parts.append(f"ngày {self.doc_date.strftime('%d/%m/%Y')}")
            if self.org:
                parts.append(f"của {self.org}")
            if self.name:
                parts.append(self.name)

        return " ".join(parts)

    def verify(self):
        # UID
        if self.uid is not None:
            uid = self.uid.strip()
            if not uid:
                return "Uid không được để trống"
            if not (is_uuid(uid) or LEGAL_UID_PATTERN.match(uid)):
                return f"Uid {self.uid} không hợp lệ"

        # ID
        if self.id is not None:
            id_ = self.id.strip()
            if not id_:
                return "Id không được để trống"
            if not LEGAL_ID_PATTERN.match(id_):
                return f"Id {self.id} không hợp lệ"

        # TYPE
        if not self.type or not self.type.strip() or not self.type_id or self.type_id == 0:
            return "Loại văn bản không được để trống hoặc có trong cơ sở dữ liệu"

        # NAME
        if not self.name or not self.name.strip():
            return "Tên văn bản không được để trống"

        if self.org_id == 0:
            return "Mã tổ chức không hợp lệ"

        return None

    def generate_uid(self):
        parts = []
        if self.id:
            parts.append(self.id)
        if self.doc_date:
            try:
                date_code = self.doc_date.strftime("%Y%m%d")
                parts.append(date_code)
            except:  # noqa: E722
                print("Lỗi khi trích date")

        if parts:
            return "-".join(parts)

        return str(uuid.uuid4())

    def normalize_date(self):
        if not self.doc_date:
            return None

        # Regex tổng hợp: \s* = có hoặc không có khoảng trắng
        match = re.match(r"ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})", self.doc_date.replace(" ", ""))
        if match:
            day, month, year = match.groups()
            return f"{int(day):02d}/{int(month):02d}/{year}"

        # Kiểm tra dạng "ngày dd/mm/yyyy" hoặc "dd/mm/yyyy"
        match2 = re.match(r"(?:ngày\s*)?(\d{1,2})/(\d{1,2})/(\d{4})", self.doc_date)
        if match2:
            day, month, year = match2.groups()
            return f"{int(day):02d}/{int(month):02d}/{year}"

        # Không parse được
        return None
