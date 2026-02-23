import React, { useState, useEffect, useRef } from 'react';
import { Search, Calendar, ChevronDown, Loader, 
    Building, FileText, Bookmark, Copy, Edit, 
    Check, Square, CheckSquare, X, Hash, Settings, ArrowUpDown, 
    Filter, Activity, LayoutGrid, ArrowUp } from 'lucide-react';
import { DOC_TYPES } from '../utils/constants';
import { searchLegalDocs, updateLegalDoc, getAllLegalTypes, 
    getAllLegalOrgs, getSingleLegal } from '../services/api';
import DocDetailModal from '../components/modal/DocDetailModal';
import EditDocModal from '../components/modal/EditDocModal';
import RecommendDetailModal from '../components/modal/RecommendDetailModal';

const MultiSelectFilter = ({ label, icon: Icon, options, selectedValues, onChange, placeholderSearch }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const dropdownRef = useRef(null);

    // Đóng dropdown khi click ra ngoài
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const filteredOptions = options.filter(opt => 
        // opt.id.toLowerCase().includes(searchTerm.toLowerCase())
        opt.id
    );

    const handleToggle = (value) => {

        if (selectedValues.includes(value)) {
            onChange(selectedValues.filter(v => v !== value));
        } else {
            onChange([...selectedValues, value]);
        }
    };

    return (
        <div className="relative w-full" ref={dropdownRef}>
            <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block ml-1">{label}</label>
            <div 
                onClick={() => setIsOpen(!isOpen)}
                className={`w-full bg-white border ${isOpen ? 'border-blue-500 ring-2 ring-blue-100' : 'border-gray-200'} p-3 rounded-lg cursor-pointer flex items-center justify-between transition-all`}
            >
                <div className="flex items-center gap-2 overflow-hidden">
                    {Icon && <Icon size={16} className="text-gray-400 shrink-0"/>}
                    <span className={`text-sm truncate ${selectedValues.length ? 'font-bold text-blue-700' : 'text-gray-500'}`}>
                        {selectedValues.length === 0
                            ? "Tất cả" 
                            : `Đã chọn ${selectedValues.length}`}
                    </span>
                </div>
                <ChevronDown className={`text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} size={16}/>
            </div>

            {isOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-80">
                    {/* Search Input bên trong Dropdown */}
                    <div className="p-2 border-b border-gray-50 sticky top-0 bg-white rounded-t-xl">
                        <input 
                            type="text" 
                            className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs outline-none focus:border-blue-400 transition-colors"
                            placeholder={placeholderSearch || "Tìm kiếm..."}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            autoFocus
                        />
                    </div>
                    
                    {/* List Options */}
                    <div className="overflow-y-auto p-1 custom-scrollbar flex-1">
                        <div 
                            onClick={() => onChange([])}
                            className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-blue-50 cursor-pointer transition-colors"
                        >
                            <div className={`w-4 h-4 rounded border flex items-center justify-center ${selectedValues.length === 0 ? 'bg-blue-600 border-blue-600' : 'border-gray-300'}`}>
                                {selectedValues.length === 0 && <Check size={10} className="text-white" strokeWidth={4} />}
                            </div>
                            <span className={`text-sm ${selectedValues.length === 0 ? 'font-bold text-blue-700' : 'text-gray-600'}`}>Tất cả</span>
                        </div>
                        
                        {filteredOptions.length > 0 ? (
                            filteredOptions.map(opt => {
                                const isSelected = selectedValues.includes(opt.id);
                                return (
                                    <div key={opt.id} onClick={() => handleToggle(opt.id)} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors">
                                        <div className={`w-4 h-4 rounded border flex items-center justify-center ${isSelected ? 'bg-blue-600 border-blue-600' : 'border-gray-300'}`}>
                                            {isSelected && <Check size={10} className="text-white" strokeWidth={4} />}
                                        </div>
                                        <span className={`text-sm ${isSelected ? 'font-medium text-gray-900' : 'text-gray-600'}`}>{opt.name}</span>
                                    </div>
                                )
                            })
                        ) : (
                            <div className="p-4 text-center text-xs text-gray-400">Không tìm thấy kết quả</div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default function SearchPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [rawResults, setRawResults] = useState([]); 
  const [isLoading, setIsLoading] = useState(false);
  const [timings, setTimings] = useState(null); 

  const [dbTypes, setDbTypes] = useState([]);
  const [dbOrgs, setDbOrgs] = useState([]);

  const [showScrollTop, setShowScrollTop] = useState(false);
  const scrollContainerRef = useRef(null);

  // Filters
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [selectedOrgs, setSelectedOrgs] = useState([]);
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchType, setSearchType] = useState(0);
  const [sortBy, setSortBy] = useState('doc_date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [status, setStatus] = useState(0);

  // State Limit
  const [limit, setLimit] = useState(20);
  const limitOptions = Array.from({ length: 10 }, (_, i) => (i + 1) * 5);

  // Modals
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [editingDoc, setEditingDoc] = useState(null);

  // States: Lưu trữ, Copy, Chọn nhiều
  const [savedIds, setSavedIds] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const [docHistory, setDocHistory] = useState([]);

  // Danh sách chế độ tìm kiếm
  const SEARCH_MODES = [
      { value: 0, label: "Tìm kiếm ngữ nghĩa (AI)" },
      { value: 1, label: "Tìm chính xác theo Tên" },
      { value: 2, label: "Tìm trong Tóm tắt" },
      { value: 3, label: "Tìm theo Số hiệu" },
      { value: 4, label: "Tìm theo Cơ quan" }
  ];

  const SORT_OPTIONS = [
      { value: "doc_date", label: "Ngày ban hành (Mới nhất)" },
      { value: "type_id", label: "Loại văn bản (Ưu tiên)" },
      { value: "id", label: "Số hiệu" },
      { value: "uid", label: "UID" },
      { value: "type_id", label: "Loại văn bản (Ưu tiên)" },
      { value: "created_at", label: "Ngày tạo (Mới nhất)" },
      { value: "updated_at", label: "Ngày cập nhật (Mới nhất)" },
  ];

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem('savedDocs') || '[]');
    
    setSavedIds(saved.map(d => (typeof d === 'object' ? (d.uid || d.id) : d)));
    getAllLegalTypes().then(res => {
        if(res.success) setDbTypes(res.data || []);
    }).catch(console.error);

    getAllLegalOrgs().then(res => {
        if(res.success) setDbOrgs(res.data || []);
    }).catch(console.error);
    
    const handleScroll = () => {
          if (scrollContainerRef.current && scrollContainerRef.current.scrollTop > 300) {
              setShowScrollTop(true);
          } else {
              setShowScrollTop(false);
          }
      };

      const container = scrollContainerRef.current;
      if (container) {
          container.addEventListener('scroll', handleScroll);
          return () => container.removeEventListener('scroll', handleScroll);
      }
  }, []);

  const scrollToTop = () => {
      if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim() && searchType !== 0) return;
    
    if (!dateFrom && dateTo) {
        alert("Vui lòng chọn ngày bắt đầu trước khi chọn khoảng thời gian!");
        return;
    }
    let finalDateTo = dateTo;
    if (dateFrom && !dateTo) {
        finalDateTo = new Date().toISOString().split('T')[0];
    }

    setIsLoading(true); setRawResults([]); setTimings(null); setSelectedIds([]);

    try {
        const params = {
            query: searchQuery,
            limit: limit,
            searchType: searchType,
            dateFrom: dateFrom,
            dateTo: finalDateTo,
            type: selectedTypes.length > 0 ? selectedTypes.join(';') : null, 
            org: selectedOrgs.length > 0 ? selectedOrgs.join(';') : null,
            sortBy: sortBy,
            sortOrder: sortOrder,
            status: status,
            isReranking: false
        };

        const data = await searchLegalDocs(params);
        setRawResults(formatData(data));
        if (data.timings) setTimings(data.timings);
    } catch (err) {
        console.error(err);
        alert("Lỗi khi tìm kiếm: " + err.message);
    } finally {
        setIsLoading(false);
    }
  };

  const formatData = (data) => {
    const list = data?.results || data?.data?.results || [];
    return list.map(item => {
      const meta = item.metadata || item;
      return {
        uid: meta.uid, 
        id: meta.id || "N/A",
        name: meta.name || "Không có tiêu đề",
        type: meta.type || "VB",
        org: meta.org || "Cơ quan",
        doc_date: meta.doc_date || "",
        position: meta.position || "",
        content: meta.content || "",
        summary: meta.summary || "",
        status: meta.status !== undefined ? Number(meta.status) : 0,
        score: item.vector_score ?? 0
      };
    });
  };
  // --- LOGIC BULK SELECT ---
  const handleToggleSelect = (e, id) => {
    e.stopPropagation();
    setSelectedIds(prev => {
        if (prev.includes(id)) return prev.filter(i => i !== id);
        return [...prev, id];
    });
  };

  const handleBulkCopy = () => {
    const contentToCopy = rawResults
        .filter(doc => selectedIds.includes(doc.id || doc.uid))
        .map(doc => {
            return `--- ${doc.name} ---\n${doc.content || "Không có nội dung chi tiết"}`;
            
        })
        .join('\n\n');

    if (contentToCopy) {
        navigator.clipboard.writeText(contentToCopy);
        alert(`Đã copy nội dung của ${selectedIds.length} văn bản vào clipboard!`);
        setSelectedIds([]);
    } else {
        alert("Không có nội dung để copy.");
    }
  };

  const handleToggleType = (type) => {
    setSelectedTypes(prev => {
      if (prev.includes(type)) {
        return prev.filter(t => t !== type)
      } else {
        return [...prev, type];
      }
    });
  };

  const handleSelectAllTypes = () => {
    setSelectedTypes([]);
  };

    const handleToggleSave = (e, doc) => { 
      e.stopPropagation(); 
      const targetId = doc.uid || doc.id;
      
      if (!targetId) return;

      let currentSaved = JSON.parse(localStorage.getItem('savedDocs') || '[]');
      currentSaved = currentSaved
          .map(item => (typeof item === 'object' ? (item.uid || item.id) : item))
          .filter(id => id);

      let newSaved;
      if (currentSaved.includes(targetId)) {
          newSaved = currentSaved.filter(id => id !== targetId);
      } else {
          newSaved = [targetId, ...currentSaved];
      }
      
      localStorage.setItem('savedDocs', JSON.stringify(newSaved));
      setSavedIds(newSaved); 
  };
  const handleCopy = (e, content, id) => { e.stopPropagation(); navigator.clipboard.writeText(content || ""); setCopiedId(id); setTimeout(() => setCopiedId(null), 2000); };
  const handleEditClick = (e, doc) => { e.stopPropagation(); setEditingDoc(doc); };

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
          org_id: findOrgId(editingDoc.org) || null,
          org: editingDoc.org,
          name: editingDoc.name,
          doc_date: processDate(editingDoc.doc_date),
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
          org_id: findOrgId(newData.org) || null,
          org: newData.org,
          name: newData.name,
          doc_date: processDate(newData.doc_date),
          content: processContent(newData.content),
          summary: newData.summary || "",
          status: newData.status
      };

      console.log("Cập nhật văn bản:", oldDoc, newDoc);
      try {
         await updateLegalDoc(oldDoc, newDoc); alert("Cập nhật thành công!"); handleSearch(); } catch (e) { alert("Lỗi: " + e.message); }
  };
  const handleViewRelatedDoc = async (uid) => {
      try {
          const res = await getSingleLegal(uid);
          if (res.success && res.data) {
              const d = res.data;
              const formatted = {
                  uid: d.uid,
                  id: d.id,
                  name: d.name,
                  type: d.type,
                  org: d.org,
                  doc_date: d.doc_date,
                  content: d.content || "",
                  summary: d.summary || "",
                  position: d.position
              };
              setDocHistory(prev => [...prev, selectedDoc]);
              setSelectedDoc(formatted);
          } else {
              alert("Không tìm thấy thông tin văn bản này trong hệ thống.");
          }
      } catch (error) {
          console.error("Lỗi tải văn bản liên quan:", error);
      }
  };

  const handleBack = () => {
      if (docHistory.length === 0) return;
      const prevDocs = [...docHistory];
      const previousDoc = prevDocs.pop();
      setDocHistory(prevDocs);
      setSelectedDoc(previousDoc); 
  };
  
  const handleCloseModal = () => {
      setSelectedDoc(null);
      setDocHistory([]);
  };


  return (
   <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-8 relative min-h-screen bg-gray-50/50">
      <div className="max-w-5xl mx-auto space-y-8 pb-20">
        
        {/* Header & Search */}
        <div className="text-center mb-8"><h1 className="text-3xl font-bold text-slate-800 mb-2">Tra cứu Văn bản Pháp luật</h1><p className="text-gray-500">Tìm kiếm ngữ nghĩa (Qdrant) & Quan hệ (Neo4j)</p></div>
        <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100 space-y-6">
          <div className="relative">
              <Search className="absolute left-4 top-4 text-gray-400" size={24} />
              <input type="text" className="block w-full pl-12 pr-32 py-4 bg-gray-50 border border-gray-200 rounded-xl text-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" 
                  placeholder={
                      searchType === 3 ? "Nhập số hiệu (VD: 20/2021/QĐ-TTg)..." : 
                      searchType === 4 ? "Nhập tên cơ quan (VD: Chính phủ)..." :
                      "Nhập nội dung cần tìm kiếm..."
                  }
                  value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
              <button onClick={handleSearch} disabled={isLoading} className="absolute right-2 top-2 bottom-2 bg-blue-600 hover:bg-blue-700 text-white px-6 rounded-lg font-medium disabled:bg-gray-400 transition-colors">
                  {isLoading ? <Loader className="animate-spin" size={20}/> : 'Tìm kiếm'}
              </button>
          </div>
            
            {/* Grid Bộ Lọc - Hàng 1 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* Cột 1: Chế độ tìm kiếm */}
              <div className="relative w-full">
                  <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block ml-1">Chế độ tìm kiếm</label>
                  <select className="w-full bg-white border border-gray-200 p-3 rounded-lg appearance-none cursor-pointer outline-none focus:border-blue-500 font-bold text-blue-700" value={searchType} onChange={(e) => setSearchType(Number(e.target.value))}>
                      {SEARCH_MODES.map(mode => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-9 text-gray-400 pointer-events-none" size={16}/>
              </div>
              <MultiSelectFilter 
                    label="Loại văn bản"
                    icon={LayoutGrid}
                    options={dbTypes} 
                    selectedValues={selectedTypes}
                    onChange={setSelectedTypes}
                    placeholderSearch="Tìm loại VB..."
                />
                <MultiSelectFilter 
                    label="Cơ quan ban hành"
                    icon={Building}
                    options={[
                        { id: 'None', name: 'Không có cơ quan' }, 
                        ...dbOrgs
                    ]}
                    selectedValues={selectedOrgs}
                    onChange={setSelectedOrgs}
                    placeholderSearch="Tìm cơ quan..."
                />
                 <div className="relative w-full">
                  <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block ml-1">Số lượng kết quả</label>
                  <select className="w-full bg-white border border-gray-200 p-3 pl-9 rounded-lg appearance-none cursor-pointer outline-none focus:border-blue-500 font-medium text-gray-700" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                      {limitOptions.map(opt => <option key={opt} value={opt}>Hiển thị: {opt}</option>)}
                  </select>
                  <Settings className="absolute left-3 top-9 text-gray-400" size={18}/>
                  <ChevronDown className="absolute right-3 top-9 text-gray-400 pointer-events-none" size={16}/>
              </div>
              <div>
                  <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block ml-1">Khoảng thời gian</label>
                  <div className="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-3 bg-white shadow-sm w-full">
                      <Calendar size={18} className="text-gray-400 shrink-0" />
                      <div className="flex flex-1 items-center gap-1">
                          <input type="date" className="w-full bg-transparent outline-none text-sm text-gray-600 p-0 cursor-pointer" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                          <span className="text-gray-400 font-medium">-</span>
                          <input type="date" className="w-full bg-transparent outline-none text-sm text-gray-600 p-0 cursor-pointer" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                      </div>
                  </div>
              </div>
               <div className="relative w-full">
                  <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block ml-1">Trạng thái</label>
                  <select 
                      className="w-full bg-white border border-gray-200 p-3 pl-9 rounded-lg appearance-none cursor-pointer outline-none focus:border-blue-500 font-medium text-gray-700"
                      value={status}
                      onChange={(e) => setStatus(Number(e.target.value))}
                  >
                      <option value={0}>Đang hoạt động</option>
                      <option value={1}>Hết hiệu lực</option>
                  </select>
                  <Activity className="absolute left-3 top-9 text-gray-400" size={18}/>
                  <ChevronDown className="absolute right-3 top-9 text-gray-400 pointer-events-none" size={16}/>
              </div>
            </div>

            {/* Grid Bộ Lọc - Hàng 2: Limit, Sort By, Sort Order */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">             
              {/* Cột 5: Sắp xếp theo (Sort By) */}
              <div className="relative w-full">
                  <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block ml-1">Sắp xếp theo</label>
                  <select className="w-full bg-white border border-gray-200 p-3 rounded-lg appearance-none cursor-pointer outline-none focus:border-blue-500 font-medium text-gray-700" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                      {SORT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-9 text-gray-400 pointer-events-none" size={16}/>
              </div>

              {/* Cột 6: Thứ tự (Sort Order) */}
              <div className="relative w-full">
                  <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block ml-1">Thứ tự hiển thị</label>
                  <select 
                      className="w-full bg-white border border-gray-200 p-3 pl-9 rounded-lg appearance-none cursor-pointer outline-none focus:border-blue-500 font-medium text-gray-700"
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                  >
                      <option value="desc">Giảm dần (Mới nhất / Z-A)</option>
                      <option value="asc">Tăng dần (Cũ nhất / A-Z)</option>
                  </select>
                  <ArrowUpDown className="absolute left-3 top-9 text-gray-400" size={18}/>
                  <ChevronDown className="absolute right-3 top-9 text-gray-400 pointer-events-none" size={16}/>
              </div>
            </div>
        </div>

        {/* Results */}
        <div className="space-y-4">
            <div className="flex items-center justify-between px-2">
                <span className="font-bold text-slate-700 text-lg">Kết quả tìm kiếm ({rawResults.length})</span>
                {timings && <span className="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded">Mất {(timings.encode + timings.vector_search + (timings.rerank || 0)).toFixed(3)}s xử lý</span>}
            </div>

            {isLoading ? (
                <div className="flex flex-col items-center justify-center py-20"><Loader className="animate-spin text-blue-600 mb-4" size={40} /><p className="text-gray-500 font-medium">Đang tìm kiếm...</p></div>
            ) : rawResults.length === 0 && searchQuery ? (
                <div className="flex flex-col items-center justify-center py-20 bg-white border border-dashed border-gray-200 rounded-2xl"><p className="text-gray-500 font-medium">Không tìm thấy kết quả nào.</p></div>
            ) : (
                <div className="divide-y divide-gray-100 bg-white rounded-2xl shadow-sm border border-gray-200">
                    {rawResults.map((item, idx) => {
                        const itemId = item.uid || item.id;
                        const score = item.score || 0;
                        const isSelected = selectedIds.includes(itemId);

                        return (
                            <div key={idx} onClick={() =>{
                                console.log("Dữ liệu item được chọn:", item);
                                 setSelectedDoc(item);}} className={`p-5 hover:bg-blue-50/40 transition-all group cursor-pointer relative ${isSelected ? 'bg-blue-50' : ''}`}>
                                {/* Action & Checkbox Overlay */}
                                <div className="absolute top-4 left-4 z-20" onClick={(e) => e.stopPropagation()}>
                                    <button onClick={(e) => handleToggleSelect(e, itemId)} className="text-gray-300 hover:text-blue-600 transition-colors">
                                        {isSelected ? <CheckSquare className="text-blue-600" size={20} fill="white" /> : <Square size={20} />}
                                    </button>
                                </div>
                                <div className="absolute top-4 right-4 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10 bg-white/80 backdrop-blur-sm p-1 rounded-full shadow-sm border border-gray-100">
                                    <button onClick={(e) => handleCopy(e, item.name, itemId)} className="p-1.5 hover:bg-blue-100 text-gray-500 hover:text-blue-600 rounded-full">{copiedId === itemId ? <Check size={14} className="text-green-500"/> : <Copy size={14}/>}</button>
                                    <button onClick={(e) => {e.stopPropagation(); setEditingDoc(item)}} className="p-1.5 hover:bg-orange-100 text-gray-500 hover:text-orange-600 rounded-full"><Edit size={14}/></button>
                                    <button onClick={(e) => handleToggleSave(e, item)} className={`p-1.5 rounded-full ${savedIds.includes(itemId) ? 'text-yellow-500 bg-yellow-50' : 'text-gray-500 hover:bg-gray-100'}`}><Bookmark size={14} fill={savedIds.includes(itemId) ? "currentColor" : "none"}/></button>
                                </div>

                                <div className="flex gap-5 items-start pl-8"> 
                                    {/* Icon Card */}
                                    <div className="shrink-0 flex flex-col items-center gap-2 w-24 pt-1">
                                        <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs border border-blue-200 shadow-sm">DOC</div>
                                        <span className="w-full px-1 py-1 bg-blue-50 text-blue-700 font-bold rounded text-[10px] text-center uppercase border border-blue-100 leading-tight">{item.type}</span>
                                        <span className="w-full px-1 py-1 bg-gray-100 text-gray-600 font-bold rounded text-[13px] text-center break-words border border-gray-200 leading-tight font-mono">{itemId}</span>
                                    </div>

                                    {/* Content Info */}
                                    <div className="flex-1 space-y-2 min-w-0">
                                        <div className="flex justify-between items-start pr-20">
                                            <h4 className="text-base font-bold text-gray-800 group-hover:text-blue-600 transition-colors leading-snug line-clamp-2">{item.name}</h4>
                                            {score > 0 && <span className="ml-2 mr-10 px-2 py-1 bg-green-100 text-green-700 text-sm font-bold rounded-full border border-green-200 shrink-0">{Math.round(score * 100)}%</span>}
                                        </div>
                                        {item.content && (
                                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-sm text-slate-700 leading-relaxed shadow-sm">
                                                <div className="flex gap-2">
                                                    <FileText size={16} className="text-blue-500 mt-0.5 shrink-0"/>
                                                    <span className="text-justify line-clamp-3 italic">{item.content}</span>
                                                </div>
                                            </div>
                                        )}
                                        {/* Metadata */}
                                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 pt-1">
                                            <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm shrink-0">
                                                <Calendar size={14} className="text-green-600"/> 
                                                <span className="font-semibold">{item.doc_date}</span> 
                                            </div>
                                            {item.org && (
                                                <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm">
                                                    <Building size={14} className="text-orange-500 shrink-0"/> 
                                                    <span className="font-medium">{item.org}</span>
                                                </div>
                                            )}
                                            {item.position && (
                                                <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm">
                                                    <span className="font-medium text-gray-500">({item.position})</span>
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
      </div>

      {/* --- BULK ACTION BAR) --- */}
      {selectedIds.length > 0 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-800 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-6 z-50 animate-in slide-in-from-bottom-4">
              <span className="font-bold text-sm pl-2">Đã chọn {selectedIds.length} văn bản</span>
              <div className="h-4 w-[1px] bg-slate-600"></div>
              <button onClick={handleBulkCopy} className="flex items-center gap-2 hover:text-blue-300 font-medium transition-colors text-sm">
                  <Copy size={18}/> Copy nội dung
              </button>
              <button onClick={() => setSelectedIds([])} className="p-1 hover:bg-slate-700 rounded-full transition-colors ml-2">
                  <X size={16}/>
              </button>
          </div>
      )}
      {showScrollTop && (
          <button
              onClick={scrollToTop}
              className="fixed bottom-8 right-8 bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-full shadow-lg transition-all z-40 animate-in fade-in zoom-in duration-300 group"
              title="Lên đầu trang"
          >
              <ArrowUp size={24} className="group-hover:-translate-y-1 transition-transform" />
          </button>
      )}

      {selectedDoc && <RecommendDetailModal doc={selectedDoc} 
      onClose={handleCloseModal}
      onViewRelatedDoc={handleViewRelatedDoc}
      onBack={handleBack}
      canBack={docHistory.length > 0} />}
      {editingDoc && <EditDocModal doc={editingDoc} onClose={() => setEditingDoc(null)} onSave={handleSaveChanges} />}
    </div>
  );
}