import uuid
import unicodedata
from datetime import datetime
import re


def is_uuid(uid):
    """Kiểm tra xem chuỗi có phải dạng UUID hay không"""
    try:
        uuid_obj = uuid.UUID(uid)
        return True
    except (ValueError, TypeError):
        return False


def generate_id(id, type, date):
    if id and id.strip() != "":
        return id

    parts = []
    if type:
        type_code = "".join(c for c in unicodedata.normalize("NFD", type) if unicodedata.category(c) != "Mn")
        parts.append(type_code.upper())

    if date:
        try:
            date_code = date.strftime("%d%m%Y")
            parts.append(date_code)
        except:  # noqa: E722
            print("Lỗi khi trích date")

    id = "-".join(parts) if parts else str(uuid.uuid4())
    return id


def normalize_text(txt: str) -> str:
    if not txt:
        return ""
    # Remove special character
    txt = re.sub("­|​|﻿", "", txt)
    # Normalize vietnamese accents
    txt = re.sub(r"òa", "oà", txt)
    txt = re.sub(r"óa", "oá", txt)
    txt = re.sub(r"ỏa", "oả", txt)
    txt = re.sub(r"õa", "oã", txt)
    txt = re.sub(r"ọa", "oạ", txt)
    txt = re.sub(r"òe", "oè", txt)
    txt = re.sub(r"óe", "oé", txt)
    txt = re.sub(r"ỏe", "oẻ", txt)
    txt = re.sub(r"õe", "oẽ", txt)
    txt = re.sub(r"ọe", "oẹ", txt)
    txt = re.sub(r"ùy", "uỳ", txt)
    txt = re.sub(r"úy", "uý", txt)
    txt = re.sub(r"ủy", "uỷ", txt)
    txt = re.sub(r"ũy", "uỹ", txt)
    txt = re.sub(r"ụy", "uỵ", txt)
    txt = re.sub(r"Ủy", "Uỷ", txt)
    txt = re.sub(r"ỦY", "UỶ", txt)

    txt = re.sub(r"”", '"', txt)

    # Remove multi-space
    txt = re.sub(" +", " ", txt)
    return txt.strip()


def parse_doc_date(doc_date: str):
    if not doc_date:
        return None
    try:
        return datetime.strptime(doc_date, "%Y-%m-%d").date()
    except ValueError:
        return None


def normalize_type(text: str | None) -> str | None:
    if not text:
        return None

    text = text.strip().lower()
    text = text.replace("đ", "d")
    text = unicodedata.normalize("NFD", text)
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    text = re.sub(r"[^a-z0-9]+", "_", text)
    return text.upper()


# def capitalize_sentence(text: str | None) -> str | None:
#     if not text:
#         return None

#     text = text.strip().lower()
#     return text[:1].upper() + text[1:]
