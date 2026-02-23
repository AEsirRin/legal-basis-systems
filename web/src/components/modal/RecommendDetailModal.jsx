import React, { useState, useEffect } from 'react';
import { X, Building, Calendar, User, List, Check, FileQuestion, 
    Network, ArrowRight, File, AlignLeft, 
    FileText, Copy, ArrowLeft } from 'lucide-react';
import { getDocRelations } from '../../services/api';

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

export default function RecommendDetailModal({ doc, onClose, onViewRelatedDoc, onBack, canBack }) {
  const [copiedIndex, setCopiedIndex] = useState(null);
  
  const [activeTab, setActiveTab] = useState('content');

  const [relations, setRelations] = useState([]);
  const [loadingGraph, setLoadingGraph] = useState(true);

  useEffect(() => {
    if (!doc) return;
    setLoadingGraph(true);
    const identifier = doc.uid || doc.id;
    
    getDocRelations(identifier)
        .then(data => setRelations(data.relations || []))
        .catch(err => console.error("Lỗi graph:", err))
        .finally(() => setLoadingGraph(false));
  }, [doc]);

  if (!doc) return null;

  const handleCopyItem = (text, index) => {
      if (navigator.clipboard) {
          navigator.clipboard.writeText(text);
          setCopiedIndex(index);
          setTimeout(() => setCopiedIndex(null), 1500);
      }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-gray-100 bg-slate-50/50 shrink-0">
          <div className="flex justify-between items-start gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                    {canBack && (
                    <button 
                        onClick={onBack}
                        className="mt-1 p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-100 rounded-full transition-all"
                        title="Quay lại văn bản trước"
                    >
                        <ArrowLeft size={20}/>
                    </button>
                )}
                    <span className="px-2.5 py-1 rounded-md bg-blue-100 text-blue-700 text-xs font-bold uppercase tracking-wide border border-blue-200 shadow-sm">
                        {doc.type}
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-600 bg-white px-2 py-0.5 rounded border border-gray-200">
                        {doc.id}
                    </span>
                    {doc.uid && (
                        <span className="flex items-center gap-1 text-[11px] text-gray-400 bg-white border border-dashed border-gray-300 px-2 py-0.5 rounded font-mono" title="Mã hệ thống (UID)">
                             {doc.uid}
                        </span>
                    )}
                </div>
                <h3 className="text-lg font-bold text-slate-800 leading-snug">
                    {doc.name}
                </h3>
              </div>
              <button 
                onClick={onClose}
                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-all"
              >
                <X size={24} />
              </button>
          </div>
        </div>

        {/* Body Layout */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
            
            {/* --- CỘT TRÁI: Metadata + Tabs (Content/Summary) --- */}
            <div className="flex-1 flex flex-col min-w-0 bg-white">
                
                {/* Metadata Bar */}
                <div className="px-6 py-3 bg-white border-b border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm shrink-0">
                    <div className="flex items-center gap-2 text-slate-600">
                        <Building size={16} className="text-blue-500"/>
                        <span className="font-medium text-slate-700">{doc.org || "Đang cập nhật cơ quan"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-600">
                        <Calendar size={16} className="text-green-600"/>
                        <span className="font-medium text-slate-700">Ngày ban hành: {formatDate(doc.doc_date)}</span>
                    </div>
                    {doc.position && (
                        <div className="flex items-center gap-2 text-slate-600 col-span-1 sm:col-span-2">
                            <User size={16} className="text-orange-500"/>
                            <span className="font-medium text-slate-700">{doc.position}</span>
                        </div>
                    )}
                </div>

                {/* Tab Navigation */}
                <div className="px-6 pt-2 border-b border-gray-100 flex gap-6 shrink-0">
                    <button 
                        onClick={() => setActiveTab('content')}
                        className={`pb-3 text-sm font-bold flex items-center gap-2 transition-all border-b-2 ${
                            activeTab === 'content' 
                            ? 'text-blue-600 border-blue-600' 
                            : 'text-gray-500 border-transparent hover:text-gray-700'
                        }`}
                    >
                        <List size={16}/> Nội dung chi tiết
                    </button>
                    <button 
                        onClick={() => setActiveTab('summary')}
                        className={`pb-3 text-sm font-bold flex items-center gap-2 transition-all border-b-2 ${
                            activeTab === 'summary' 
                            ? 'text-orange-600 border-orange-600' 
                            : 'text-gray-500 border-transparent hover:text-gray-700'
                        }`}
                    >
                        <AlignLeft size={16}/> Tóm tắt văn bản
                    </button>
                </div>

                {/* Tab Content Area */}
                <div className="flex-1 overflow-y-auto p-6 bg-slate-50/30 custom-scrollbar">
                    
                    {/* --- TAB 1: NỘI DUNG --- */}
                    {activeTab === 'content' && (
                        <div className="space-y-3">
                            {Array.isArray(doc.content) && doc.content.length > 0 ? (
                                doc.content.map((text, idx) => (
                                    <div 
                                        key={idx}
                                        onClick={() => handleCopyItem(text, idx)}
                                        className="flex gap-4 p-4 bg-white rounded-xl border border-gray-200 shadow-sm hover:border-blue-400 hover:shadow-md transition-all group cursor-pointer relative"
                                        title="Nhấn để copy nội dung này">
                                        <div className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mt-0.5 transition-all duration-300 ${
                                            copiedIndex === idx 
                                                ? 'bg-green-500 text-white border-green-500 scale-110' 
                                                : 'bg-blue-50 border border-blue-100 text-blue-600 group-hover:bg-blue-600 group-hover:text-white'
                                        }`}>
                                            {copiedIndex === idx ? <Check size={14} /> : idx + 1}
                                        </div>
                                        <p className="text-sm text-slate-700 leading-relaxed text-justify select-none">
                                            {text}
                                        </p>
                                        <div className={`absolute top-2 right-2 text-[10px] font-bold uppercase transition-opacity ${copiedIndex === idx ? 'text-green-600 opacity-100' : 'text-gray-300 opacity-0 group-hover:opacity-100'}`}>
                                            {copiedIndex === idx ? 'Đã copy!' : 'Copy'}
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="text-center py-10 flex flex-col items-center text-gray-400 italic">
                                    <FileQuestion size={40} className="mb-2 opacity-50"/>
                                    Không có nội dung chi tiết
                                </div>
                            )}
                        </div>
                    )}

                    {/* --- TAB 2: TÓM TẮT --- */}
                    {activeTab === 'summary' && (
                        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm min-h-[300px] flex flex-col">
                            {doc.summary ? (
                                <>
                                    <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-100">
                                        <h4 className="text-xs font-bold text-orange-600 uppercase flex items-center gap-2">
                                            <AlignLeft size={14}/> Bản tóm tắt
                                        </h4>
                                        <button 
                                            onClick={() => handleCopyItem(doc.summary, 'summary')}
                                            className="text-xs flex items-center gap-1 text-gray-400 hover:text-orange-600 transition-colors"
                                        >
                                            {copiedIndex === 'summary' ? <Check size={14} className="text-green-500"/> : <Copy size={14}/>}
                                            {copiedIndex === 'summary' ? 'Đã copy' : 'Copy'}
                                        </button>
                                    </div>
                                    <div 
                                        className="prose prose-sm max-w-none text-slate-800 leading-relaxed text-justify whitespace-pre-wrap font-serif"
                                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                                        dangerouslySetInnerHTML={{ __html: doc.summary }}
                                    />
                                </>
                            ) : (
                                <div className="flex-1 flex flex-col items-center justify-center text-gray-400 italic">
                                    <AlignLeft size={40} className="mb-2 opacity-50"/>
                                    <p>Văn bản này chưa có bản tóm tắt.</p>
                                </div>
                            )}
                        </div>
                    )}

                </div>
            </div>

            <div className="w-full md:w-[320px] bg-gray-50 flex flex-col border-l border-gray-100 shrink-0 overflow-hidden">
                <div className="p-4 border-b border-gray-200 bg-gray-100/50 shrink-0">
                    <h4 className="text-xs font-bold text-blue-700 uppercase flex items-center gap-2">
                        <Network size={14} /> Liên kết văn bản
                    </h4>
                </div>
                
                <div className="p-3 overflow-y-auto custom-scrollbar flex-1 min-h-0 relative" style={{ minHeight: '200px' }}>
                    {loadingGraph ? (
                        <div className="text-center py-10 text-gray-400 text-xs">Đang tải quan hệ...</div>
                    ) : relations.length > 0 ? (
                        <div className="space-y-3 pb-4">
                            {relations.map((rel, idx) => (
                                <div key={idx}
                                onClick={() => {
                                        if (onViewRelatedDoc) {
                                            onViewRelatedDoc(rel.related_doc_id);
                                        }
                                    }}
                                 className="group flex flex-col p-3 rounded-xl border border-gray-200 bg-white shadow-sm hover:border-blue-400 hover:shadow-md transition-all cursor-pointer">
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${rel.direction === 'outgoing' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>
                                            {rel.type}
                                        </span>
                                        <div className="flex-1 h-[1px] bg-gray-100 group-hover:bg-blue-100"></div>
                                        <ArrowRight size={12} className="text-gray-300"/>
                                    </div>
                                    <div className="flex items-start gap-3">
                                        <div className="p-1.5 bg-gray-50 rounded border border-gray-100 text-gray-500 mt-0.5 shrink-0">
                                            <File size={14} />
                                        </div>
                                        <div className="min-w-0"> 
                                            <div className="text-sm font-bold text-gray-800 group-hover:text-blue-700 transition-colors line-clamp-2 leading-tight">
                                                {rel.related_doc_id}
                                            </div>
                                            <span className="text-[10px] text-gray-400 mt-1 block">Văn bản liên quan</span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-40 text-gray-400 border-2 border-dashed border-gray-200 rounded-xl m-2">
                            <span className="text-xs">Không có dữ liệu</span>
                        </div>
                    )}
                </div>
            </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 bg-white flex justify-end shrink-0">
            <button 
                onClick={onClose}
                className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors text-sm"
            >
                Đóng
            </button>
        </div>
      </div>
    </div>
  );
}