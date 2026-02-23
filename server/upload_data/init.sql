CREATE TABLE legal_org (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(255),
    name VARCHAR(255) NOT NULL,
    priority INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_legal_org_code
    ON legal_org(code);

INSERT INTO legal_org (code, name, priority, is_active) 
VALUES
-- Lãnh đạo Nhà nước & Quốc hội
('CT_NUOC', 'Chủ tịch nước', 1, TRUE),
('QUOC_HOI', 'Quốc hội', 1, TRUE),
('UB_TV_QUOC_HOI', 'Ủy ban Thường vụ Quốc hội', 2, TRUE),
-- Chính phủ & Văn phòng
('CHINH_PHU', 'Chính phủ', 1, TRUE),
('VIET_HAN', 'Trường Đại học Công nghệ thông tin và Truyền thông Việt - Hàn', 1, TRUE),
('DAI_HOC_DA_NANG', 'Đại học Đà Nẵng', 1, TRUE),
('UBND', 'Ủy ban nhân dân', 5, TRUE),
('BO_GD_DT', 'Bộ Giáo dục và Đào tạo', 10, TRUE),
('VAN_PHONG_CHINH_PHU', 'Văn phòng chính phủ', 2, TRUE);



CREATE TABLE legal_org_alias (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    org_id INTEGER NOT NULL,
    alias TEXT NOT NULL,                     -- tên con người đọc được
    alias_norm VARCHAR(256) NOT NULL,       -- normalize để máy match
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_org_alias_org
        FOREIGN KEY (org_id)
        REFERENCES legal_org(id)
        ON DELETE CASCADE
);


INSERT INTO legal_org_alias (org_id, alias, alias_norm, is_active)
VALUES
(5, 'Đại học Việt – Hàn', 'DAI_HOC_VIET_HAN', TRUE),
(5, 'Đại học Công nghệ Thông tin và Truyền thông Việt – Hàn', 'DAI_HOC_CONG_NGHE_THONG_TIN_VA_TRUYEN_THONG_VIET_HAN', TRUE),
(5, 'VKU', 'VKU', TRUE),
(5, 'Công nghệ Thông tin và Truyền thông Việt – Hàn', 'CONG_NGHE_THONG_TIN_VA_TRUYEN_THONG_VIET_HAN', TRUE),
(5, 'Trường Đại học CNTT & TT Việt Hàn', 'TRUONG_DAI_HOC_CNTT_TT_VIET_HAN', TRUE),
(5, 'Trường Việt - Hàn', 'TRUONG_VIET_HAN', TRUE),
(5, 'ĐH CNTT Việt – Hàn', 'DH_CNTT_VIET_HAN', TRUE),
(6, 'Đại học Đà Nẵng', 'DAI_HOC_DA_NANG', TRUE),
(6, 'ĐHDN', 'DHDN', TRUE),
(7, 'Ủy ban nhân dân', 'UY_BAN_NHAN_DAN', TRUE),
(7, 'UBND', 'UBND', TRUE),
(8, 'Bộ Giáo dục và Đào tạo', 'BO_GIAO_DUC_VA_DAO_TAO', TRUE),
(8, 'Bộ GD&ĐT', 'BO_GD_DT', TRUE),
(1, 'Chủ tịch nước', 'CHU_TICH_NUOC', TRUE),
(2, 'Quốc hội','QUOC_HOI', TRUE),
(3, 'Ủy ban Thường vụ Quốc hội','UY_BAN_THUONG_VU_QUOC_HOI', TRUE),
(4, 'Chính phủ','CHINH_PHU', TRUE),
(9, 'Văn phòng chính phủ','VAN_PHONG_CHINH_PHU', TRUE);


CREATE TABLE legal_type (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(56),
    name VARCHAR(56) NOT NULL,
    priority INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_legal_type_code
    ON legal_type(code);


INSERT INTO legal_type (code, name, priority)
VALUES
('HIEN_PHAP', 'Hiến pháp', 50),
('BO_LUAT', 'Bộ luật', 49),
('LENH', 'Lệnh', 48),
('LUAT', 'Luật', 47),
('PHAP_LENH', 'Pháp lệnh', 46),
('NGHI_DINH', 'Nghị định', 45),
('NGHI_QUYET', 'Nghị quyết', 44),
('QUYET_DINH', 'Quyết định', 43),
('THONG_TU', 'Thông tư', 42),
('THONG_TU_LIEN_TICH', 'Thông tư liên tịch', 41),
('CHI_THI', 'Chỉ thị', 40),
('CONG_VAN', 'Công văn', 39),
('THONG_BAO', 'Thông báo', 38),
('CONG_DIEN', 'Công điện', 37),
('HIEP_DINH', 'Hiệp định', 36),
('HIEP_UOC', 'Hiệp ước', 35),
('DIEU_UOC_QUOC_TE', 'Điều ước quốc tế', 34),
('CONG_UOC', 'Công ước', 33),
('QUY_CHE', 'Quy chế', 32),
('NGHI_DINH_THU', 'Nghị định thư', 31),
('QUY_DINH', 'Quy định', 30),
('HUONG_DAN', 'Hướng dẫn', 29),
('SAC_LENH', 'Sắc lệnh', 28),
('SAC_LUAT', 'Sắc luật', 27),
('DIEU_LE', 'Điều lệ', 26),
('THONG_TRI', 'Thông tri', 25),
('THOA_THUAN', 'Thoả thuận', 24),
('TUYEN_BO_CHUNG', 'Tuyên bố chung', 23),
('BIEN_BAN', 'Biên bản', 22),   
('CHUONG_TRINH', 'Chương trình', 21),
('THOA_UOC', 'Thoả ước', 20),
('NGHI_QUYET_LIEN_TICH', 'Nghị quyết liên tịch', 19),
('THU_TRAO_DOI', 'Thư trao đổi', 18),
('Y_DINH_THU', 'Ý định thư', 17),
('KE_HOACH', 'Kế hoạch', 16),
('THONG_CAO', 'Thông cáo', 15),
('BAO_CAO', 'Báo cáo', 14),
('KE_HOACH_LIEN_TICH', 'Kế hoạch liên tịch', 13),
('THONG_BAO_LIEN_TICH', 'Thông báo liên tịch', 12),
('TO_TRINH', 'Tờ trình', 11),
('DINH_CHINH', 'Đính chính', 10),
('BAN_GHI_NHO', 'Bản ghi nhớ', 9),
('SAO_LUC', 'Sao lục', 8),
('CHI_THI_LIEN_TICH', 'Chỉ thị liên tịch', 7),
('QUY_CHE_PHOI_HOP', 'Quy chế phối hợp', 6),
('VAN_BAN_HOP_NHAT', 'Văn bản hợp nhất', 5),
('QUY_TRINH', 'Quy trình', 4),
('KET_LUAN', 'Kết luận', 3),
('DE_AN', 'Đề án', 2),
('HIEN_CHUONG', 'Hiến chương', 1),
('HUONG_DAN_LIEN_NGANH', 'Hướng dẫn liên ngành', 0);    

CREATE TABLE legal_docs (
    uid VARCHAR(64) PRIMARY KEY,
    id VARCHAR(56) NOT NULL,
    type VARCHAR(56),
    type_id INTEGER,
    position VARCHAR(56),
    org VARCHAR(256),
    org_id INTEGER,
    name VARCHAR(1024),
    doc_date DATE,
    content TEXT,
    summary TEXT,
    status INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_legal_docs_type
        FOREIGN KEY (type_id)
        REFERENCES legal_type(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_legal_docs_org
        FOREIGN KEY (org_id)
        REFERENCES legal_org(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL    
);


CREATE INDEX idx_legal_docs_id
    ON legal_docs(id);

CREATE INDEX idx_legal_docs_type_id
    ON legal_docs(type_id);

CREATE INDEX idx_legal_docs_doc_date
    ON legal_docs(doc_date);    

CREATE INDEX idx_legal_docs_doc_status
    ON legal_docs(status);        

CREATE INDEX idx_legal_docs_name_gin
ON legal_docs
USING GIN (to_tsvector('simple', name));

CREATE INDEX idx_legal_docs_summary_gin
ON legal_docs
USING GIN (to_tsvector('simple', summary));

CREATE INDEX idx_legal_docs_org_gin
ON legal_docs
USING GIN (to_tsvector('simple', org));


-- Tạo trigger function để tự động cập nhật updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.updated_at = NOW();
   RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Tạo trigger
CREATE TRIGGER trg_update_legal_docs
BEFORE UPDATE ON legal_docs
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();
