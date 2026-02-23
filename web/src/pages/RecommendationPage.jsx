import React, { useState, useEffect, useRef } from 'react';
import { Search, Calendar, Building, Hash, List, Link, Star, Filter, 
    FileQuestion, Loader, Bookmark, Copy, Edit, Check, ArrowRight, 
    User, FileText, X, Settings, Network, Layers, File, 
    LayoutGrid, ChevronDown, Target, Flag, RotateCcw } from 'lucide-react';
import { getRecommendations, updateLegalDoc, getAllLegalTypes, getAllLegalOrgs, getSingleLegal } from '../services/api';
import EditDocModal from '../components/modal/EditDocModal'; 
import RecommendDetailModal from '../components/modal/RecommendDetailModal';


const SingleSelectCombobox = ({ label, icon: Icon, options, value, onChange, placeholder }) => {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const filteredOptions = options.filter(opt => 
        !value || opt.name.toLowerCase().includes(value.toLowerCase())
    );

    const handleSelect = (selectedValue) => {
        onChange(selectedValue);
        setIsOpen(false);
    };

    return (
        <div className="relative w-full space-y-1" ref={wrapperRef}>
            <label className="text-[10px] font-bold text-gray-400 uppercase">{label}</label>
            <div className="relative">
                <input 
                    type="text" 
                    className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-800 transition-all placeholder-gray-400"
                    placeholder={placeholder}
                    value={value}
                    onChange={(e) => {
                        onChange(e.target.value);
                        setIsOpen(true);
                    }}
                    onClick={() => setIsOpen(true)}
                />
                
                <div className="absolute left-2.5 top-2.5 text-gray-400 pointer-events-none">
                    {Icon && <Icon size={14} />}
                </div>

                <div 
                    className="absolute right-2.5 top-2.5 text-gray-400 cursor-pointer hover:text-blue-600"
                    onClick={(e) => {
                        e.stopPropagation();
                        setIsOpen(!isOpen);
                    }}
                >
                    <ChevronDown size={14} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`}/>
                </div>
            </div>

            {/* Dropdown Menu */}
            {isOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded-lg shadow-xl z-50 animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-60 overflow-hidden">
                    <div className="overflow-y-auto p-1 custom-scrollbar">
                        {filteredOptions.length > 0 ? (
                            filteredOptions.map((opt) => (
                                <div 
                                    key={opt.id} 
                                    onClick={() => handleSelect(opt.name)}
                                    className={`flex items-center gap-2 p-2 rounded-md cursor-pointer transition-colors text-xs ${value === opt.name ? 'bg-blue-50 text-blue-700 font-bold' : 'hover:bg-gray-50 text-gray-700'}`}
                                >
                                    {value === opt.name && <Check size={12} />}
                                    <span className={value === opt.name ? '' : 'pl-5'}>{opt.name}</span>
                                </div>
                            ))
                        ) : (
                            <div className="p-3 text-center text-xs text-gray-400">
                                Không tìm thấy kết quả phù hợp. <br/>
                                <span className="text-[10px] italic">Bạn có thể tiếp tục nhập giá trị mới.</span>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

// --- HELPER: FORMAT DATE ---
const formatDate = (isoDateString) => {
    if (!isoDateString) return "";
    try {
        const cleanDate = isoDateString.toString().split('T')[0];
        const [year, month, day] = cleanDate.split('-');
        if (year && month && day && year.length === 4) {
            return `${day}/${month}/${year}`;
        }
        return cleanDate;
    } catch (e) {
        return isoDateString;
    }
};

const REC_CACHE_KEY = 'recommendation_search_cache';

// --- MAIN PAGE ---
export default function RecommendationPage() {
  const [activeTab, setActiveTab] = useState('recommendation');
  const [subTab, setSubTab] = useState('reference');

  // State lưu danh sách Type và Org từ DB
  const [dbTypes, setDbTypes] = useState([]);
  const [dbOrgs, setDbOrgs] = useState([]);

  // Form State
  const [filterName, setFilterName] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterOrg, setFilterOrg] = useState('');
  const [filterId, setFilterId] = useState('');
  const [filterPos, setFilterPos] = useState('');

  const [topK, setTopK] = useState(20);
  const [topKFinal, setTopKFinal] = useState(10);
  const topKOptions = [5, 10, 15, 20, 25, 30];
  const topKFinalOptions = [5, 10, 15, 20, 25, 30];

  const [referenceDocs, setReferenceDocs] = useState([]);
  const [similarityDocs, setSimilarityDocs] = useState([]); 
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

    // State cho tab Thường dùng (Frequent)
  const [frequentDocs, setFrequentDocs] = useState([]);
  const [isFrequentLoading, setIsFrequentLoading] = useState(false);

  // Action States
  const [savedIds, setSavedIds] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  const [editingDoc, setEditingDoc] = useState(null);
  
  const [selectedDoc, setSelectedDoc] = useState(null);

  const [docHistory, setDocHistory] = useState([]);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem('savedDocs') || '[]');
    setSavedIds(saved.map(d => (typeof d === 'object' ? (d.uid || d.id) : d)));

    // Fetch dữ liệu Type và Org khi vào trang
    getAllLegalTypes().then(res => {
        if(res.success) setDbTypes(res.data || []);
    }).catch(console.error);

    getAllLegalOrgs().then(res => {
        if(res.success) setDbOrgs(res.data || []);
    }).catch(console.error);

    const cachedData = sessionStorage.getItem(REC_CACHE_KEY);
    if (cachedData) {
        try {
            const parsed = JSON.parse(cachedData);
            // Khôi phục Input
            setFilterName(parsed.inputs.name || '');
            setFilterDate(parsed.inputs.date || '');
            setFilterType(parsed.inputs.type || '');
            setFilterOrg(parsed.inputs.org || '');
            setFilterId(parsed.inputs.id || '');
            setFilterPos(parsed.inputs.pos || '');
            setTopK(parsed.settings.topK || 20);
            setTopKFinal(parsed.settings.topKFinal || 10);

            // Khôi phục Output
            setReferenceDocs(parsed.results.reference || []);
            setSimilarityDocs(parsed.results.similarity || []);
            
            if (parsed.results.reference.length > 0 || parsed.results.similarity.length > 0) {
                setHasSearched(true);
            }
            // Khôi phục tab
            if (parsed.results.reference.length > 0) setSubTab('reference');
            else if (parsed.results.similarity.length > 0) setSubTab('similarity');

        } catch (e) {
            console.error("Lỗi khôi phục cache:", e);
            sessionStorage.removeItem(REC_CACHE_KEY);
        }
    }
  }, []);

  useEffect(() => {
      if (activeTab === 'frequent') {
          const fetchFrequentDocs = async () => {
              setIsFrequentLoading(true);
              const saved = JSON.parse(localStorage.getItem('savedDocs') || '[]');
              const uniqueUids = [...new Set(saved.map(d => (typeof d === 'object' ? (d.uid || d.id) : d)).filter(Boolean))];

              if (uniqueUids.length === 0) {
                  setFrequentDocs([]);
                  setIsFrequentLoading(false);
                  return;
              }

              try {
                  const promises = uniqueUids.map(uid => getSingleLegal(uid));
                  const responses = await Promise.all(promises);
                  const docs = responses
                      .filter(res => res && res.success && res.data)
                      .map(res => res.data);
                  setFrequentDocs(docs.reverse());
              } catch (e) {
                  console.error("Lỗi tải danh sách thường dùng:", e);
              } finally {
                  setIsFrequentLoading(false);
              }
          };
          fetchFrequentDocs();
      }
  }, [activeTab, savedIds]);

    
    const handleClearCache = () => {
      if (window.confirm("Bạn muốn xóa kết quả tìm kiếm và làm mới form?")) {
          sessionStorage.removeItem(REC_CACHE_KEY);
          // Reset State
          setFilterName('');
          setFilterDate('');
          setFilterType('');
          setFilterOrg('');
          setFilterId('');
          setFilterPos('');
          setReferenceDocs([]);
          setSimilarityDocs([]);
          setHasSearched(false);
          setTopK(20);
          setTopKFinal(10);
      }
    };

  const handleToggleSave = (e, item) => {
    e.stopPropagation();
    const docId = item.uid || item.id;
    if (!docId) return;
    
    let currentSaved = JSON.parse(localStorage.getItem('savedDocs') || '[]');
    currentSaved = currentSaved
        .map(i => (typeof i === 'object' ? (i.uid || i.id) : i))
        .filter(id => id && typeof id === 'string');

    let newSaved;
    if (currentSaved.includes(docId)) {
        newSaved = currentSaved.filter(id => id !== docId);
    } else {
        newSaved = [docId, ...currentSaved];
    }
    
    localStorage.setItem('savedDocs', JSON.stringify(newSaved));
    setSavedIds(newSaved);
  };

  const handleCopy = (e, content, id) => {
    e.stopPropagation();
    navigator.clipboard.writeText(content || "");
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleEditClick = (e, item) => {
    e.stopPropagation();
    setEditingDoc(item);
  };

  const handleViewDetail = (item) => {
      setSelectedDoc(item);
  };

  const handleSaveChanges = async (newData) => {
      const findTypeId = (typeName) => dbTypes.find(t => t.name === typeName)?.id || 0;
      const findOrgId = (orgName) => dbOrgs.find(o => o.name === orgName)?.id || 0;

      const processContent = (raw) => Array.isArray(raw) ? raw.join('\n') : (raw || "");
      const processDate = (d) => (d && d.trim() !== "") ? d : null;
      const realUid = editingDoc.uid || editingDoc.id; 
      
      const oldDoc = {
          uid: realUid,
          id: editingDoc.id,
          type: editingDoc.type,
          type_id: findTypeId(editingDoc.type) || null,
          position: editingDoc.position || "",
          org: editingDoc.org,
          org_id: findOrgId(editingDoc.org) || null,
          name: editingDoc.name,
          doc_date: processDate(editingDoc.date || editingDoc.doc_date),
          content: processContent(editingDoc.content),
          summary: editingDoc.summary || "",
          status: editingDoc.status ?? 0
      };
      const newDoc = {
          uid: realUid,
          id: newData.id,
          type: newData.type,
          type_id: findTypeId(newData.type) || null,
          position: newData.position || "",
          org: newData.org,
          org_id: findOrgId(newData.org) || null,
          name: newData.name,
          doc_date: processDate(newData.doc_date),
          content: processContent(newData.content),
          summary: newData.summary || "",
          status: newData.status
      };
  
      try {
          setIsLoading(true);
          const res = await updateLegalDoc(oldDoc, newDoc);
          alert(`Cập nhật thành công!\n${res.message || 'OK'}`);
          if (activeTab === 'frequent') {
             const saved = JSON.parse(localStorage.getItem('savedDocs') || '[]');
             setSavedIds(saved.map(d => (typeof d === 'object' ? (d.uid || d.id) : d)));
          } else {
             handleSearch(); 
          } 
      } catch (error) {
          alert("Lỗi cập nhật: " + error.message);
      } finally {
          setIsLoading(false);
      }
  };

  const handleViewRelatedDoc = async (uid) => {
      try {
          const res = await getSingleLegal(uid);
          if (res.success && res.data) {
              const d = res.data;
              setDocHistory(prev => [...prev, selectedDoc]);
              setSelectedDoc({
                  ...d,
                  content: d.content || "",
                  summary: d.summary || "",
                  status: d.status !== undefined ? Number(d.status) : 0
              });
          } else {
              alert("Không tìm thấy văn bản: " + uid);
          }
      } catch (error) {
          console.error(error);
      }
  };

  const handleBack = () => {
      if (docHistory.length === 0) return;
      const newHistory = [...docHistory];
      const prevDoc = newHistory.pop();
      setDocHistory(newHistory);
      setSelectedDoc(prevDoc);
  };

  const handleSearch = async () => {
    const findTypeId = (typeName) => dbTypes.find(t => t.name === typeName)?.id || 0;
      const findOrgId = (orgName) => dbOrgs.find(o => o.name === orgName)?.id || 0;
    const searchPayload = {
        uid: "",
        id: filterId.trim(),
        type: filterType,
        type_id: findTypeId(filterType) || null,
        position: filterPos,
        org: filterOrg,
        org_id: findOrgId(filterOrg) || null,
        name: filterName.trim(),
        doc_date: filterDate || null,
        content: "",
        summary: "",
        status: 0
    };

    const hasInput = Object.values(searchPayload).some(val => val && val.trim() !== "");

    if (!hasInput) { 
        alert("Vui lòng nhập ít nhất nội dung hoặc các thông tin định danh!"); 
        return; 
    }
    if (topK < topKFinal) {
        alert("Lỗi cấu hình: Số lượng ứng viên (Top K) phải lớn hơn hoặc bằng Số lượng kết quả (Final)!");
        return;
    }
     console.log("Payload gửi đi:", searchPayload);

    setIsLoading(true); 
    setReferenceDocs([]);
    setSimilarityDocs([]);
    setHasSearched(true);
    
   try {
        const res = await getRecommendations(searchPayload, topK, topKFinal);
        if (res.data) {
            const refData = res.data.reference || [];
            const simData = res.data.similarity || [];

            const finalRef = refData.slice(0, topKFinal);
            const finalSim = simData.slice(0, topKFinal);
            
            setReferenceDocs(finalRef);
            setSimilarityDocs(finalSim);

            if (finalRef.length > 0) setSubTab('reference');
            else if (finalSim.length > 0) setSubTab('similarity');

            const cacheData = {
                inputs: {
                    name: filterName,
                    date: filterDate,
                    type: filterType,
                    org: filterOrg,
                    id: filterId,
                    pos: filterPos
                },
                settings: { topK, topKFinal },
                results: {
                    reference: finalRef,
                    similarity: finalSim
                }
            };
            sessionStorage.setItem(REC_CACHE_KEY, JSON.stringify(cacheData));
        }
    } catch (error) { 
        alert("Lỗi: " + error.message); 
    } finally { 
        setIsLoading(false); 
    }
  };
  const displayDocs = subTab === 'reference' ? referenceDocs : similarityDocs;
  const renderDocList = (docs, loading, emptyMsg) => {
    if (loading) return (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <Loader size={40} className="animate-spin text-blue-500 mb-4"/>
            <p>Đang tải dữ liệu...</p>
        </div>
    );

    if (docs.length === 0) return (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <div className="p-4 bg-gray-50 rounded-full mb-3"><FileQuestion size={40} className="text-gray-300"/></div>
            <p className="text-sm font-medium">{emptyMsg}</p>
        </div>
    );
    return (
        <div className="divide-y divide-gray-50 flex-1 overflow-y-auto">
            {docs.map((item, idx) => {
                const itemId = item.uid || item.id;
                const explanation = Array.isArray(item.content) ? item.content.join('\n') : (item.summary || item.content || "");
                const score = item.final_score || item.vector_score || 0;
                
                return (
                    <div key={idx} onClick={() => handleViewDetail(item)} className="p-5 hover:bg-blue-50/30 transition-all group cursor-pointer relative border-b border-gray-100 last:border-0">
                        <div className="absolute top-4 right-4 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10 bg-white/80 backdrop-blur-sm p-1 rounded-full shadow-sm border border-gray-100">
                            <button onClick={(e) => handleCopy(e, item.name, itemId)} title="Copy" className="p-1.5 hover:bg-blue-100 text-gray-500 hover:text-blue-600 rounded-full">
                                {copiedId === itemId ? <Check size={14} className="text-green-500"/> : <Copy size={14}/>}
                            </button>
                            <button onClick={(e) => handleEditClick(e, item)} title="Sửa" className="p-1.5 hover:bg-orange-100 text-gray-500 hover:text-orange-600 rounded-full">
                                <Edit size={14}/>
                            </button>
                            <button onClick={(e) => handleToggleSave(e, item)} title="Lưu" className={`p-1.5 rounded-full ${savedIds.includes(itemId) ? 'text-yellow-500 bg-yellow-50' : 'text-gray-500 hover:bg-gray-100'}`}>
                                <Bookmark size={14} fill={savedIds.includes(itemId) ? "currentColor" : "none"}/>
                            </button>
                        </div>
                        <div className="flex gap-5 items-center"> 
                            {/* --- CỘT TRÁI --- */}
                            <div className="shrink-0 flex flex-col items-center gap-2 w-24">
                                <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs border border-blue-200 shadow-sm">DOC</div>
                                <span className="w-full px-1 py-1 bg-blue-50 text-blue-700 font-bold rounded text-[10px] text-center uppercase border border-blue-100 leading-tight">
                                    {item.type || "VB"}
                                </span>
                                <span className="w-full px-1 py-1 bg-gray-100 text-gray-600 font-bold rounded text-[10px] text-center break-words border border-gray-200 leading-tight">
                                    {itemId}
                                </span>
                            </div>
                            {/* --- CỘT PHẢI --- */}
                            <div className="flex-1 space-y-3 min-w-0">
                                <div className="pr-24 flex justify-between items-start">
                                    <h4 className="text-base font-bold text-gray-800 group-hover:text-blue-600 transition-colors leading-snug line-clamp-2">
                                        {item.name || "Không có tiêu đề"}
                                    </h4>
                                    {score > 0 && (
                                        <span className="ml-2 px-2 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full border border-green-200 shrink-0">
                                            {Math.round(score * 100)}%
                                        </span>
                                    )}
                                </div>
                                {explanation && (
                                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-sm text-slate-700 leading-relaxed shadow-sm">
                                        <div className="flex gap-2">
                                            <FileText size={16} className="text-blue-500 mt-0.5 shrink-0"/>
                                            <span className="text-justify line-clamp-3 italic">{explanation}</span>
                                        </div>
                                    </div>
                                )}
                                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
                                    <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm shrink-0">
                                        <Calendar size={14} className="text-green-600"/> 
                                        <span className="font-semibold">{formatDate(item.doc_date)}</span>
                                    </div>
                                    {item.org && (
                                        <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm">
                                            <Building size={14} className="text-orange-500 shrink-0"/> 
                                            <span className="font-medium">{item.org}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-50 min-h-screen font-sans text-slate-800">
      <div className="max-w-7xl mx-auto">
        
        <div className="text-center mb-8">
            <h2 className="text-3xl font-bold text-slate-800">Hệ thống Đề xuất & Phân tích</h2>
            <p className="text-gray-500 mt-2">Tra cứu văn bản liên quan dựa trên ngữ cảnh</p>
        </div>

        <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* === CỘT TRÁI: FORM NHẬP LIỆU=== */}
            <div className="w-full lg:w-1/3 bg-white p-6 rounded-2xl shadow-lg border border-gray-200 sticky top-4">
                <div className="flex items-center gap-2 mb-6 text-blue-700 font-bold uppercase text-sm tracking-wider border-b border-gray-100 pb-2">
                    <Filter size={16}/> Thông tin đầu vào
                </div>
                <div className="space-y-5">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Nội dung / Trích yếu <span className="text-red-500">*</span></label>
                        <div className="relative">
                            <textarea rows={4} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm resize-none" placeholder="Nhập nội dung văn bản cần tìm đề xuất..." value={filterName} onChange={(e) => setFilterName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSearch()}/>
                        </div>
                    </div>
                   <div className="grid grid-cols-1 gap-4">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase">Mã số hiệu</label>
                            <div className="relative">
                                <input type="text" className="w-full pl-8 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" placeholder="123/QĐ..." value={filterId} onChange={(e) => setFilterId(e.target.value)}/>
                                <Hash className="absolute left-2.5 top-2.5 text-gray-400" size={14}/>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 items-end">
                            <SingleSelectCombobox 
                                label="Loại văn bản"
                                icon={LayoutGrid}
                                options={dbTypes} 
                                value={filterType}
                                onChange={setFilterType}
                                placeholder="Chọn hoặc nhập..."
                            />
                            <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-bold text-gray-400 uppercase">
                                    Ngày ban hành
                                </label>
                                <div className="relative">
                                    <input 
                                        type="date" 
                                        className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-600" 
                                        value={filterDate} 
                                        onChange={(e) => setFilterDate(e.target.value)}
                                    />
                                    <Calendar className="absolute left-3 top-2.5 text-gray-400" size={14}/>
                                </div>
                            </div>
                        </div>

                        <SingleSelectCombobox 
                            label="Cơ quan ban hành"
                            icon={Building}
                            options={dbOrgs}
                            value={filterOrg}
                            onChange={setFilterOrg}
                            placeholder="Nhập tên cơ quan..."
                        />

                        <div className="space-y-1">
                                <label className="text-[10px] font-bold text-gray-400 uppercase">Chức vụ</label>
                                <div className="relative">
                                    <input type="text" className="w-full pl-8 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" placeholder="Bộ trưởng..." value={filterPos} onChange={(e) => setFilterPos(e.target.value)}/>
                                    <User className="absolute left-2.5 top-2.5 text-gray-400" size={14}/>
                                </div>
                            </div>

                        <div className="grid grid-cols-1 gap-4">
                            <div className="grid grid-cols-2 gap-3 col-span-2">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase">Ứng viên (Top K)</label>
                                    <div className="relative">
                                        <select 
                                            className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm cursor-pointer font-medium text-slate-700 appearance-none transition-all hover:bg-gray-100"
                                            value={topK}
                                            onChange={(e) => setTopK(Number(e.target.value))}
                                        >
                                            {topKOptions.map(opt => (
                                                <option key={opt} value={opt}>{opt} văn bản</option>
                                            ))}
                                        </select>
                                        <Target className="absolute left-2.5 top-2.5 text-gray-400 pointer-events-none" size={14}/>
                                        <ChevronDown className="absolute right-2.5 top-2.5 text-gray-400 pointer-events-none" size={14}/>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase">Kết quả (Final)</label>
                                    <div className="relative">
                                        <select 
                                            className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm cursor-pointer font-medium text-slate-700 appearance-none transition-all hover:bg-gray-100"
                                            value={topKFinal}
                                            onChange={(e) => {
                                                const val = Number(e.target.value);
                                                setTopKFinal(val);
                                                if (val > topK) setTopK(val * 2);
                                            }}
                                        >
                                            {topKFinalOptions.map(opt => (
                                                <option key={opt} value={opt}>{opt} kết quả</option>
                                            ))}
                                        </select>
                                        <Flag className="absolute left-2.5 top-2.5 text-gray-400 pointer-events-none" size={14}/>
                                        <ChevronDown className="absolute right-2.5 top-2.5 text-gray-400 pointer-events-none" size={14}/>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                     <p className="text-[10px] text-gray-400 mt-2 italic text-center">
                    * Top K càng lớn tìm càng kỹ nhưng sẽ chậm hơn.
                    </p>
                    <button onClick={handleSearch} disabled={isLoading} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-70 mt-4">
                        {isLoading ? <Loader className="animate-spin" size={18}/> : <Search size={18}/>}
                        {isLoading ? "Đang phân tích..." : "Tìm kiếm đề xuất"}
                    </button>
                </div>
            </div>

            {/* === CỘT PHẢI: KẾT QUẢ=== */}
            <div className="w-full lg:w-2/3 space-y-6">
                
                <div className="bg-white p-1.5 rounded-xl border border-gray-200 shadow-sm inline-flex w-full">
                    <button onClick={() => setActiveTab('recommendation')} className={`flex-1 flex justify-center items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'recommendation' ? 'bg-blue-50 text-blue-700 shadow-sm border border-blue-100' : 'text-gray-500 hover:bg-gray-50'}`}>
                        <List size={16}/> Đề xuất ({referenceDocs.length + similarityDocs.length})
                    </button>
                    <button onClick={() => setActiveTab('frequent')} className={`flex-1 flex justify-center items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'frequent' ? 'bg-orange-50 text-orange-700 shadow-sm border border-orange-100' : 'text-gray-500 hover:bg-gray-50'}`}>
                        <Link size={16}/> Thường dùng
                    </button>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 min-h-[500px]">
                    {activeTab === 'recommendation' ? (
                        <div className="flex flex-col h-full">
                            {/* --- TAB CON: REFERENCE vs SIMILARITY --- */}
                            <div className="px-6 py-2 border-b border-gray-100 bg-gray-50 flex items-center justify-between shrink-0">
                                <div className="flex gap-4">
                                    <button 
                                        onClick={() => setSubTab('reference')} 
                                        className={`py-3 px-1 relative text-sm font-bold transition-colors flex items-center gap-2 ${subTab === 'reference' ? 'text-blue-700' : 'text-gray-500 hover:text-gray-700'}`}
                                    >
                                        <Network size={16}/> Văn bản tham chiếu
                                        <span className={`px-2 py-0.5 rounded-full text-xs ${subTab === 'reference' ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-600'}`}>{referenceDocs.length}</span>
                                        {subTab === 'reference' && <div className="absolute bottom-0 left-0 w-full h-[3px] bg-blue-600 rounded-t-full"></div>}
                                    </button>
                                    
                                    <button 
                                        onClick={() => setSubTab('similarity')} 
                                        className={`py-3 px-1 relative text-sm font-bold transition-colors flex items-center gap-2 ${subTab === 'similarity' ? 'text-blue-700' : 'text-gray-500 hover:text-gray-700'}`}
                                    >
                                        <Layers size={16}/> Văn bản tương tự
                                        <span className={`px-2 py-0.5 rounded-full text-xs ${subTab === 'similarity' ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-600'}`}>{similarityDocs.length}</span>
                                        {subTab === 'similarity' && <div className="absolute bottom-0 left-0 w-full h-[3px] bg-blue-600 rounded-t-full"></div>}
                                    </button>
                                </div>

                                {(hasSearched || referenceDocs.length > 0 || similarityDocs.length > 0) && (
                                    <button 
                                        onClick={handleClearCache}
                                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                                        title="Xóa cache và kết quả tìm kiếm"
                                    >
                                        <RotateCcw size={14}/> Xóa kết quả
                                    </button>
                                )}
                            </div>
                            

                            {isLoading && <div className="flex flex-col items-center justify-center py-20 text-gray-400"><Loader size={40} className="animate-spin text-blue-500 mb-4"/><p>Đang tìm kiếm văn bản liên quan...</p></div>}
                            
                            {!isLoading && displayDocs.length === 0 && (
                                <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                                    <div className="p-4 bg-gray-50 rounded-full mb-3"><FileQuestion size={40} className="text-gray-300"/></div>
                                    <p className="text-sm font-medium">{hasSearched ? "Không tìm thấy dữ liệu trong mục này" : "Nhập thông tin bên trái để bắt đầu"}</p>
                                </div>
                            )}

                            {!isLoading && displayDocs.length > 0 && (
                                <div className="divide-y divide-gray-50 flex-1 overflow-y-auto">
                                    {displayDocs.map((item, idx) => {
                                        const itemId = item.uid || item.id;
                                        const explanation = Array.isArray(item.content) ? item.content.join('\n') : (item.content || "");
                                        const score = item.final_score || item.vector_score || 0;
                                        
                                        return (
                                            <div key={idx} onClick={() => handleViewDetail(item)} className="p-5 hover:bg-blue-50/30 transition-all group cursor-pointer relative border-b border-gray-100 last:border-0">
                                                <div className="absolute top-4 right-4 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10 bg-white/80 backdrop-blur-sm p-1 rounded-full shadow-sm border border-gray-100">
                                                    <button onClick={(e) => handleCopy(e, item.name, itemId)} title="Copy" className="p-1.5 hover:bg-blue-100 text-gray-500 hover:text-blue-600 rounded-full">
                                                        {copiedId === itemId ? <Check size={14} className="text-green-500"/> : <Copy size={14}/>}
                                                    </button>
                                                    <button onClick={(e) => handleEditClick(e, item)} title="Sửa" className="p-1.5 hover:bg-orange-100 text-gray-500 hover:text-orange-600 rounded-full">
                                                        <Edit size={14}/>
                                                    </button>
                                                    <button onClick={(e) => handleToggleSave(e, item)} title="Lưu" className={`p-1.5 rounded-full ${savedIds.includes(itemId) ? 'text-yellow-500 bg-yellow-50' : 'text-gray-500 hover:bg-gray-100'}`}>
                                                        <Bookmark size={14} fill={savedIds.includes(itemId) ? "currentColor" : "none"}/>
                                                    </button>
                                                </div>
                                                <div className="flex gap-5 items-center"> 
                                                    {/* --- CỘT TRÁI --- */}
                                                    <div className="shrink-0 flex flex-col items-center gap-2 w-24">
                                                        <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs border border-blue-200 shadow-sm">
                                                            DOC
                                                        </div>
                                                        <span className="w-full px-1 py-1 bg-blue-50 text-blue-700 font-bold rounded text-[10px] text-center uppercase border border-blue-100 leading-tight">
                                                            {item.type || "VB"}
                                                        </span>
                                                        <span className="w-full px-1 py-1 bg-gray-100 text-gray-600 font-bold rounded text-[10px] text-center break-words border border-gray-200 leading-tight">
                                                            {itemId}
                                                        </span>
                                                    </div>
                                                    {/* --- CỘT PHẢI --- */}
                                                    <div className="flex-1 space-y-3 min-w-0">
                                                        <div className="pr-24 flex justify-between items-start">
                                                            <h4 className="text-base font-bold text-gray-800 group-hover:text-blue-600 transition-colors leading-snug line-clamp-2">
                                                                {item.name || "Không có tiêu đề"}
                                                            </h4>
                                                            {score > 0 && (
                                                                <span className="ml-2 px-2 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full border border-green-200 shrink-0">
                                                                    {Math.round(score * 100)}%
                                                                </span>
                                                            )}
                                                        </div>
                                                        {explanation && (
                                                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-sm text-slate-700 leading-relaxed shadow-sm">
                                                                <div className="flex gap-2">
                                                                    <FileText size={16} className="text-blue-500 mt-0.5 shrink-0"/>
                                                                    <span className="text-justify line-clamp-3 italic">{explanation}</span>
                                                                </div>
                                                            </div>
                                                        )}
                                                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
                                                            <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm shrink-0">
                                                                <Calendar size={14} className="text-green-600"/> 
                                                                <span className="font-semibold">{formatDate(item.doc_date)}</span>
                                                            </div>
                                                            {item.org && (
                                                                <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm">
                                                                    <Building size={14} className="text-orange-500 shrink-0"/> 
                                                                    <span className="font-medium">{item.org}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="flex flex-col h-full">
                            <div className="px-6 py-3 border-b border-gray-100 bg-gray-50 flex items-center gap-2 text-sm font-bold text-orange-700">
                                <Bookmark size={16}/> Danh sách văn bản đã lưu ({frequentDocs.length})
                            </div>
                            {renderDocList(frequentDocs, isFrequentLoading, "Chưa có văn bản nào được lưu.")}
                        </div>
                    )}
                </div>
            </div>
        </div>
      </div>
      
      {/* MODAL */}
      {selectedDoc && <RecommendDetailModal doc={selectedDoc} 
      onClose={() => { setSelectedDoc(null); setDocHistory([]);}} 
      onViewRelatedDoc={handleViewRelatedDoc}
      onBack={handleBack}
      canBack={docHistory.length > 0}/>}
      
      {editingDoc && <EditDocModal doc={editingDoc} onClose={() => setEditingDoc(null)} onSave={handleSaveChanges} />}
    </div>
  );
}