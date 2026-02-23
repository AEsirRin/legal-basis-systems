
import React, { useState, useEffect, useRef } from 'react';
import { X, Save, AlertTriangle, FileText, Calendar, Building, Hash, 
    Type, User, AlignLeft, Fingerprint, ChevronDown, Check, 
    Search, Activity } from 'lucide-react';
import { getAllLegalTypes, getAllLegalOrgs } from '../../services/api';

function SingleSelectWithSearch({ label, icon: Icon, options, value, onChange, placeholder }) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const dropdownRef = useRef();
    useEffect(() => {
        const handleClickOutside = e => { if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setIsOpen(false); };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);
    const filtered = options.filter(opt => (opt.name || opt).toLowerCase().includes(searchTerm.toLowerCase()));
    return (
        <div className="relative w-full" ref={dropdownRef}>
            <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1 mb-1.5">{Icon && <Icon size={12}/>} {label}</label>
            <div onClick={() => setIsOpen(v => !v)} className={`w-full p-2.5 bg-gray-50 border ${isOpen ? 'border-blue-500 ring-2 ring-blue-100' : 'border-gray-200'} rounded-lg cursor-pointer flex items-center justify-between transition-all`}>
                <span className={`text-sm ${value ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>{value || placeholder || "Chọn..."}</span>
                <ChevronDown className={`text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} size={16}/>
            </div>
            {isOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-60">
                    <div className="p-2 border-b border-gray-50 sticky top-0 bg-white rounded-t-xl">
                        <div className="relative">
                            <Search className="absolute left-2 top-2.5 text-gray-400" size={14}/>
                            <input type="text" className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-8 pr-2 py-2 text-xs outline-none focus:border-blue-400 transition-colors" placeholder="Tìm kiếm..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} autoFocus />
                        </div>
                    </div>
                    <div className="overflow-y-auto p-1 custom-scrollbar flex-1">
                        {filtered.length ? filtered.map((opt, idx) => {
                            const optName = opt.name || opt;
                            const isSelected = value === optName;
                            return (
                                <div key={idx} onClick={() => { onChange(optName); setIsOpen(false); setSearchTerm(""); }} className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-colors ${isSelected ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'}`}>
                                    <span className="text-sm font-medium">{optName}</span>
                                    {isSelected && <Check size={14} className="text-blue-600"/>}
                                </div>
                            );
                        }) : <div className="p-4 text-center text-xs text-gray-400">Không tìm thấy kết quả</div>}
                    </div>
                </div>
            )}
        </div>
    );
}


export default function EditDocModal({ doc, onClose, onSave }) {
    const [dbTypes, setDbTypes] = useState([]);
    const [dbOrgs, setDbOrgs] = useState([]);
    const [form, setForm] = useState({ uid: '', id: '', name: '', type: '', org: '', doc_date: '', position: '', summary: '', content: '', status: 0 });
    useEffect(() => { getAllLegalTypes().then(res => res.success && setDbTypes(res.data || [])); getAllLegalOrgs().then(res => res.success && setDbOrgs(res.data || [])); }, []);
    useEffect(() => {
        if (doc && dbTypes.length) setForm({
            uid: doc.uid || '', id: doc.id || doc.uid || '', name: doc.name || '', type: doc.type || '', type_id: dbTypes.find(t => t.name === doc.type)?.id || 0,
            org: doc.org || '', org_id: dbOrgs.find(o => o.name === doc.org)?.id || 0,
            doc_date: doc.doc_date ? new Date(doc.doc_date).toISOString().split('T')[0] : '', 
            position: doc.position || '', 
            summary: doc.summary || '', 
            content: doc.content || '',
            status: (doc.status !== undefined && doc.status !== null) ? Number(doc.status) : 0
        });
    }, [doc, dbTypes, dbOrgs]);
    useEffect(() => {
        if (form.id && form.doc_date) {
            const newUid = `${form.id}-${form.doc_date.replaceAll('-', '')}`;
            if (newUid !== form.uid) setForm(f => ({ ...f, uid: newUid }));
        }
    }, [form.id, form.doc_date]);
    const handleChange = (key, value) => setForm(f => ({ ...f, [key]: value, ...(key === 'type' && { type_id: dbTypes.find(t => t.name === value)?.id || 0 }), ...(key === 'org' && { org_id: dbOrgs.find(o => o.name === value)?.id || 0 }) }));
    const handleSubmit = () => { onSave(form); onClose(); };
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                    <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2"><FileText className="text-blue-600" size={20}/> Chỉnh sửa văn bản</h3>
                    <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full text-gray-500 transition-colors"><X size={20} /></button>
                </div>
                <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar">
                    <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex gap-3 items-start">
                        <AlertTriangle className="text-orange-600 shrink-0 mt-0.5" size={20}/>
                        <div><h4 className="font-bold text-orange-800 text-sm">Cảnh báo quan trọng</h4><p className="text-orange-700 text-xs mt-1 leading-relaxed">Việc chỉnh sửa nội dung sẽ kích hoạt quy trình <b>xóa node cũ và tạo node mới</b> trong cơ sở dữ liệu để đảm bảo tính toàn vẹn dữ liệu.</p></div>
                    </div>
                    
                    <div className="flex items-center justify-between bg-gray-50 p-4 rounded-xl border border-gray-200">
                        <div className="flex flex-col">
                            <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1 mb-1">
                                <Activity size={12}/> Trạng thái văn bản
                            </label>
                            <span className={`text-sm font-bold transition-colors ${form.status === 0 ? 'text-green-600' : 'text-red-500'}`}>
                                {form.status === 0 ? '● Đang hoạt động' : '● Hết hiệu lực'}
                            </span>
                        </div>
                        
                        {/* Toggle Button */}
                        <button 
                            onClick={() => handleChange('status', form.status === 0 ? 1 : 0)}
                            className={`w-14 h-8 rounded-full p-1 transition-colors duration-300 relative focus:outline-none focus:ring-2 focus:ring-offset-2 ${form.status === 0 ? 'bg-green-500 focus:ring-green-400' : 'bg-gray-300 focus:ring-gray-300'}`}
                            title={form.status === 0 ? "Nhấn để hủy kích hoạt" : "Nhấn để kích hoạt"}
                        >
                            <div className={`w-6 h-6 bg-white rounded-full shadow-md transition-transform duration-300 ${form.status === 0 ? 'translate-x-6' : 'translate-x-0'}`} />
                        </button>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1"><Fingerprint size={12}/> Mã hệ thống (UID - Tự động)</label>
                        <input type="text" readOnly className="w-full p-2.5 bg-gray-100 border border-gray-200 rounded-lg text-sm font-mono text-gray-500 cursor-not-allowed focus:outline-none" value={form.uid} title="Tự động cập nhật theo Số hiệu và Ngày ban hành" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1"><Hash size={12}/> Số hiệu</label>
                            <input type="text" className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-bold text-gray-700" value={form.id} onChange={e => handleChange('id', e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1"><Calendar size={12}/> Ngày ban hành</label>
                            <input type="date" className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-600" value={form.doc_date} onChange={e => handleChange('doc_date', e.target.value)} />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <SingleSelectWithSearch label="Loại văn bản" icon={Type} options={dbTypes} value={form.type} onChange={val => handleChange('type', val)} placeholder="Chọn loại văn bản..." />
                        <div className="space-y-1.5 "><label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1"><User size={12}/> Chức vụ / Người ký</label><input type="text" className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" placeholder="VD: Hiệu trưởng..." value={form.position} onChange={e => handleChange('position', e.target.value)} /></div>
                    </div>
                    <SingleSelectWithSearch label="Cơ quan ban hành" icon={Building} options={dbOrgs} value={form.org} onChange={val => handleChange('org', val)} placeholder="Chọn cơ quan..." />
                    <div className="space-y-1.5"><label className="text-xs font-bold text-gray-500 uppercase">Tên văn bản / Trích yếu</label><textarea rows={2} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm leading-relaxed resize-none" value={form.name} onChange={e => handleChange('name', e.target.value)} /></div>
                    <div className="space-y-1.5"><label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1"><FileText size={12}/> Nội dung chi tiết</label><textarea rows={5} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm leading-relaxed resize-none text-gray-800" placeholder="Nhập nội dung toàn văn..." value={form.content} onChange={e => handleChange('content', e.target.value)} /></div>
                    <div className="space-y-1.5"><label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1"><AlignLeft size={12}/> Tóm tắt nội dung</label><textarea rows={3} className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm leading-relaxed resize-none text-gray-600" placeholder="Chưa có tóm tắt..." value={form.summary} onChange={e => handleChange('summary', e.target.value)} /></div>
                </div>
                <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
                    <button onClick={onClose} className="px-5 py-2.5 rounded-lg text-sm font-semibold text-gray-600 hover:bg-gray-200 transition-all">Huỷ bỏ</button>
                    <button onClick={handleSubmit} className="px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-200 flex items-center gap-2 active:scale-95 transition-all"><Save size={18}/> Lưu thay đổi</button>
                </div>
            </div>
        </div>
    );
}