// export const API_BASE_URL = "http://26.167.213.149:8001"; 
// export const API_OCR_URL = "http://26.167.213.149:8000";

// export const API_BASE_URL = "http://localhost:8081"; 
// export const API_OCR_URL = "http://localhost:8000";

export const API_BASE_URL = window._env_?.VITE_BASE_URL;
export const API_OCR_URL = window._env_?.VITE_OCR_URL;

export const DOC_TYPES = ["QUYẾT ĐỊNH", "NGHỊ QUYẾT", "THÔNG TƯ", "LUẬT", "NGHỊ ĐỊNH"];
export const ORGS = ["Chính phủ", "Quốc hội", "Bộ Tài Chính"];