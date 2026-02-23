import React, { useState, useEffect, useRef } from 'react';
import { Bookmark, Trash2, FileText, Search, Building, 
    Calendar, Copy, Edit, Check, Loader ,ArrowUp} from 'lucide-react';
import RecommendDetailModal from '../components/modal/RecommendDetailModal';
import EditDocModal from '../components/modal/EditDocModal';
import { updateLegalDoc, getSingleLegal, getAllLegalTypes, getAllLegalOrgs } from '../services/api';

// [HELPER] Format Date
const formatDate = (isoDateString) => {
    if (!isoDateString) return "";
    try {
        const cleanDate = isoDateString.toString().split('T')[0];
        const [year, month, day] = cleanDate.split('-');
        if (year && month && day && year.length === 4) return `${day}/${month}/${year}`;
        return cleanDate;
    } catch (e) { return isoDateString; }
};

export default function SavedPage() {
  const [savedDocs, setSavedDocs] = useState([]);
  const [filterQuery, setFilterQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const [dbTypes, setDbTypes] = useState([]);
  const [dbOrgs, setDbOrgs] = useState([]);
  
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [editingDoc, setEditingDoc] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const [showScrollTop, setShowScrollTop] = useState(false);
  const scrollContainerRef = useRef(null);

  const [docHistory, setDocHistory] = useState([]);

  useEffect(() => {
    getAllLegalTypes().then(res => {
        if(res.success) setDbTypes(res.data || []);
    }).catch(console.error);
    
    getAllLegalOrgs().then(res => {
        if(res.success) setDbOrgs(res.data || []);
    }).catch(console.error);
    const fetchSavedDocs = async () => {
        setIsLoading(true);
        const localData = JSON.parse(localStorage.getItem('savedDocs') || '[]');
        
        // Lọc và chuẩn hóa ID
        const savedUids = localData
            .map(item => (typeof item === 'object' ? (item.uid || item.id) : item))
            .filter(id => id && typeof id === 'string' && id.trim() !== "");
            
        const uniqueUids = [...new Set(savedUids)];

        if (uniqueUids.length === 0) {
            setSavedDocs([]);
            setIsLoading(false);
            return;
        }

        try {
            const promises = uniqueUids.map(uid => getSingleLegal(uid));
            const responses = await Promise.all(promises);

            const fetchedDocs = responses
                .filter(res => res && res.success && res.data)
                .map(res => {
                    const d = res.data;
                    return {
                        uid: d.uid,
                        id: d.id,
                        name: d.name,
                        type: d.type,
                        org: d.org,
                        doc_date: d.doc_date,
                        summary: d.summary || "",
                        content: d.content || "",
                        position: d.position,
                        status: d.status !== undefined ? Number(d.status) : 0
                    };
                });

            setSavedDocs(fetchedDocs.reverse());
        } catch (error) {
            console.error("Lỗi tải lưu trữ:", error);
        } finally {
            setIsLoading(false);
        }
    };
     fetchSavedDocs();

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

  const handleRemove = (e, idToRemove) => {
    e.stopPropagation();
    if (window.confirm("Bạn có chắc muốn bỏ lưu văn bản này?")) {
        const newDocs = savedDocs.filter(doc => (doc.uid || doc.id) !== idToRemove);
        setSavedDocs(newDocs);
        
        // Cập nhật LocalStorage
        const newUids = newDocs.map(doc => doc.uid || doc.id);
        localStorage.setItem('savedDocs', JSON.stringify(newUids));
    }
  };

  const handleCopy = (e, content, id) => {
    e.stopPropagation();
    navigator.clipboard.writeText(content || "");
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleEditClick = (e, doc) => {
    e.stopPropagation();
    setEditingDoc(doc);
  };

  const handleSaveChanges = async (newData) => {
    const findTypeId = (typeName) => dbTypes.find(t => t.name === typeName)?.id || 0;
    const findOrgId = (orgName) => dbOrgs.find(o => o.name === orgName)?.id || 0;

    const processContent = (raw) => Array.isArray(raw) ? raw.join('\n') : (raw || "");
    const processDate = (d) => (d && d.trim() !== "") ? d : null;
    const realUid = editingDoc.uid || editingDoc.id;

    const oldDocPayload = {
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

    const newDocPayload = {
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

    try {
        await updateLegalDoc(oldDocPayload, newDocPayload);
        alert(`Cập nhật thành công!`);

        const updatedList = savedDocs.map(doc => {
            if ((doc.uid || doc.id) === realUid) {
                return { 
                    ...doc, 
                    ...newDocPayload
                };
            }
            return doc;
        });
        setSavedDocs(updatedList);
        
    } catch (error) {
        alert("Lỗi update: " + error.message);
    }
  };

  const handleViewRelatedDoc = async (uid) => {
      try {
          const res = await getSingleLegal(uid);
          if (res.success && res.data) {
              setDocHistory(prev => [...prev, selectedDoc]);
              setSelectedDoc(res.data);
          } else {
              alert("Không tìm thấy văn bản.");
          }
      } catch (e) { console.error(e); }
  };

  const handleBack = () => {
      if (docHistory.length === 0) return;
      const newHistory = [...docHistory];
      const prevDoc = newHistory.pop();
      setDocHistory(newHistory);
      setSelectedDoc(prevDoc);
  };

  const displayDocs = savedDocs.filter(doc => {
      const q = filterQuery.toLowerCase();
      return (doc.name || "").toLowerCase().includes(q) || 
             (doc.id || "").toLowerCase().includes(q) ||
             (doc.uid || "").toLowerCase().includes(q);
  });

  const scrollToTop = () => {
      if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
  };

  return (
    <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-8 bg-gray-50/50 min-h-screen">
      <div className="max-w-5xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
            <div>
                <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                    <Bookmark className="text-blue-600 fill-blue-600"/> Kho Lưu Trữ
                </h1>
                <p className="text-gray-500 mt-2">Các văn bản bạn đã đánh dấu để xem lại ({savedDocs.length})</p>
            </div>
            <div className="relative">
                <input type="text" placeholder="Tìm trong lưu trữ..." className="pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none shadow-sm transition-all" value={filterQuery} onChange={(e) => setFilterQuery(e.target.value)}/>
                <Search className="absolute left-3 top-2.5 text-gray-400" size={16}/>
            </div>
        </div>

        {/* Content List */}
        {isLoading ? ( 
            <div className="flex flex-col items-center justify-center py-20">
                <Loader className="animate-spin text-blue-600 mb-4" size={40} />
                <p className="text-gray-500 font-medium">Đang đồng bộ dữ liệu...</p>
            </div> 
        ) : savedDocs.length === 0 ? ( 
            <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-gray-300">
                <div className="p-4 bg-gray-50 rounded-full inline-block mb-4"><Bookmark size={40} className="text-gray-300"/></div>
                <h3 className="text-lg font-bold text-gray-600">Chưa có văn bản nào được lưu</h3>
                <p className="text-gray-400">Hãy nhấn nút lưu ở trang Tìm kiếm hoặc Đề xuất</p>
            </div> 
        ) : (
            <div className="divide-y divide-gray-100 bg-white rounded-2xl shadow-sm border border-gray-200">
                {displayDocs.map((doc, idx) => (
                    <div 
                        key={idx} 
                        onClick={() => {
                            console.log("Dữ liệu item được chọn (Saved):", doc);
                            setSelectedDoc(doc);
                        }} 
                        className="p-5 hover:bg-blue-50/40 transition-all group cursor-pointer relative"
                    >
                        
                        {/* Action Buttons (Top Right) */}
                        <div className="absolute top-4 right-4 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10 bg-white/80 backdrop-blur-sm p-1 rounded-full shadow-sm border border-gray-100">
                             <button onClick={(e) => handleCopy(e, doc.summary || doc.content || doc.name, doc.id)} className="p-1.5 hover:bg-blue-100 text-gray-500 hover:text-blue-600 rounded-full" title="Copy nội dung">
                                {copiedId === doc.id ? <Check size={14} className="text-green-500"/> : <Copy size={14}/>}
                             </button>
                             <button onClick={(e) => handleEditClick(e, doc)} className="p-1.5 hover:bg-orange-100 text-gray-500 hover:text-orange-600 rounded-full" title="Chỉnh sửa">
                                <Edit size={14}/>
                             </button>
                             <button onClick={(e) => handleRemove(e, doc.uid || doc.id)} className="p-1.5 hover:bg-red-100 text-gray-500 hover:text-red-600 rounded-full" title="Xóa khỏi lưu trữ">
                                <Trash2 size={14}/>
                             </button>
                        </div>

                        {/* Main Layout: Left (Icon/ID) + Right (Content) */}
                        <div className="flex gap-5 items-start pl-4">
                            
                            {/* CỘT TRÁI: ICON + TYPE + ID */}
                            <div className="shrink-0 flex flex-col items-center gap-2 w-24 pt-1">
                                <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs border border-blue-200 shadow-sm">DOC</div>
                                <span className="w-full px-1 py-1 bg-blue-50 text-blue-700 font-bold rounded text-[10px] text-center uppercase border border-blue-100 leading-tight">
                                    {doc.type}
                                </span>
                                <span className="w-full px-1 py-1 bg-gray-100 text-gray-600 font-bold rounded text-[13px] text-center break-words border border-gray-200 leading-tight font-mono">
                                    {doc.uid || doc.id}
                                </span>
                            </div>

                            {/* CỘT PHẢI: TITLE + CONTENT + META */}
                            <div className="flex-1 space-y-2 min-w-0">
                                <div className="pr-20">
                                    <h3 className="text-base font-bold text-gray-800 group-hover:text-blue-600 transition-colors leading-snug line-clamp-2">
                                        {doc.name}
                                    </h3>
                                </div>

                                {(doc.content || doc.summary) && (
                                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-sm text-slate-700 leading-relaxed shadow-sm">
                                        <div className="flex gap-2">
                                            <FileText size={16} className="text-blue-500 mt-0.5 shrink-0"/>
                                            <span className="text-justify line-clamp-3 italic">
                                                {doc.content || doc.summary}
                                            </span>
                                        </div>
                                    </div>
                                )}

                                {/* Metadata Row */}
                                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 pt-1">
                                    <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm shrink-0">
                                        <Calendar size={14} className="text-green-600"/> 
                                        <span className="font-semibold">{formatDate(doc.doc_date)}</span>
                                    </div>
                                    {doc.org && (
                                        <div className="flex items-center gap-1.5 bg-white border border-gray-200 px-2.5 py-1 rounded-md shadow-sm">
                                            <Building size={14} className="text-orange-500 shrink-0"/> 
                                            <span className="font-medium">{doc.org}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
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
        
        {/* Modals */}
        {selectedDoc && <RecommendDetailModal doc={selectedDoc} 
            onClose={() => { setSelectedDoc(null); setDocHistory([]); }}
            onViewRelatedDoc={handleViewRelatedDoc}
            onBack={handleBack}
            canBack={docHistory.length > 0}/>}
        {editingDoc && <EditDocModal doc={editingDoc} onClose={() => setEditingDoc(null)} onSave={handleSaveChanges} />}
      </div>
    </div>
  );
}