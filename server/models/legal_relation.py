from pydantic import BaseModel
from utils.constants import LEGAL_ID_PATTERN, LEGAL_UID_PATTERN


class LegalRelation(BaseModel):
    head: str | None = None
    tail: str | None = None
    type: str | None = None

    def verify(self) -> str | None:
        # HEAD
        if self.head is not None:
            head = self.head.strip()
            if not head:
                return "Mã quan hệ đầu không được để trống"
            if not LEGAL_UID_PATTERN.match(head):
                return f"Mã {self.head} quan hệ đầu không đúng."

        # TAIL
        if self.tail is not None:
            tail = self.tail.strip()
            if not tail:
                return "Mã quan hệ sau không được để trống"
            if not LEGAL_UID_PATTERN.match(tail):
                return f"Mã {self.tail} quan hệ sau không đúng"

        # TYPE
        if not self.type or not self.type.strip():
            return "Thiếu thông tin quan hệ"

        return None

    @classmethod
    def from_dict(cls, data: dict) -> "LegalRelation":
        return cls(
            head=data.get("head"),
            tail=data.get("tail"),
            type=data.get("type"),
        )

    def to_string(self):
        return f"[Head] {self.head}; [Tail] {self.tail}; [Type] {self.type}"
