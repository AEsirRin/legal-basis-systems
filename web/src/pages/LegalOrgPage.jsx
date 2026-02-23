import React, { useState, useEffect } from 'react';
import { 
    Building, Plus, Edit, Search, Save, X, Loader, 
    Trash2, Tag, ArrowRight, Check, CheckCircle, XCircle, Power
} from 'lucide-react';
import { 
    getAllLegalOrgs, createLegalOrg, updateLegalOrg, deleteLegalOrg,
    createAlias, deleteAlias, updateAlias
} from '../services/api';

export default function LegalOrgPage() {
    const [orgs, setOrgs] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    
    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null); 
    const [formData, setFormData] = useState({ name: '', priority: 0, is_active: true });
    
    // Alias State (trong modal)
    const [newAlias, setNewAlias] = useState('');
    const [isSubmittingAlias, setIsSubmittingAlias] = useState(false);
    const [editingAliasId, setEditingAliasId] = useState(null);
    const [tempAliasValue, setTempAliasValue] = useState("");

    // --- DATA FETCHING ---
    const fetchOrgs = async () => {
        setIsLoading(true);
        try {
            const res = await getAllLegalOrgs();
            if (res.success && Array.isArray(res.data)) {
                const sorted = res.data.sort((a, b) => a.priority - b.priority || a.id - b.id);
                setOrgs(sorted);
            }
        } catch (error) {
            alert("Lỗi tải dữ liệu: " + error.message);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchOrgs();
    }, []);

    // --- HANDLERS ORG ---
    const handleOpenModal = (item = null) => {
        if (item) {
            setEditingItem(item);
            setFormData({ 
                name: item.name, 
                priority: item.priority,
                is_active: item.is_active 
            });
        } else {
            setEditingItem(null);
            setFormData({ name: '', priority: 1, is_active: true });
        }
        setNewAlias('');
        setIsModalOpen(true);
    };

    const handleSaveOrg = async () => {
        if (!formData.name.trim()) return alert("Tên cơ quan không được để trống");

        try {
            if (editingItem) {
                await updateLegalOrg(editingItem.id, { 
                    ...formData, 
                    id: editingItem.id
                });
                alert("Cập nhật thành công!");
            } else {
                await createLegalOrg({ 
                    ...formData, 
                    code: "dummy"
                });
                alert("Thêm mới thành công!");
            }
            setIsModalOpen(false);
            fetchOrgs();
        } catch (error) {
            alert("Lỗi: " + error.message);
        }
    };

    // Toggle Active cho Org
    const handleToggleOrgActive = async (item) => {
        try {
            const payload = {
                id: item.id,
                name: item.name,
                priority: item.priority,
                is_active: !item.is_active
            };
            await updateLegalOrg(item.id, payload);
            
            setOrgs(prev => prev.map(o => o.id === item.id ? { ...o, is_active: !o.is_active } : o));
        } catch (error) {
            alert("Lỗi cập nhật trạng thái: " + error.message);
        }
    };

    const handleDeleteOrg = async (id) => {
        if (!window.confirm("Bạn có chắc muốn xóa cơ quan này? Tất cả các tên gọi khác cũng sẽ bị xóa.")) return;
        try {
            await deleteLegalOrg(id);
            fetchOrgs();
        } catch (error) {
            alert("Lỗi xóa: " + error.message);
        }
    };

    // --- HANDLERS ALIAS ---
    
    // [NEW] Toggle Active cho Alias
    const handleToggleAliasActive = async (alias) => {
        if (!editingItem) return;
        try {
            const payload = {
                id: alias.id,
                alias: alias.alias,
                is_active: !alias.is_active
            };
            await updateAlias(alias.id, payload); 

            const updatedAliases = editingItem.aliases.map(a => 
                a.id === alias.id ? { ...a, is_active: !a.is_active } : a
            );
            setEditingItem(prev => ({ ...prev, aliases: updatedAliases }));
            setOrgs(prev => prev.map(o => 
                o.id === editingItem.id ? { ...o, aliases: updatedAliases } : o
            ));

        } catch (error) {
            console.error(error);
            alert("Lỗi cập nhật trạng thái alias: " + error.message);
        }
    };

    const handleAddAlias = async () => {
        if (!newAlias.trim()) return;
        if (!editingItem) return alert("Vui lòng lưu cơ quan trước khi thêm tên gọi khác.");
        
        setIsSubmittingAlias(true);
        try {
            await createAlias(editingItem.id, newAlias);
            setNewAlias('');
            const res = await getAllLegalOrgs();
            if(res.success) {
                const updatedList = res.data.sort((a, b) => a.priority - b.priority);
                setOrgs(updatedList);
                const updatedItem = updatedList.find(o => o.id === editingItem.id);
                if(updatedItem) setEditingItem(updatedItem);
            }
        } catch (error) {
            alert("Lỗi thêm alias: " + error.message);
        } finally {
            setIsSubmittingAlias(false);
        }
    };

    const startEditAlias = (alias) => {
        setEditingAliasId(alias.id);
        setTempAliasValue(alias.alias);
    };

    const handleSaveAlias = async (id) => {
        if (!tempAliasValue.trim()) return;
        try {
            const currentAlias = editingItem.aliases.find(a => a.id === id);
            const currentActive = currentAlias ? currentAlias.is_active : true;

            const payload = {
                id: id,
                alias: tempAliasValue,
                is_active: currentActive
            };
            await updateAlias(id, payload);
            const res = await getAllLegalOrgs();
            if(res.success) {
                const updatedList = res.data.sort((a, b) => a.priority - b.priority);
                setOrgs(updatedList);
                const updatedItem = updatedList.find(o => o.id === editingItem.id);
                if(updatedItem) setEditingItem(updatedItem);
            }
            setEditingAliasId(null);
        } catch (error) {
            console.error(error);
            alert("Lỗi cập nhật alias: " + error.message);
        }
    };

    const handleDeleteAlias = async (aliasId) => {
        if (!window.confirm("Xóa tên gọi khác này?")) return;
        try {
            await deleteAlias(aliasId);
            const res = await getAllLegalOrgs();
            if(res.success) {
                const updatedList = res.data.sort((a, b) => a.priority - b.priority);
                setOrgs(updatedList);
                const updatedItem = updatedList.find(o => o.id === editingItem.id);
                if(updatedItem) setEditingItem(updatedItem);
            }
        } catch (error) {
            alert("Lỗi xóa alias: " + error.message);
        }
    };

    const filteredOrgs = orgs.filter(o => 
        o.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        (o.aliases && o.aliases.some(a => a.alias.toLowerCase().includes(searchTerm.toLowerCase())))
    );

    return (
        <div className="flex-1 overflow-y-auto p-8 bg-gray-50/50 min-h-screen">
            <div className="max-w-6xl mx-auto space-y-6">
                
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                            <Building className="text-blue-600" /> Quản lý Cơ quan ban hành
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Danh sách các cơ quan và các tên gọi thay thế (Alias) dùng cho chuẩn hóa.</p>
                    </div>
                    <button onClick={() => handleOpenModal(null)} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg font-bold shadow-md active:scale-95 transition-all flex items-center gap-2">
                        <Plus size={20} /> Thêm cơ quan
                    </button>
                </div>

                {/* Search */}
                <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
                    <div className="relative">
                        <Search className="absolute left-3 top-3 text-gray-400" size={18} />
                        <input type="text" className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Tìm kiếm tên cơ quan hoặc tên viết tắt..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}/>
                    </div>
                </div>

                {/* Table */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                    <th className="px-6 py-4 w-16 text-center">ID</th>
                                    <th className="px-6 py-4 w-1/3">Tên Cơ quan</th>
                                    <th className="px-6 py-4">Tên gọi khác (Aliases)</th>
                                    <th className="px-6 py-4 text-center w-24">Priority</th>
                                    {/* [NEW] Cột Trạng thái */}
                                    <th className="px-6 py-4 text-center w-32">Trạng thái</th>
                                    <th className="px-6 py-4 text-right w-32">Hành động</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {isLoading ? (
                                    <tr><td colSpan="6" className="px-6 py-12 text-center text-gray-400"><Loader className="animate-spin inline mr-2"/> Đang tải...</td></tr>
                                ) : filteredOrgs.length === 0 ? (
                                    <tr><td colSpan="6" className="px-6 py-12 text-center text-gray-400 italic">Không tìm thấy dữ liệu</td></tr>
                                ) : (
                                    filteredOrgs.map((item) => (
                                        <tr key={item.id} className="hover:bg-blue-50/30 transition-colors group">
                                            <td className="px-6 py-4 text-center font-mono text-xs text-gray-500">{item.id}</td>
                                            <td className="px-6 py-4 font-bold text-slate-700">{item.name}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex flex-wrap gap-2">
                                                    {item.aliases && item.aliases.length > 0 ? item.aliases.map(a => (
                                                        <span 
                                                            key={a.id} 
                                                            className={`inline-block px-3 py-1.5 text-xs font-medium rounded-md border ${
                                                                a.is_active 
                                                                ? 'bg-gray-50 text-slate-700 border-gray-200' 
                                                                : 'bg-gray-100 text-gray-400 border-gray-200 line-through decoration-gray-400'
                                                            }`}>
                                                            {a.alias}
                                                        </span>
                                                    )) : <span className="text-gray-300 text-xs italic">Chưa có alias</span>}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-center"><span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">{item.priority}</span></td>
                                            
                                            {/* [NEW] Nút trạng thái Org */}
                                            <td className="px-6 py-4 text-center">
                                                <button 
                                                    onClick={() => handleToggleOrgActive(item)}
                                                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                                                        item.is_active 
                                                        ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' 
                                                        : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
                                                    }`}
                                                >
                                                    {item.is_active ? <CheckCircle size={12}/> : <XCircle size={12}/>}
                                                    {item.is_active ? 'Hoạt động' : 'Tắt'}
                                                </button>
                                            </td>

                                            <td className="px-6 py-4 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button onClick={() => handleOpenModal(item)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all" title="Sửa"><Edit size={18} /></button>
                                                    <button onClick={() => handleDeleteOrg(item.id)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all" title="Xóa"><Trash2 size={18} /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* --- MODAL ADD/EDIT --- */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
                        {/* Header */}
                        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50 shrink-0">
                            <h3 className="text-lg font-bold text-gray-800">{editingItem ? 'Cập nhật Cơ quan' : 'Thêm Cơ quan mới'}</h3>
                            <button onClick={() => setIsModalOpen(false)} className="p-1 text-gray-400 hover:text-red-500 rounded-full transition-all"><X size={20} /></button>
                        </div>
                        
                        {/* Scrollable Body */}
                        <div className="p-6 space-y-6 overflow-y-auto custom-scrollbar">
                            {/* Org Info Section */}
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-gray-500 uppercase">Tên Cơ quan <span className="text-red-500">*</span></label>
                                    <input type="text" className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-medium" 
                                        placeholder="Ví dụ: Bộ Giáo dục và Đào tạo" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})}/>
                                </div>
                                <div className="flex gap-4">
                                    <div className="space-y-1.5 flex-1">
                                        <label className="text-xs font-bold text-gray-500 uppercase">Độ ưu tiên</label>
                                        <input type="number" className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" 
                                            value={formData.priority} onChange={(e) => setFormData({...formData, priority: e.target.value})}/>
                                    </div>
                                    
                                    {/* [NEW] Checkbox Active cho Org */}
                                    <div className="space-y-1.5 flex-1">
                                        <label className="text-xs font-bold text-gray-500 uppercase">Trạng thái</label>
                                        <div onClick={() => setFormData({...formData, is_active: !formData.is_active})} className={`w-full p-3 border rounded-lg cursor-pointer flex items-center gap-2 transition-all select-none ${formData.is_active ? 'bg-green-50 border-green-200 text-green-700' : 'bg-gray-50 border-gray-200 text-gray-500'}`}>
                                            {formData.is_active ? <CheckCircle size={18}/> : <XCircle size={18}/>}
                                            <span className="text-sm font-bold">{formData.is_active ? "Đang hoạt động" : "Đã ẩn"}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Alias Section */}
                            {editingItem ? (
                                <div className="pt-4 border-t border-gray-100">
                                    <label className="text-xs font-bold text-blue-700 uppercase flex items-center gap-2 mb-3">
                                        <Tag size={14}/> Các tên gọi khác (Aliases)
                                    </label>
                                    
                                    {/* Add Alias Input */}
                                    <div className="flex gap-2 mb-4">
                                        <input type="text" className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 outline-none"
                                            placeholder="Nhập tên viết tắt (VD: Bộ GD&ĐT)..."
                                            value={newAlias} onChange={(e) => setNewAlias(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleAddAlias()}
                                        />
                                        <button onClick={handleAddAlias} disabled={isSubmittingAlias} className="px-3 py-2 bg-blue-100 text-blue-700 rounded-lg font-bold text-xs hover:bg-blue-200 transition-colors flex items-center gap-1">
                                            {isSubmittingAlias ? <Loader size={14} className="animate-spin"/> : <Plus size={14}/>} Thêm
                                        </button>
                                    </div>

                                    {/* Alias List with Active Toggle */}
                                    <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 max-h-40 overflow-y-auto custom-scrollbar">
                                        {editingItem.aliases && editingItem.aliases.length > 0 ? (
                                            <div className="space-y-2">
                                                {editingItem.aliases.map(a => (
                                                    <div key={a.id} className={`flex justify-between items-center p-2 rounded border shadow-sm group transition-colors ${a.is_active ? 'bg-white' : 'bg-gray-100 opacity-80'}`}>
                                                        {/* <span className={`flex justify-between items-center p-2 rounded border shadow-sm group transition-colors ${a.is_active ? 'text-gray-700' : 'text-gray-400 line-through'}`}>
                                                                    {a.alias}
                                                                </span> */}
                                                        {editingAliasId === a.id ? (
                                                            <div className="flex-1 flex items-center gap-2 mr-2">
                                                                <input 
                                                                    autoFocus
                                                                    type="text" 
                                                                    className="w-full px-2 py-1 text-sm border border-blue-400 rounded outline-none text-slate-700"
                                                                    value={tempAliasValue}
                                                                    onChange={(e) => setTempAliasValue(e.target.value)}
                                                                    onKeyDown={(e) => e.key === 'Enter' && handleSaveAlias(a.id)}
                                                                />
                                                                <button onClick={() => handleSaveAlias(a.id)} className="p-1 bg-green-100 text-green-600 rounded hover:bg-green-200"><Check size={14}/></button>
                                                                <button onClick={() => setEditingAliasId(null)} className="p-1 bg-gray-100 text-gray-500 rounded hover:bg-gray-200"><X size={14}/></button>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <div className="flex items-center gap-2 overflow-hidden flex-1">
                                                                    <ArrowRight size={12} className={`shrink-0 ${a.is_active ? 'text-gray-400' : 'text-gray-300'}`}/>
                                                                    <span className={`text-sm font-medium truncate ${a.is_active ? 'text-gray-700' : 'text-gray-400 line-through'}`} title={a.alias}>
                                                                        {a.alias}
                                                                    </span>
                                                                </div>
                                                                
                                                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                                    {/* Toggle Alias Status Button */}
                                                                    <button 
                                                                        onClick={() => handleToggleAliasActive(a)} 
                                                                        className={`p-1.5 rounded transition-colors ${a.is_active ? 'text-green-500 hover:bg-green-50' : 'text-gray-400 hover:text-green-500 hover:bg-green-50'}`}
                                                                        title={a.is_active ? "Đang hoạt động. Nhấn để ẩn." : "Đang ẩn. Nhấn để kích hoạt."}
                                                                    >
                                                                        <Power size={14}/>
                                                                    </button>

                                                                    <button onClick={() => startEditAlias(a)} className="text-gray-400 hover:text-blue-600 p-1.5 rounded hover:bg-blue-50 transition-colors" title="Sửa tên gọi này">
                                                                        <Edit size={14}/>
                                                                    </button>
                                                                    <button onClick={() => handleDeleteAlias(a.id)} className="text-gray-400 hover:text-red-500 p-1.5 rounded hover:bg-red-50 transition-colors" title="Xóa">
                                                                        <Trash2 size={14}/>
                                                                    </button>
                                                                </div>
                                                            </>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="text-center text-xs text-gray-400 py-4 italic">Chưa có tên gọi khác nào</p>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 text-xs text-blue-700 italic text-center">
                                    Vui lòng lưu cơ quan trước khi thêm các tên gọi khác (Alias).
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3 shrink-0">
                            <button onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 rounded-lg text-sm font-bold text-gray-600 hover:bg-gray-200 transition-all">Đóng</button>
                            <button onClick={handleSaveOrg} className="px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-lg active:scale-95 transition-all flex items-center gap-2">
                                <Save size={18} /> Lưu thông tin
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}