
import { API_BASE_URL } from '../utils/constants';
import { API_OCR_URL } from '../utils/constants';


export const searchLegalDocs = async (params) => {
  const url = new URL(`${API_BASE_URL}/api/legal-docs/search`);
  if (params.query) url.searchParams.append("query", params.query);
  
  // search_type: 0 (Semantic), 1 (Tên), 2 (Tóm tắt), 3 (Số hiệu)...
  url.searchParams.append("search_type", params.searchType || 0);

  if (params.limit) {
      const limit = Number(params.limit);
      url.searchParams.append("top_k", limit);
      url.searchParams.append("top_k_final", limit);
  }

  // Các bộ lọc nâng cao
  if (params.dateFrom) url.searchParams.append("from_date", params.dateFrom);
  if (params.dateTo) url.searchParams.append("to_date", params.dateTo);
  if (params.type && params.type !== 'Tất cả') url.searchParams.append("type", params.type);
  url.searchParams.append("status", 0);
  if (params.org) url.searchParams.append("org", params.org);

  if (params.status !== undefined && params.status !== null) {
      url.searchParams.append("status", params.status);
  } else {
      url.searchParams.append("status", 0);
  }
  
  // Sort & Rerank
  const shouldRerank = params.isReranking !== undefined ? params.isReranking : (params.searchType === 0);
  url.searchParams.append("is_reraking", shouldRerank);
  
  url.searchParams.append("sort_by", params.sortBy || "doc_date");
  url.searchParams.append("sort_order", params.sortOrder || "desc");

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || "Lỗi khi tìm kiếm văn bản");
  }

  return await response.json();
};

export const getDocRelations = async (docId) => {
  const encodedId = encodeURIComponent(docId);
  const response = await fetch(`${API_BASE_URL}/api/legal-docs/details?doc_id=${encodedId}`);
  return await response.json();
};

export const getDocContent = async (docId) => {
  const encodedId = encodeURIComponent(docId);
  const response = await fetch(`${API_BASE_URL}/api/legal-docs/content?doc_id=${encodedId}`);
  if (!response.ok) throw new Error("Không tìm thấy nội dung");
  return await response.json();
};

export const getSingleLegal = async (uid) => {
  if (!uid || typeof uid !== 'string') return null;
  const response = await fetch(`${API_BASE_URL}/api/legal-docs?uid=${uid}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    console.error(`Không tìm thấy văn bản: ${uid}`);
    return null; 
  }
  return await response.json();
};

export const uploadDocuments = async (files) => {
  return new Promise((resolve) => {
    setTimeout(() => {
        resolve({ success: true, message: "Đã tải lên thành công!" });
    }, 2000);
  });
};

export const extractDocument = async (files, pageRange = "", isExtractLegal = true, forceExtract = false) => {
  const url = `${API_OCR_URL}/api/extract-batch`;
  
  const queryParams = new URLSearchParams();
  queryParams.append("page_scans", pageRange || "");
  queryParams.append("is_extract_legal", isExtractLegal.toString()); 
  queryParams.append("force_extract", forceExtract.toString());

  const formData = new FormData();
  if (Array.isArray(files)) {
    files.forEach((file) => {
      formData.append('files', file);
    });
  } else {
    formData.append('files', files);
  }

  const response = await fetch(`${url}?${queryParams.toString()}`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const detail = errorData.detail;
    const errorMessage = typeof detail === 'object' 
      ? JSON.stringify(detail, null, 2) 
      : (detail || `Lỗi server (${response.status})`);
    throw new Error(errorMessage);
  }

  return await response.json();
};

export const addLegalDoc = async (payload) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-docs/upload-multiple`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || "Lỗi khi lưu dữ liệu");
  }

  return await response.json();
};

export const getRecommendations = async (payload, topK = 20, topKFinal = 10, isReranking = true) => {
  const url = new URL(`${API_BASE_URL}/api/legal-docs/recommend`);

  // 2. Thêm các tham số vào URL (Query Params)
  url.searchParams.append("top_k", topK);
  url.searchParams.append("top_k_final", topKFinal);
  url.searchParams.append("is_reranking", isReranking);

  try {
    // 3. Gọi fetch với url.toString()
    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload) 
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Error fetching recommendations:", error);
    throw error;
  }
};

export const updateLegalDoc = async (oldDoc, newDoc) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-docs/update-single-legal`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      old_doc: oldDoc,
      new_doc: newDoc
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || "Lỗi khi cập nhật văn bản");
  }

  return await response.json();
};

// Legal Type Service
export const getAllLegalTypes = async () => {
  const response = await fetch(`${API_BASE_URL}/api/legal-types/get-all`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    throw new Error("Lỗi khi lấy danh sách loại văn bản");
  }
  return await response.json();
};

export const addLegalType = async (data) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-types/add`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || "Lỗi khi thêm loại văn bản");
  }
  return await response.json();
};

export const updateLegalType = async (data, type_id) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-types/update/${type_id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || "Lỗi khi cập nhật loại văn bản");
  }
  return await response.json();
};

export const deleteLegalType = async (type_id) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-types/delete/${type_id}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error("Lỗi xóa loại văn bản");
  return await response.json();
};

// Legal Org Service
export const getAllLegalOrgs = async () => {
  const response = await fetch(`${API_BASE_URL}/api/legal-orgs/`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error("Lỗi lấy danh sách cơ quan");
  return await response.json();
};

export const createLegalOrg = async (data) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-orgs/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Lỗi thêm cơ quan");
  return await response.json();
};

export const updateLegalOrg = async (orgId, data) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-orgs/${orgId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Lỗi cập nhật cơ quan");
  return await response.json();
};

export const deleteLegalOrg = async (orgId) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-orgs/${orgId}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error("Lỗi xóa cơ quan");
  return await response.json();
};

// Alias Service
export const createAlias = async (orgId, aliasName) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-orgs/aliases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ org_id: orgId, alias: aliasName, is_active: true }),
  });
  if (!response.ok) throw new Error("Lỗi thêm tên gọi khác");
  return await response.json();
};

export const updateAlias = async (id, payload) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-orgs/aliases-update`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    let errorMessage = "Lỗi cập nhật tên gọi khác";
    if (errorData.detail) {
        if (Array.isArray(errorData.detail)) {
            errorMessage = `Lỗi: ${errorData.detail[0].msg}`;
        } else {
            errorMessage = errorData.detail;
        }
    }
    throw new Error(errorMessage);
  }
  return await response.json();
};

export const deleteAlias = async (aliasId) => {
  const response = await fetch(`${API_BASE_URL}/api/legal-orgs/aliases/${aliasId}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error("Lỗi xóa tên gọi khác");
  return await response.json();
};

export const generateSummary = async (fileName, content) => {
  const url = `${API_OCR_URL}/api/content-summary`;
  
  // Định dạng application/x-www-form-urlencoded
  const params = new URLSearchParams();
  params.append('file_name', fileName || "unknown.pdf");
  // Đảm bảo content là string
  const contentStr = typeof content === 'string' ? content : JSON.stringify(content);
  params.append('content', contentStr);
  params.append('force_summarization', 'true');

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || "Lỗi khi tạo tóm tắt");
  }

  return await response.json();
};
