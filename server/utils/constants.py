import re

LEGAL_UID_PATTERN = re.compile(
    r"^("
    r"\d{1,5}(?:/[A-ZÀ-Ỹ0-9\-]+)+(?:-\d{8})?"  # VD: 36/2025/QĐ-UBND-01082025, 378/QĐ-ĐHVH
    r"|\d{1,5}-[A-ZÀ-Ỹ]+(?:/[A-ZÀ-Ỹ0-9]+)*(?:-\d{8})?"
    r"|[A-ZÀ-Ỹ]+-\d{8}(?:-\d{8})?"  # VD: LUAT-23062014-23062014
    r")$",
    re.IGNORECASE,
)

LEGAL_ID_PATTERN = re.compile(
    r"^("
    r"\d{1,5}(?:/[A-ZÀ-Ỹ0-9\-]+)+"  # VD: 36/2025/QĐ-UBND, 378/QĐ-ĐHVH
    r"|[A-ZÀ-Ỹ]+-\d{8}"  # VD: LUAT-23062014
    r"|\d{1,5}-[A-ZÀ-Ỹ]+(?:/[A-ZÀ-Ỹ0-9]+)*"
    r")$",
    re.IGNORECASE,
)

LEGAL_ID_PATTERN_V2 = re.compile(
    r"^("
    r"\d{1,5}/\d{4}/[A-Za-z]+\d+"  # TH1: 72/2025/QH13
    r"|"
    r"\d{1,5}/\d{4}/[A-Za-z]+-[A-Za-z]+"  # TH2: 72/2025/QĐ-UBND
    r"|"
    r"\d{1,5}/[A-Za-z]+-[A-Za-z]+"  # TH3: 72/QĐ-UBND
    r"|"
    r"\d{1,5}-[A-Za-z]+/[A-Za-z]+"  # TH4: 72-TTr/ĐU
    r"|"
    r"[A-Z_]+-\d{8}"  # TH5: LUAT-20240101
    r")$"
)


FIX_ID_PATTERN = re.compile(r"[A-ZÀ-Ỹ]+-\d{8}")
