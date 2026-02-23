import React, { useState, useRef, useEffect } from 'react';
import { UploadCloud, FileType, Trash2, Loader, Upload, 
    FileText, ArrowRight, CheckCircle, AlertCircle, Calendar, Building, 
    Hash, Edit3, GitCommit, X, Check, Plus, Lock, Settings, User, FileJson, 
    Menu, Code, Copy, FileSearch, FileQuestion, ArrowDown, ChevronDown, 
    LayoutGrid, Sparkles } from 'lucide-react';
import { extractDocument, addLegalDoc, getAllLegalTypes, 
    getAllLegalOrgs, generateSummary } from '../services/api';

// --- CONSTANTS & HELPERS ---
const LEGAL_ID_REGEX = /^(\d{1,5}(?:\/[A-ZÀ-Ỹ0-9\-]+)+|[A-ZÀ-Ỹ]+-\d{8}|\d{1,5}-[A-ZÀ-Ỹ]+(?:\/[A-ZÀ-Ỹ0-9]+)*)$/i;

const RELATION_TYPES = [
    { value: "CAN_CU", label: "CĂN CỨ" },
    { value: "SUA_DOI", label: "SỬA ĐỔI" },
    { value: "BO_SUNG", label: "BỔ SUNG" },
    { value: "THAY_THE", label: "THAY THẾ" },
    { value: "BAI_BO", label: "BÃI BỎ" },
    { value: "HUONG_DAN", label: "HƯỚNG DẪN" },
    { value: "KEM_THEO", label: "KÈM THEO" },
    { value: "LIEN_QUAN", label: "LIÊN QUAN" },
];

const generateAutoUid = (id, dateStr) => {
    if (!id) return "";
    let suffix = "";
    if (dateStr) {
        suffix = "-" + dateStr.replaceAll("-", "");
    }
    return `${id}${suffix}`; 
};

const parseContent = (contentData) => {
    if (!contentData) return "";
    if (typeof contentData === 'string') return contentData;
    if (typeof contentData === 'object') {
        try { return Object.values(contentData).join('\n\n--- HẾT TRANG ---\n\n'); } catch (e) { return ""; }
    }
    return "";
};

const transformData = (rawData, fileNameFallback, dbTypes = [], dbOrgs = []) => {
    const findIdByName = (list, name) => {
        if (!name || typeof name !== 'string' || name.trim() === '') return null;
        
        const found = list.find(item => item.name.toLowerCase().trim() === name.toLowerCase().trim());
        return found ? found.id : null; 
    };

    const formatDoc = (doc) => ({
        uid: doc.uid || "",
        id: doc.id || "",
        type: doc.type || "",
        type_id: findIdByName(dbTypes, doc.type),
        position: doc.position || "",
        org: doc.org || "",
        org_id: findIdByName(dbOrgs, doc.org),
        name: doc.name || "",
        doc_date: (doc.doc_date && doc.doc_date.trim() !== "") ? doc.doc_date : null, 
        content: doc.content || "",
        summary: doc.summary || "",
        status: 0
    });

    return {
        file_name: rawData.file_name || fileNameFallback || "manual_input.pdf",
        main_legal: formatDoc(rawData.main_legal || {}),
        legal: (rawData.legals || []).map(item => formatDoc(item)),
        relations: (rawData.relations || []).map(rel => ({
            head: rel.head || "",
            tail: rel.tail || "",
            type: rel.type || ""
        }))
    };
};

const EMPTY_TEMPLATE = {
    status: 'success',
    fileName: 'Nhập liệu thủ công',
    fileObject: null, 
    data: {
        main_legal: { uid: '', id: '', type: '', doc_date: '', org: '', name: '', position: '', content: '', summary: '' },
        legals: [],
        relations: []
    }
};

const formatMarkdownToHtml = (text) => {
    if (!text) return "";
    let html = text
        .replace(/\n/g, '<br/>')
        .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
        .replace(/### (.*?)<br\/>/g, '<h4 class="font-bold text-blue-700 mt-2 mb-1 uppercase text-xs">$1</h4>')
        .replace(/- (.*?)<br\/>/g, '<div class="ml-2 pl-2 border-l-2 border-gray-200 mb-1">$1</div>');
    return html;
};

const SingleSelectCombobox = ({ label, icon: Icon, options, value, onChange, placeholder, className, error, inputClassName }) => {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) setIsOpen(false);
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const filteredOptions = (options || []).filter(opt => 
        !value || (opt.name || "").toLowerCase().includes((value || "").toLowerCase())
    );

    const handleSelect = (selectedValue) => {
        onChange(selectedValue);
        setIsOpen(false);
    };

    

    return (
        <div className={`relative ${className || 'w-full'}`} ref={wrapperRef}>
            {label && <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">{label}</label>}
            <div className="relative">
                <input 
                    type="text" 
                    className={`w-full pl-8 pr-6 rounded text-xs font-bold outline-none transition-all placeholder-gray-400 
                    ${inputClassName || 'py-1.5'} 
                    ${error 
                        ? 'bg-red-50 border border-red-300 text-red-700 focus:border-red-500 placeholder-red-300' 
                        : 'bg-white border border-gray-300 text-slate-700 focus:border-blue-500'
                    }`}
                    placeholder={placeholder}
                    value={value || ''}
                    onChange={(e) => { onChange(e.target.value); setIsOpen(true); }}
                    onClick={() => setIsOpen(true)}
                />
                <div className="absolute left-2 top-2 text-gray-400 pointer-events-none">{Icon && <Icon size={12} />}</div>
                <div className="absolute right-2 top-2 text-gray-400 cursor-pointer hover:text-blue-600" onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }}>
                    <ChevronDown size={12} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`}/>
                </div>
            </div>
            {isOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded shadow-xl z-50 animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-48 overflow-hidden">
                    <div className="overflow-y-auto p-1 custom-scrollbar">
                        {filteredOptions.length > 0 ? (
                            filteredOptions.map((opt, i) => (
                                <div key={i} onClick={() => handleSelect(opt.name)} className={`flex items-center gap-2 p-2 rounded cursor-pointer transition-colors text-xs ${value === opt.name ? 'bg-blue-50 text-blue-700 font-bold' : 'hover:bg-gray-50 text-gray-700'}`}>
                                    {value === opt.name && <Check size={12} />}<span className={value === opt.name ? '' : 'pl-4'}>{opt.name}</span>
                                </div>
                            ))
                        ) : (
                            <div className="p-2 text-center text-[10px] text-gray-400">Không tìm thấy kết quả</div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default function UploadPage() {
  const [uploadMode, setUploadMode] = useState('ocr'); 
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [extractedResults, setExtractedResults] = useState([]); 
  
  const [pageRange, setPageRange] = useState(""); 
  const [isExtractLegal, setIsExtractLegal] = useState(true);
  const [forceExtract, setForceExtract] = useState(false);

  const [dbTypes, setDbTypes] = useState([]);
  const [dbOrgs, setDbOrgs] = useState([]);

  const fileInputRef = useRef(null);

  useEffect(() => {
      if (uploadMode === 'manual' && extractedResults.length === 0) {
          handleAddManual();
      }
      getAllLegalTypes().then(res => { if(res.success) setDbTypes(res.data || []); }).catch(console.error);
      getAllLegalOrgs().then(res => { if(res.success) setDbOrgs(res.data || []); }).catch(console.error);
  }, [uploadMode]);

  // --- LOGIC ---
  const handleDrag = (e) => { e.preventDefault(); e.stopPropagation(); if (e.type === "dragenter" || e.type === "dragover") setDragActive(true); else if (e.type === "dragleave") setDragActive(false); };
  const handleDrop = (e) => { e.preventDefault(); e.stopPropagation(); setDragActive(false); if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFiles(e.dataTransfer.files); };
  const handleChange = (e) => { e.preventDefault(); if (e.target.files && e.target.files[0]) handleFiles(e.target.files); };
  const handleFiles = (files) => { const validTypes = ["application/pdf", "image/png", "image/jpeg", "image/jpg", "text/plain"]; const newFiles = Array.from(files).filter(file => { if (validTypes.includes(file.type)) return true; alert(`File "${file.name}" không hợp lệ.`); return false; }); setSelectedFiles(prev => [...prev, ...newFiles]); };
  const removeFile = (index) => { const newFiles = [...selectedFiles]; newFiles.splice(index, 1); setSelectedFiles(newFiles); };

  const confirmExtraction = async () => {
    if (selectedFiles.length === 0) return;
    setIsProcessing(true); setExtractedResults([]);
    try {
        const res = await extractDocument(selectedFiles, pageRange, isExtractLegal, forceExtract);
        if (res && res.data && Array.isArray(res.data)) {
            const batchResults = res.data.map(item => {
                const originalFile = selectedFiles.find(f => f.name === item.file_name);
                if (item.status === 'success') {
                    const processedData = { ...item.data, main_legal: { ...(item.data.main_legal || {}), content: parseContent(item.data.content) } };
                    return { status: 'success', fileName: item.file_name, fileObject: originalFile, data: processedData, isExtractRequested: isExtractLegal };
                } else { return { status: 'error', fileName: item.file_name, fileObject: originalFile, error: item.error || "Lỗi xử lý từ server" }; }
            });
            setExtractedResults(prev => [...prev, ...batchResults]);
        } else {
            if(res && res.data && !Array.isArray(res.data) && res.status !== 'error'){
                 const processedData = { ...res.data, main_legal: { ...(res.data.main_legal || {}), content: parseContent(res.data.content) } };
                 setExtractedResults([{ status: 'success', fileName: selectedFiles[0]?.name, fileObject: selectedFiles[0], data: processedData, isExtractRequested: isExtractLegal }]);
            } else { alert("Phản hồi server không đúng định dạng mong đợi."); }
        }
        setSelectedFiles([]); setPageRange(""); 
    } catch (err) { console.error("Lỗi hệ thống:", err); alert("Có lỗi xảy ra: " + (err.message || err)); } finally { setIsProcessing(false); }
  };

  const handleAddManual = () => { const newManual = JSON.parse(JSON.stringify(EMPTY_TEMPLATE)); newManual.data.main_legal.uid = `MANUAL_${Date.now()}`; setExtractedResults(prev => [...prev, newManual]); };
  const handleUpdateMainField = (fileIndex, fieldKey, newValue) => {
    setExtractedResults(prev => {
        const newResults = [...prev];
        const currentFile = { ...newResults[fileIndex] };
        const currentData = { ...currentFile.data };
        const mainDoc = { ...currentData.main_legal } || {};
        
        const oldUid = mainDoc.uid; 

        mainDoc[fieldKey] = newValue;

        if (fieldKey === 'id' || fieldKey === 'doc_date') {
            const currentId = fieldKey === 'id' ? newValue : mainDoc.id;
            const currentDate = fieldKey === 'doc_date' ? newValue : mainDoc.doc_date;
            mainDoc.uid = generateAutoUid(currentId, currentDate);
        }
        
        const newUid = mainDoc.uid;

        if (oldUid && newUid && oldUid !== newUid && currentData.relations) {
             currentData.relations = currentData.relations.map(rel => ({
                 ...rel,
                 head: rel.head === oldUid ? newUid : rel.head,
                 tail: rel.tail === oldUid ? newUid : rel.tail
             }));
        }

        currentData.main_legal = mainDoc;
        currentFile.data = currentData;
        newResults[fileIndex] = currentFile;
        return newResults;
    });
  };
 const handleUpdateLegalItem = (fileIndex, legalIndex, fieldKey, newValue) => {
    setExtractedResults(prev => {
        const newResults = [...prev];
        const currentFile = { ...newResults[fileIndex] };
        const currentData = { ...currentFile.data };
        
        if (currentData.legals && currentData.legals[legalIndex]) {
            currentData.legals[legalIndex] = {
                ...currentData.legals[legalIndex],
                [fieldKey]: newValue
            };
        }
        
        currentFile.data = currentData;
        newResults[fileIndex] = currentFile;
        return newResults;
    });
  };
  const processDataBeforeSubmit = (data) => {
    const uidMap = {};
    
    // 1. Duyệt qua danh sách Legal để sinh UID chuẩn
    const newLegals = (data.legals || []).map(doc => {
        const newDoc = { ...doc };
        if (newDoc.id && newDoc.id.trim() !== "" && newDoc.doc_date) {
            const realUid = generateAutoUid(newDoc.id, newDoc.doc_date);
            
            if (realUid !== newDoc.uid) {
                uidMap[newDoc.uid] = realUid;
                newDoc.uid = realUid;
            }
        }
        return newDoc;
    });

    // 2. Cập nhật lại Relations dựa trên uidMap
    const newRelations = (data.relations || []).map(rel => ({
        ...rel,
        head: uidMap[rel.head] || rel.head,
        tail: uidMap[rel.tail] || rel.tail
    }));

    return {
        ...data,
        legals: newLegals,
        relations: newRelations
    };
};
  const handleUpdateRelationByIndex = (fileIndex, relIndex, field, newValue) => { setExtractedResults(prev => { const newResults = [...prev]; const currentFile = { ...newResults[fileIndex] }; const currentData = { ...currentFile.data }; if (currentData.relations && currentData.relations[relIndex]) { currentData.relations[relIndex] = { ...currentData.relations[relIndex], [field]: newValue }; } currentFile.data = currentData; newResults[fileIndex] = currentFile; return newResults; }); };
  const handleAddRelation = (fileIndex, mode) => {
    setExtractedResults(prev => {
        const newResults = [...prev];
        const currentFile = { ...newResults[fileIndex] };
        const currentData = { ...currentFile.data };
        const currentLegals = currentData.legals ? [...currentData.legals] : [];
        const currentRelations = currentData.relations ? [...currentData.relations] : [];
        const createEmptyNode = () => ({ uid: `REF_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`, id: '', type: '', doc_date: '', position: '', org: '', name: '' });
        const mainUid = currentData.main_legal?.uid || "";
        if (mode === 'MAIN_TO_TAIL') { const newNode = createEmptyNode(); currentLegals.push(newNode); currentRelations.push({ head: mainUid, tail: newNode.uid, type: "CAN_CU" }); } 
        else if (mode === 'HEAD_TO_MAIN') { const newNode = createEmptyNode(); currentLegals.push(newNode); currentRelations.push({ head: newNode.uid, tail: mainUid, type: "HUONG_DAN" }); } 
        else if (mode === 'TWO_WAY') { const nodeA = createEmptyNode(); const nodeB = { ...createEmptyNode(), uid: `REF_${Date.now() + 1}_${Math.random().toString(36).substr(2, 5)}` }; currentLegals.push(nodeA, nodeB); currentRelations.push({ head: nodeA.uid, tail: nodeB.uid, type: "LIEN_QUAN" }); }
        currentData.legals = currentLegals; currentData.relations = currentRelations; currentFile.data = currentData; newResults[fileIndex] = currentFile; return newResults;
    });
  };
  const handleRemoveLegal = (fileIndex, relIndex) => { if (!window.confirm("Xoá quan hệ này?")) return; setExtractedResults(prev => { const newResults = [...prev]; const currentFile = { ...newResults[fileIndex] }; const currentData = { ...currentFile.data }; if (currentData.relations) { const newRelations = [...currentData.relations]; newRelations.splice(relIndex, 1); currentData.relations = newRelations; } currentFile.data = currentData; newResults[fileIndex] = currentFile; return newResults; }); };

  const handleUploadResult = async (index) => { 
      const resItem = extractedResults[index]; 
      const dataToUpload = resItem.data; 
      const mainDoc = dataToUpload.main_legal || {};
      const errors = [];

      if (!mainDoc.name || mainDoc.name.trim() === '') errors.push("Tên văn bản");
      if (!mainDoc.type) errors.push("Loại văn bản");
      if (!mainDoc.id || !LEGAL_ID_REGEX.test(mainDoc.id)) errors.push("Số hiệu (sai định dạng hoặc trống)");
      if (errors.length > 0) {
          alert(`Vui lòng bổ sung các thông tin bắt buộc:\n- ${errors.join('\n- ')}`);
          return;
      }
      try { 
          const payload = transformData(dataToUpload, resItem.fileName, dbTypes, dbOrgs); 
          const res = await addLegalDoc(payload); 
          alert(`Thành công!\n${res.message || 'Đã lưu.'}`); 
          setExtractedResults(prev => prev.filter((_, i) => i !== index)); 
      } catch (error) { console.error(error); alert("Lỗi lưu: " + error.message); } 
  };

  const handleUploadAll = async () => {
    if (extractedResults.length === 0) return;

    // 1. Validate dữ liệu client-side 
    for (let i = 0; i < extractedResults.length; i++) {
        const item = extractedResults[i];
        const mainDoc = item.data?.main_legal || {};
        const errors = [];
        if (!mainDoc.name || mainDoc.name.trim() === '') errors.push("Tên văn bản");
        if (!mainDoc.type) errors.push("Loại văn bản");
        if (!mainDoc.id || !LEGAL_ID_REGEX.test(mainDoc.id)) errors.push("Số hiệu");

        if (errors.length > 0) {
            return alert(`Lỗi file số ${i + 1} (${item.fileName}):\nThiếu: ${errors.join(', ')}.\nVui lòng bổ sung trước khi lưu tất cả.`);
        }
    }

    if (!window.confirm(`Xác nhận cập nhật ${extractedResults.length} văn bản vào hệ thống?`)) return;

    setIsProcessing(true);
    
    try {
        // 2. Gom dữ liệu (giữ nguyên)
        const payloadList = extractedResults.map(item => {
            const processedData = processDataBeforeSubmit(item.data);
            const syncedData = syncLegalsWithRelations(processedData);
            return transformData(syncedData, item.fileName, dbTypes, dbOrgs)
    });
        console.log("Dữ liệu gửi xuống Backend:", JSON.stringify(payloadList, null, 2));

        // 3. Gọi API
        const res = await addLegalDoc(payloadList);

        //4. Xử lý kết quả
        if (res && res.data && Array.isArray(res.data)) {
            const results = res.data;
            const failedItems = results.filter(r => r.status === 'failed');
            const successItems = results.filter(r => r.status === 'success');

            if (failedItems.length > 0) {
                // === CÓ FILE LỖI ===
                let msg = `Hoàn tất với cảnh báo!\n`;
                msg += `- Thành công: ${successItems.length} file\n`;
                msg += `- Thất bại: ${failedItems.length} file\n`;
                msg += `-----------------------------------\n`;
                
                failedItems.forEach(item => {
                    const errDetail = Array.isArray(item.error) 
                        ? item.error.join('\n   + ') 
                        : item.error;
                    msg += `File: ${item.file_name}\n   Lỗi:\n   + ${errDetail}\n\n`;
                });
                
                alert(msg);

                const failedNames = failedItems.map(f => f.file_name);
                setExtractedResults(prev => prev.filter(item => failedNames.includes(item.fileName)));
                
            } else {
                alert(`Thành công! ${res.message || 'Đã cập nhật toàn bộ dữ liệu.'}`);
                setExtractedResults([]);
                setUploadMode('ocr');
            }
        } else {
            alert(`Thông báo: ${res.message || 'Đã xử lý request.'}`);
            setExtractedResults([]);
        }
        
    } catch (error) {
        console.error(error);
        alert("Lỗi kết nối hoặc lỗi hệ thống: " + error.message);
    } finally {
        setIsProcessing(false);
    }
  };

  const handleRemoveResult = (index) => { if (window.confirm("Huỷ bỏ?")) setExtractedResults(prev => prev.filter((_, i) => i !== index)); };
  
  const syncLegalsWithRelations = (data) => {
    const relations = data.relations || [];
    let currentLegals = data.legals || [];
    const mainUid = data.main_legal?.uid;

    // 1. Lấy danh sách tất cả UID đang được sử dụng trong Relations
    const activeUids = new Set();
    relations.forEach(rel => {
        if (rel.head) activeUids.add(rel.head);
        if (rel.tail) activeUids.add(rel.tail);
    });

    // 2. LỌC: Chỉ giữ lại các Legal có trong Active UIDs
    let filteredLegals = currentLegals.filter(doc => activeUids.has(doc.uid));

    // 3. Thêm các Legal mới nếu có trong Relation mà thiếu trong danh sách Legal
    const existingUids = new Set(filteredLegals.map(doc => doc.uid));
    if (mainUid) existingUids.add(mainUid);

    activeUids.forEach(uid => {
        if (!existingUids.has(uid)) {
            const derivedId = uid.includes('-') ? uid.split('-').slice(0, -1).join('-') : uid;
            filteredLegals.push({
                uid: uid,
                id: derivedId || uid,
                type: "Văn bản liên quan",
                type_id: 0,
                org: "",
                org_id: 0,
                name: "Văn bản được thêm từ quan hệ",
                doc_date: null,
                content: "",
                summary: "",
                status: 0
            });
        }
    });

    return {
        ...data,
        legals: filteredLegals
    };
};

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-gray-50/50 min-h-screen">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="text-center"><h2 className="text-3xl font-bold text-slate-800">Thêm văn bản pháp lý</h2><p className="text-gray-500 mt-2">Nhập liệu thủ công hoặc OCR</p></div>
        <div className="flex justify-center"><div className="bg-white p-1 rounded-xl border border-gray-200 shadow-sm inline-flex"><button onClick={() => { setUploadMode('ocr'); setExtractedResults([]); }} className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-bold transition-all ${uploadMode === 'ocr' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}><UploadCloud size={18}/> Thêm bằng hệ thống (OCR)</button><button onClick={() => { setUploadMode('manual'); setExtractedResults([]); }} className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-bold transition-all ${uploadMode === 'manual' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}><Edit3 size={18}/> Thêm bằng tay</button></div></div>
        
        {uploadMode === 'ocr' && !isProcessing && extractedResults.length === 0 && (
            <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-200 max-w-4xl mx-auto animate-in fade-in">
                <div className={`relative flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-2xl transition-all cursor-pointer bg-gray-50 ${dragActive ? 'border-blue-500 bg-blue-50 scale-[1.01]' : 'border-gray-300 hover:border-blue-400 hover:bg-white'}`} onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop} onClick={() => fileInputRef.current?.click()}>
                    <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleChange} accept=".pdf,.png,.jpg,.jpeg,.txt"/>
                    <div className="flex flex-col items-center gap-3 text-center p-6"><div className="p-4 bg-blue-100 text-blue-600 rounded-full mb-2"><UploadCloud size={40} /></div><p className="text-lg font-medium text-gray-700">Kéo thả file vào đây</p><p className="text-sm text-gray-400">PDF, Ảnh (PNG, JPG) - Hỗ trợ trích xuất tự động</p></div>
                </div>
                {selectedFiles.length > 0 && (
                    <div className="mt-6"><h4 className="font-semibold text-gray-700 mb-3">File đã chọn ({selectedFiles.length})</h4><div className="space-y-2 mb-6 max-h-48 overflow-y-auto custom-scrollbar">{selectedFiles.map((file, idx) => ( <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100"><div className="flex items-center gap-3"><FileType className="text-blue-500" size={20}/><span className="text-sm text-gray-700 truncate">{file.name}</span></div><button onClick={() => removeFile(idx)} className="text-gray-400 hover:text-red-500"><Trash2 size={18}/></button></div> ))}</div>
                        <div className="flex flex-col sm:flex-row justify-between items-end gap-4 pt-4 border-t border-gray-100">
                            <div className="w-full sm:w-2/3 grid grid-cols-2 gap-4"><div><label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Trang trích xuất (Tùy chọn)</label><div className="relative"><input type="text" className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all font-medium" placeholder="VD: 1, 3-5" value={pageRange} onChange={(e) => setPageRange(e.target.value)} /><Settings size={16} className="absolute left-3 top-3 text-gray-400"/></div></div><div className="flex flex-col justify-end gap-2"><label className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" className="w-4 h-4 text-blue-600 rounded border-gray-300" checked={isExtractLegal} onChange={(e) => setIsExtractLegal(e.target.checked)}/><span className="text-xs font-bold text-gray-700">Trích xuất Pháp lý</span></label><label className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" className="w-4 h-4 text-red-600 rounded border-gray-300" checked={forceExtract} onChange={(e) => setForceExtract(e.target.checked)}/><span className="text-xs font-bold text-gray-700">Xử lý lại (Bỏ Cache)</span></label></div></div>
                            <button onClick={confirmExtraction} className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-2.5 rounded-lg font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-lg active:scale-95 transition-all h-[42px]"><Upload size={20}/> Tiếp tục</button>
                        </div>
                    </div>
                )}
            </div>
        )}

        {isProcessing && (<div className="max-w-4xl mx-auto bg-blue-50 border border-blue-200 rounded-xl p-6 flex items-center justify-between animate-pulse"><div className="flex items-center gap-4"><Loader className="animate-spin text-blue-600" size={28} /><div><h4 className="font-bold text-blue-800">Đang xử lý hàng loạt...</h4><p className="text-sm text-blue-600">Vui lòng chờ trong giây lát</p></div></div></div>)}

        <div className="space-y-8 pb-20">
            {extractedResults.map((res, index) => (
                <ResultCard key={index} res={res} index={index} 
                    onUpdateMain={handleUpdateMainField} onUpdateLegal={handleUpdateLegalItem} onUpdateRelation={handleUpdateRelationByIndex} 
                    onAddLegal={(idx, mode) => handleAddRelation(idx, mode)} 
                    onRemoveLegal={handleRemoveLegal} 
                    onUpload={() => handleUploadResult(index)} onRemove={() => handleRemoveResult(index)}
                    dbTypes={dbTypes} dbOrgs={dbOrgs}
                />
            ))}
            
            {uploadMode === 'manual' && extractedResults.length > 0 && (<div className="flex justify-center pt-4"><button onClick={handleAddManual} className="flex items-center gap-2 px-6 py-3 bg-white border border-dashed border-blue-300 text-blue-600 rounded-xl font-bold hover:bg-blue-50 hover:border-blue-500 transition-all shadow-sm"><Plus size={20}/> Thêm văn bản khác</button></div>)}
        </div>
      </div>
      {extractedResults.length > 0 && !isProcessing && (<div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-[0_-5px_20px_-5px_rgba(0,0,0,0.1)] p-4 z-50 animate-in slide-in-from-bottom-4"><div className="max-w-7xl mx-auto flex justify-between items-center"><div className="flex items-center gap-3"><div className="bg-blue-100 text-blue-700 font-bold px-3 py-1 rounded-full text-sm">{extractedResults.length} văn bản</div><span className="text-gray-500 text-sm hidden sm:inline">Kiểm tra kỹ thông tin trước khi lưu</span></div><div className="flex gap-3"><button onClick={() => { if(window.confirm("Xóa toàn bộ danh sách?")) setExtractedResults([]); }} className="px-6 py-3 rounded-xl font-bold text-red-600 bg-red-50 hover:bg-red-100 transition-all text-sm">Hủy tất cả</button><button onClick={handleUploadAll} className="px-8 py-3 rounded-xl font-bold text-white bg-green-600 hover:bg-green-700 shadow-lg shadow-green-200 active:scale-95 transition-all flex items-center gap-2 text-sm"><CheckCircle size={20}/> Cập nhật tất cả</button></div></div></div>)}
    </div>
  );
}

function ResultCard({ res, index, onUpdateMain, onUpdateLegal, onUpdateRelation, onAddLegal, onRemoveLegal, onRemove, dbTypes, dbOrgs }) {
    const fileUrl = React.useMemo(() => res.fileObject ? URL.createObjectURL(res.fileObject) : null, [res.fileObject]);
    const mainInfo = res.data?.main_legal || {};
    const legals = res.data?.legals || [];
    const relations = res.data?.relations || [];
    const [activeTab, setActiveTab] = useState(res.fileObject ? 'info' : 'info_rel'); 
    const isManual = !res.fileObject;
    const [isSummarizing, setIsSummarizing] = useState(false);

    const findNodeInfo = (uid) => {
        if (!uid) return { isMain: false, node: null, index: -1 };
        if (uid === mainInfo.uid || uid === mainInfo.id) return { isMain: true, node: mainInfo, index: -1 };
        const idx = legals.findIndex(l => (l.uid === uid || l.id === uid));
        if (idx !== -1) return { isMain: false, node: legals[idx], index: idx };
        return { isMain: false, node: null, index: -1 };
    };

    const errors = [];
    if (!mainInfo.name || mainInfo.name.trim() === '') errors.push("Tên văn bản");
    if (!mainInfo.type) errors.push("Loại VB");
    if (!mainInfo.id || !mainInfo.id.trim()) errors.push("Số hiệu");
    else if (!LEGAL_ID_REGEX.test(mainInfo.id)) errors.push("Số hiệu sai định dạng");

    const hasError = errors.length > 0;
    
    const getInputClass = (fieldName, value, isReadOnly = false) => {
        let isError = false;
        if (fieldName === 'id' && (!value || !LEGAL_ID_REGEX.test(value))) isError = true;
        
        const baseClass = "w-full outline-none px-3 py-2.5 text-sm font-medium border rounded-lg transition-all shadow-sm";
        if (isReadOnly) return `${baseClass} bg-gray-100 text-gray-500 border-gray-200 cursor-not-allowed font-mono`;
        
        return isError 
            ? `${baseClass} bg-red-50 border-red-300 text-red-700 focus:ring-1 focus:ring-red-200 placeholder-red-300` 
            : `${baseClass} bg-white border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-100 text-gray-800`;
    };

    const handleGenSummary = async () => {
        if (!mainInfo.content) {
            alert("Chưa có nội dung văn bản để tóm tắt!");
            return;
        }
        setIsSummarizing(true);
        try {
            const fileName = res.fileName || "doc.pdf";
            const response = await generateSummary(fileName, mainInfo.content);
            
            if (response.success && response.data) {
                const htmlSummary = formatMarkdownToHtml(response.data);
                onUpdateMain(index, 'summary', htmlSummary);
            } else {
                alert("Không nhận được dữ liệu tóm tắt.");
            }
        } catch (error) {
            console.error(error);
            alert("Lỗi tạo tóm tắt: " + error.message);
        } finally {
            setIsSummarizing(false);
        }
    };

    const renderInfoFields = () => {
        const isNameError = !mainInfo.name || mainInfo.name.trim() === '';
        const isTypeError = !mainInfo.type;
        const isIdError = !mainInfo.id || !LEGAL_ID_REGEX.test(mainInfo.id);

    return (
        <div className="flex flex-col gap-4 h-full">
            <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase">
                    Tên văn bản <span className="text-red-500">*</span>
                </label>
                <textarea 
                    rows={2} 
                    className={`w-full border rounded-lg p-2.5 text-sm font-bold text-slate-900 focus:outline-none resize-none shadow-sm leading-relaxed 
                    ${isNameError ? 'border-red-300 bg-red-50 placeholder-red-300' : 'border-gray-300 focus:border-blue-500'}`} 
                    value={mainInfo.name || ''} 
                    onChange={(e) => onUpdateMain(index, 'name', e.target.value)} 
                    placeholder="Nhập tên văn bản..."
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                        <Hash size={10}/> UID (Auto)
                    </label>
                    <div className="relative">
                        <input type="text" className={getInputClass('uid', mainInfo.uid, true)} value={mainInfo.uid || 'Đang tạo...'} readOnly />
                        <Lock size={12} className="absolute right-3 top-2.5 text-gray-400"/>
                    </div>
                </div>

                <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                        <FileJson size={10}/> Loại VB <span className="text-red-500">*</span>
                    </label>
                    <SingleSelectCombobox 
                        options={dbTypes} 
                        value={mainInfo.type} 
                        onChange={(val) => onUpdateMain(index, 'type', val)} 
                        placeholder="Loại VB..." 
                        className="w-full" 
                        icon={LayoutGrid}
                        error={isTypeError}
                        inputClassName="py-2.5" 
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                        <Hash size={10}/> Số hiệu <span className="text-red-500">*</span>
                    </label>
                    <input 
                        type="text" 
                        className={getInputClass('id', mainInfo.id)} 
                        value={mainInfo.id || ''} 
                        onChange={(e) => onUpdateMain(index, 'id', e.target.value)} 
                        placeholder="VD: 12/2025/QD"
                    />
                </div>

                <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                        <Calendar size={10}/> Ngày BH
                    </label>
                    <input 
                        type="date" 
                        className="w-full outline-none px-3 py-2.5 text-sm font-medium border rounded-lg transition-all shadow-sm"
                        value={mainInfo.doc_date || ''} 
                        onChange={(e) => onUpdateMain(index, 'doc_date', e.target.value)} 
                    />
                </div>

            </div>
            <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                        <User size={10}/> Chức vụ
                    </label>
                    <input type="text" className={getInputClass('position', mainInfo.position)} value={mainInfo.position || ''} onChange={(e) => onUpdateMain(index, 'position', e.target.value)} placeholder="VD: Thủ tướng"/>
                </div>

            <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1"><Building size={10}/> Cơ quan ban hành</label>
                <SingleSelectCombobox options={dbOrgs} value={mainInfo.org} onChange={(val) => onUpdateMain(index, 'org', val)} placeholder="Cơ quan ban hành..." icon={Building} inputClassName="py-2.5" />
            </div>
            <div className="space-y-1 flex-1 flex flex-col min-h-[200px]">
                    <div className="flex justify-between items-end">
                        <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                            <FileText size={10}/> Tóm tắt nội dung
                        </label>
                        <button 
                            onClick={handleGenSummary} 
                            disabled={isSummarizing || !mainInfo.content}
                            className="flex items-center gap-1 text-[10px] font-bold bg-indigo-50 text-indigo-600 px-2 py-1 rounded hover:bg-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            {isSummarizing ? <Loader size={10} className="animate-spin"/> : <Sparkles size={10}/>}
                            {isSummarizing ? "Đang tạo..." : "AI Tóm tắt"}
                        </button>
                    </div>
                    
                    <div 
                        className="w-full flex-1 border border-gray-300 rounded-lg p-3 text-sm focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-100 outline-none shadow-sm bg-gray-50 focus-within:bg-white transition-colors overflow-y-auto custom-scrollbar font-serif leading-relaxed text-justify whitespace-pre-wrap
                        [&_table]:w-full [&_table]:border-collapse [&_table]:border [&_table]:border-black [&_table]:my-2 [&_table]:table-fixed
                        [&_th]:border [&_th]:border-black [&_th]:p-1 [&_th]:bg-gray-100 [&_th]:font-bold [&_th]:text-center
                        [&_td]:border [&_td]:border-black [&_td]:p-1 [&_td]:align-top"
                        contentEditable={true}
                        suppressContentEditableWarning={true}
                        onBlur={(e) => onUpdateMain(index, 'summary', e.target.innerHTML)}
                        dangerouslySetInnerHTML={{ __html: mainInfo.summary || '' }}
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                        placeholder="Nội dung tóm tắt sẽ hiện ở đây..."
                    />
                </div>
            </div>
    );
};

    const getDisplayId = (nodeObj) => {
            if (!nodeObj) return '(Chưa khởi tạo)';
            return nodeObj.id || '(Chưa nhập số hiệu)';
        };

    const renderOneWayRow = (rel, rIdx, target, relationRole) => {
        const { node, index: lIdx } = target;

        // Xác định ID hiển thị dựa trên hướng quan hệ
        // relationRole = 'tail' tức là Main là Head (Main -> Node)
        // relationRole = 'head' tức là Main là Tail (Node -> Main)
        const headDisplay = relationRole === 'tail' ? getDisplayId(mainInfo) : getDisplayId(node);
        const tailDisplay = relationRole === 'head' ? getDisplayId(mainInfo) : getDisplayId(node);

        return (
            <div key={rIdx} className="bg-white border border-gray-300 rounded-lg p-4 shadow-sm relative group hover:border-blue-400 transition-all mb-4">
                <button type="button" onClick={(e) => { e.stopPropagation(); onRemoveLegal(index, rIdx); }} className="absolute right-2 top-2 text-gray-300 hover:text-red-500 hover:bg-red-50 p-1 rounded transition-all z-10"><X size={14}/></button>
                
                {/* --- HÀNG 1, 2, 3: GIỮ NGUYÊN (Input nhập liệu) --- */}
                <div className="grid grid-cols-12 gap-3 mb-3">
                    {/* Căn cứ (Relation Type) */}
                    <div className="col-span-3">
                        <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Quan hệ</label>
                        <select className="w-full text-xs font-bold uppercase bg-orange-50 text-orange-700 border border-orange-200 rounded px-2 py-2 outline-none cursor-pointer focus:ring-1 focus:ring-orange-200 h-[34px]" 
                            value={rel.type} onChange={(e) => onUpdateRelation(index, rIdx, 'type', e.target.value)}>
                            <option value="">-- Chọn --</option>
                            {RELATION_TYPES.map(rt => <option key={rt.value} value={rt.value}>{rt.label}</option>)}
                        </select>
                    </div>
                    {/* Loại VB */}
                    <div className="col-span-3">
                        <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Loại VB</label>
                        <SingleSelectCombobox options={dbTypes} value={node?.type || ''} onChange={(val)=>onUpdateLegal(index, lIdx, 'type', val)} placeholder="Chọn loại..." inputClassName="py-2 h-[34px]"/>
                    </div>
                    {/* Số hiệu (ID) */}
                    <div className="col-span-6">
                         <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Số hiệu (ID)</label>
                         <input className="w-full text-xs font-bold border border-gray-300 rounded px-3 py-2 outline-none text-blue-700 focus:border-blue-500 h-[34px]"
                            value={node?.id || ''} onChange={(e)=>onUpdateLegal(index, lIdx, 'id', e.target.value)} placeholder="Nhập số hiệu..."/>
                    </div>
                </div>

                <div className="grid grid-cols-12 gap-3 mb-3">
                    <div className="col-span-3">
                        <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Ngày ban hành</label>
                        <input type="date" className="w-full text-xs bg-white border border-gray-200 rounded px-2 py-2 text-gray-600 outline-none focus:border-blue-500 h-[34px]" value={node?.doc_date || ''} onChange={(e)=>onUpdateLegal(index, lIdx, 'doc_date', e.target.value)}/>
                    </div>
                    <div className="col-span-3">
                         <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Chức vụ</label>
                         <input className="w-full text-xs bg-white border border-gray-200 rounded px-3 py-2 outline-none focus:border-blue-500 h-[34px]" value={node?.position || ''} onChange={(e)=>onUpdateLegal(index, lIdx, 'position', e.target.value)} placeholder="Chức vụ..."/>
                    </div>
                    <div className="col-span-6">
                        <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Cơ quan ban hành</label>
                        <SingleSelectCombobox options={dbOrgs} value={node?.org || ''} onChange={(val)=>onUpdateLegal(index, lIdx, 'org', val)} placeholder="Chọn cơ quan..." inputClassName="py-2 h-[34px]"/>
                    </div>
                </div>

                <div className="mb-3">
                    <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Tên văn bản / Trích yếu</label>
                    <textarea rows={2} className="w-full text-sm bg-gray-50 border border-gray-200 rounded px-3 py-2 focus:bg-white focus:border-blue-400 outline-none transition-colors resize-none leading-snug" value={node?.name || ''} onChange={(e)=>onUpdateLegal(index, lIdx, 'name', e.target.value)} placeholder="Nhập trích yếu nội dung..."/>
                </div>

                {/* HÀNG 4: MÔ HÌNH HÓA QUAN HỆ*/}
                <div className="bg-slate-100 border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-3 select-none">
                    {/* HEAD */}
                    <div className="flex-1 bg-white border border-gray-300 rounded px-3 py-1.5 text-center shadow-sm">
                        <span className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5">Văn bản nguồn (Head)</span>
                        <div className="text-xs font-bold text-blue-700 truncate" title={headDisplay}>
                            {headDisplay}
                        </div>
                    </div>
                    
                    {/* CONNECTION */}
                    <div className="flex flex-col items-center justify-center min-w-[80px]">
                         <span className="text-[9px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                            {RELATION_TYPES.find(t => t.value === rel.type)?.label || 'LIÊN KẾT'}
                         </span>
                         <div className="h-[2px] w-full bg-slate-300 relative">
                            <ArrowRight className="absolute right-0 top-1/2 -translate-y-1/2 text-slate-400" size={12}/>
                         </div>
                    </div>

                    {/* TAIL */}
                    <div className="flex-1 bg-white border border-gray-300 rounded px-3 py-1.5 text-center shadow-sm">
                        <span className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5">Văn bản đích (Tail)</span>
                        <div className="text-xs font-bold text-orange-600 truncate" title={tailDisplay}>
                            {tailDisplay}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const renderTwoWayRow = (rel, rIdx, headInfo, tailInfo) => {
        const renderSubForm = (info, label, role) => {
            const { node, index: lIdx } = info;
             return (
                <div className="bg-white border border-gray-200 p-4 rounded-xl shadow-sm">
                    <div className="flex justify-between items-center mb-3">
                        <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">{label}</span>
                    </div>
                    <div className="flex gap-3 mb-3">
                        <div className="w-[120px] shrink-0">
                            <SingleSelectCombobox options={dbTypes} value={node?.type||''} onChange={(val)=>onUpdateLegal(index, lIdx, 'type', val)} placeholder="LOẠI"/>
                        </div>
                        <div className="flex-1">
                             <input className="w-full text-xs font-bold border border-gray-300 rounded px-2 py-1.5 outline-none text-blue-700 focus:border-blue-500 h-[30px]" 
                                value={node?.id || ''} onChange={(e)=>onUpdateLegal(index, lIdx, 'id', e.target.value)} placeholder="Số hiệu..."
                            />
                        </div>
                        <div className="w-[140px] shrink-0">
                            <input type="date" className="w-full text-xs font-medium bg-white border border-gray-300 rounded px-2 py-1.5 text-gray-700 outline-none focus:border-blue-500 h-[30px]" 
                                value={node?.doc_date || ''} onChange={(e)=>onUpdateLegal(index, lIdx, 'doc_date', e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="space-y-3">
                        <input className="w-full text-sm font-medium bg-gray-50 border border-gray-200 rounded-lg px-3 py-2.5 focus:bg-white focus:border-blue-400 outline-none transition-colors" 
                            value={node?.name||''} onChange={(e)=>onUpdateLegal(index, lIdx, 'name', e.target.value)} placeholder={`Trích yếu nội dung...`}/>
                        <div className="grid grid-cols-2 gap-3">
                            <SingleSelectCombobox options={dbOrgs} value={node?.org || ''} onChange={(val)=>onUpdateLegal(index, lIdx, 'org', val)} placeholder="Cơ quan ban hành" className="w-full"/>
                            <input className="w-full text-xs bg-white border border-gray-300 rounded px-3 py-1.5 outline-none focus:border-blue-400 font-medium text-slate-700 placeholder-gray-400 h-[30px]" 
                                value={node?.position || ''} onChange={(e)=>onUpdateLegal(index, lIdx, 'position', e.target.value)} placeholder="Chức vụ / Người ký"/>
                        </div>
                    </div>
                </div>
             );
        };

        const headDisplay = getDisplayId(headInfo.node);
        const tailDisplay = getDisplayId(tailInfo.node);

        return (
            <div key={rIdx} className="bg-slate-100 border-2 border-slate-200 rounded-xl p-4 relative group hover:border-blue-300 transition-all mb-4">
                <button type="button" onClick={(e) => { e.stopPropagation(); onRemoveLegal(index, rIdx); }} className="absolute right-2 top-2 text-gray-400 hover:text-red-500 bg-white hover:bg-red-50 p-1.5 rounded-full shadow-sm z-10 transition-all"><X size={14}/></button>
                
                <div className="flex flex-col gap-4"> 
                    {renderSubForm(headInfo, "Văn bản nguồn (A)", 'head')}
                    
                    {/* Connector Dropdown */}
                    <div className="flex items-center justify-center gap-3 relative py-0">
                        <div className="h-[2px] w-full bg-slate-300 absolute top-1/2 left-0 z-0"></div>
                        <div className="z-10 bg-slate-100 px-2">
                            <select className="text-sm font-bold uppercase bg-white text-orange-600 border-2 border-orange-200 rounded-lg px-4 py-2 outline-none cursor-pointer hover:border-orange-400 shadow-md transition-all" 
                                value={rel.type} onChange={(e) => onUpdateRelation(index, rIdx, 'type', e.target.value)}>
                                {RELATION_TYPES.map(rt => <option key={rt.value} value={rt.value}>{rt.label}</option>)}
                            </select>
                        </div>
                    </div>

                    {renderSubForm(tailInfo, "Văn bản đích (B)", 'tail')}

                    {/* HÀNG 4*/}
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-3 select-none shadow-sm">
                        <div className="flex-1 bg-slate-50 border border-gray-200 rounded px-3 py-1.5 text-center">
                            <div className="text-xs font-bold text-blue-700 truncate">{headDisplay}</div>
                        </div>
                        <div className="flex items-center text-slate-400"><ArrowRight size={14}/></div>
                        <div className="flex-1 bg-slate-50 border border-gray-200 rounded px-3 py-1.5 text-center">
                            <div className="text-xs font-bold text-orange-600 truncate">{tailDisplay}</div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
    const addMenuRef = useRef(null);
    useEffect(() => {
        const handleClickOutside = (event) => { if (addMenuRef.current && !addMenuRef.current.contains(event.target)) { setIsAddMenuOpen(false); } };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const renderRelationsTabCompact = (fullHeight = false) => (
        <div className={`flex flex-col ${fullHeight ? 'h-full' : 'h-full'} bg-slate-50`}>
            <div className="p-3 border-b border-gray-200 bg-white flex justify-between items-center shadow-sm z-10 shrink-0">
                <div className="flex items-center gap-2"><span className="text-xs font-bold text-gray-700 uppercase flex items-center gap-2"><GitCommit size={14} className="text-blue-600"/> Danh sách quan hệ ({relations.length})</span></div>
                <div className="relative" ref={addMenuRef}>
                    <button onClick={() => setIsAddMenuOpen(!isAddMenuOpen)} className="flex items-center gap-1 text-[10px] font-bold bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 shadow-sm transition-all active:scale-95"><Plus size={12}/> Thêm mới <ChevronDown size={10}/></button>
                    {isAddMenuOpen && (
                        <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95">
                            <div className="py-1">
                                <button onClick={() => { onAddLegal(index, 'MAIN_TO_TAIL'); setIsAddMenuOpen(false); }} className="w-full text-left px-4 py-2.5 text-xs hover:bg-blue-50 text-gray-700 font-medium flex items-center gap-2 transition-colors"><div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>VB Chính <ArrowRight size={10}/> VB Khác</button>
                                <button onClick={() => { onAddLegal(index, 'HEAD_TO_MAIN'); setIsAddMenuOpen(false); }} className="w-full text-left px-4 py-2.5 text-xs hover:bg-blue-50 text-gray-700 font-medium flex items-center gap-2 transition-colors"><div className="w-1.5 h-1.5 rounded-full bg-purple-500"></div>VB Khác <ArrowRight size={10}/> VB Chính</button>
                                <div className="h-[1px] bg-gray-100 my-1"></div>
                                <button onClick={() => { onAddLegal(index, 'TWO_WAY'); setIsAddMenuOpen(false); }} className="w-full text-left px-4 py-2.5 text-xs hover:bg-orange-50 text-orange-700 font-bold flex items-center gap-2 transition-colors"><div className="w-1.5 h-1.5 rounded-full bg-orange-500"></div>VB A <ArrowRight size={10}/> VB B</button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar space-y-4">
                {relations.length === 0 ? ( <div className="h-full flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-200 rounded-xl bg-white m-2"><GitCommit size={32} className="mb-2 opacity-20"/><p className="text-xs font-medium">Chưa có văn bản liên quan</p></div> ) : ( 
                    relations.map((rel, rIdx) => {
                        const headInfo = findNodeInfo(rel.head);
                        const tailInfo = findNodeInfo(rel.tail);
                        if (headInfo.isMain) return renderOneWayRow(rel, rIdx, tailInfo, "tail");
                        if (tailInfo.isMain) return renderOneWayRow(rel, rIdx, headInfo, "head");
                        return renderTwoWayRow(rel, rIdx, headInfo, tailInfo);
                    })
                )}
            </div>
        </div>
    );

    return (
        <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden flex flex-col h-[900px] transition-all hover:shadow-xl relative">
            <div className={`px-5 py-3 border-b border-gray-100 flex items-center justify-between shrink-0 ${res.status === 'error' ? 'bg-red-50' : 'bg-gray-50'}`}>
                <div className="flex items-center gap-3">
                    <div className="p-1.5 bg-white rounded-lg shadow-sm">
                        <FileText size={18} className={res.status === 'error' ? 'text-red-500' : 'text-blue-600'} />
                    </div>
                    <span className="font-bold text-gray-700 text-sm truncate max-w-[400px]" 
                        title={res.fileName}>{res.fileName}
                    </span>
                    {hasError && (
                            <span className="text-[15px] font-bold text-red-600 flex items-center gap-1 animate-pulse">
                                <AlertCircle size={10}/> Thiếu: {errors.join(', ')}
                            </span>
                        )}
                </div>
                <div className="flex items-center gap-3"><span className={`text-[10px] font-bold px-2 py-1 rounded uppercase ${res.status === 'error' ? 'bg-red-200 text-red-700' : 'bg-green-200 text-green-700'}`}>{res.status === 'error' ? 'Lỗi' : 'Sẵn sàng'}</span>{res.status === 'success' && <button onClick={onRemove} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Xóa file"><Trash2 size={16}/></button>}</div>
            </div>
            <div className="flex flex-1 overflow-hidden">
                {res.fileObject ? ( <div className="w-5/12 border-r border-gray-200 bg-gray-100 relative group"><iframe src={fileUrl} className="w-full h-full" title="PDF Preview"/></div> ) : ( <div className="hidden"></div> )}
                <div className={`${res.fileObject ? 'w-7/12' : 'w-full'} flex flex-col bg-white`}>
                    {res.status === 'success' ? (
                        isManual ? (
                            <>
                                <div className="flex border-b border-gray-200 px-4 bg-gray-50"><button onClick={() => setActiveTab('info_rel')} className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${activeTab === 'info_rel' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}><Edit3 size={14}/> Thông tin & Quan hệ</button><button onClick={() => setActiveTab('content')} className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${activeTab === 'content' ? 'border-orange-500 text-orange-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}><FileText size={14}/> Nội dung văn bản</button></div>
                                <div className="flex-1 overflow-hidden relative">{activeTab === 'info_rel' && (<div className="h-full flex"><div className="w-1/2 p-6 border-r border-gray-200 overflow-y-auto custom-scrollbar">{renderInfoFields()}</div><div className="w-1/2 flex flex-col">{renderRelationsTabCompact(true)}</div></div>)}{activeTab === 'content' && (<div className="h-full p-6 bg-slate-50"><textarea className="w-full h-full border border-gray-300 rounded-xl p-4 text-sm bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none resize-none shadow-sm font-serif" value={mainInfo.content || ''} onChange={(e) => onUpdateMain(index, 'content', e.target.value)} placeholder="Nhập nội dung toàn văn..."/></div>)}</div>
                            </>
                        ) : (
                            <>
                                <div className="flex border-b border-gray-200 px-4 bg-gray-50"><button onClick={() => setActiveTab('info')} className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${activeTab === 'info' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}><Edit3 size={14}/> Thông tin chung</button><button onClick={() => setActiveTab('relations')} className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${activeTab === 'relations' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}><GitCommit size={14}/> Quan hệ ({relations.length})</button><button onClick={() => setActiveTab('content')} className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${activeTab === 'content' ? 'border-orange-500 text-orange-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}><FileSearch size={14}/> Văn bản phát hiện</button></div>
                                <div className="flex-1 overflow-hidden relative">{activeTab === 'info' && <div className="h-full p-6 overflow-y-auto custom-scrollbar">{renderInfoFields()}</div>}{activeTab === 'relations' && renderRelationsTabCompact()}{activeTab === 'content' && <ContentView content={mainInfo.content} onUpdate={(val) => onUpdateMain(index, 'content', val)} />}</div>
                            </>
                        )
                    ) : ( <div className="flex flex-col items-center justify-center h-full text-red-500 p-8 text-center"><AlertCircle size={48} className="mb-4 opacity-50"/><p className="font-bold text-lg">Lỗi xử lý file này</p><p className="text-sm text-gray-500 mt-2 bg-red-50 p-3 rounded-lg border border-red-100">{res.error}</p><button onClick={onRemove} className="mt-4 px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-bold text-gray-600 hover:bg-gray-50">Đóng</button></div> )}
                </div>
            </div>
        </div>
    );
}

function ContentView({ content, onUpdate }) {
    const [hoveredTable, setHoveredTable] = useState(null);
    const editorRef = useRef(null);

    const copyToClipboard = (text) => {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text);
            alert("Đã copy toàn bộ nội dung!");
        } else {
            alert("Trình duyệt không hỗ trợ copy tự động");
        }
    };

    const handleBlur = (e) => {
        onUpdate(e.target.innerHTML);
    };

    const handleMouseMove = (e) => {
        const table = e.target.closest('table');
        if (table) {
            setHoveredTable(table);
        } else if (e.target.closest('.copy-table-btn')) {
        } else {
            setHoveredTable(null);
        }
    };

    const handleCopyTable = async () => {
        if (!hoveredTable) return;
        try {
            if (typeof ClipboardItem !== "undefined") {
                const tableHTML = hoveredTable.outerHTML;
                const tableText = hoveredTable.innerText;
                const blobHtml = new Blob([tableHTML], { type: "text/html" });
                const blobText = new Blob([tableText], { type: "text/plain" });
                const data = [new ClipboardItem({ ["text/html"]: blobHtml, ["text/plain"]: blobText })];
                await navigator.clipboard.write(data);
                alert("Đã copy bảng thành công! (Rich Text)");
            } else {
                const range = document.createRange();
                range.selectNode(hoveredTable);
                window.getSelection().removeAllRanges();
                window.getSelection().addRange(range);
                document.execCommand('copy');
                window.getSelection().removeAllRanges();
                alert("Đã copy bảng!");
            }
        } catch (err) {
            console.error("Lỗi copy:", err);
            alert("Không thể copy bảng. Hãy thử bôi đen và Ctrl+C thủ công.");
        }
    };

    return (
        <div className="flex-1 flex flex-col h-full bg-slate-50 relative">
             <div className="p-3 bg-white border-b border-gray-200 flex justify-between items-center shadow-sm z-10">
                 <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                    <FileText size={14} className="text-blue-600"/> Văn bản phát hiện (HTML/Table)
                 </span>
                 <button onClick={() => copyToClipboard(content)} className="text-xs flex items-center gap-1 bg-white border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-blue-50 text-gray-700 font-bold shadow-sm transition-all active:scale-95">
                     <Check size={14}/> Copy toàn bộ
                 </button>
             </div>

             <div 
                className="flex-1 overflow-y-auto p-8 custom-scrollbar bg-slate-100 relative" 
                ref={editorRef}
                onMouseMove={handleMouseMove}
             >
                 <div className="max-w-[210mm] mx-auto bg-white shadow-xl min-h-[297mm] p-[10mm] relative transition-all border border-gray-200">
                     {hoveredTable && (
                        <button 
                            className="copy-table-btn absolute bg-blue-600 text-white text-[10px] font-bold px-3 py-1.5 rounded shadow-lg flex items-center gap-1 hover:bg-blue-700 transition-all z-50 cursor-pointer border border-blue-400"
                            style={{
                                top: hoveredTable.offsetTop - 30,
                                left: hoveredTable.offsetLeft + hoveredTable.offsetWidth - 90
                            }}
                            onClick={handleCopyTable}
                            title="Copy bảng này để dán vào Excel/Word"
                        >
                            <Copy size={12}/> Copy Bảng
                        </button>
                     )}
                     <div 
                        className="w-full h-full min-h-[800px] outline-none text-slate-900 text-base leading-relaxed font-serif text-justify whitespace-pre-wrap
                        [&_table]:w-full [&_table]:border-collapse [&_table]:border [&_table]:border-black [&_table]:my-4 [&_table]:table-fixed
                        [&_th]:border [&_th]:border-black [&_th]:p-2 [&_th]:bg-gray-100 [&_th]:font-bold [&_th]:text-center
                        [&_td]:border [&_td]:border-black [&_td]:p-2 [&_td]:align-top [&_td]:break-words"
                        contentEditable={true}
                        suppressContentEditableWarning={true}
                        dangerouslySetInnerHTML={{ __html: content || "" }}
                        onBlur={handleBlur}
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                     />
                 </div>
                 <div className="text-center mt-4 text-[10px] text-gray-400">
                    * Hỗ trợ xem và chỉnh sửa trực tiếp (bao gồm bảng biểu)
                 </div>
             </div>
        </div>
    );
}