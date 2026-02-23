import React, { useState, useEffect } from 'react';
import { 
    Table, Plus, Edit, Search, Save, X, Loader, 
    CheckCircle, XCircle, AlertCircle, FileText, ArrowUp, Trash2
} from 'lucide-react';
import { getAllLegalTypes, updateLegalType, addLegalType, deleteLegalType } from '../services/api';

export default function LegalTypePage() {
    const [types, setTypes] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    
    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        priority: 0,
        is_active: true
    });

    // Load data
    const fetchTypes = async () => {
        setIsLoading(true);
        try {
            const res = await getAllLegalTypes();
            if (res.success && Array.isArray(res.data)) {
                const sorted = res.data.sort((a, b) => b.priority - a.priority);
                setTypes(sorted);
            }
        } catch (error) {
            alert("Lỗi tải dữ liệu: " + error.message);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchTypes();
    }, []);

    const filteredTypes = types.filter(t => 
        t.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    // --- HANDLERS ---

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
            setFormData({ name: '', priority: 0, is_active: true });
        }
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        if (!formData.name.trim()) {
            alert("Tên loại văn bản không được để trống");
            return;
        }

        try {
            const payload = {
                ...formData,
                code: formData.name.toLowerCase().replace(/ /g, '_'),
                priority: Number(formData.priority)
            };

            if (editingItem) {
                await updateLegalType({ ...payload, id: editingItem.id });
                alert("Cập nhật thành công!");
            } else {
                await addLegalType(payload);
                alert("Thêm mới thành công!");
            }
            
            setIsModalOpen(false);
            fetchTypes();
        } catch (error) {
            alert("Lỗi: " + error.message);
        }
    };

    const handleToggleActive = async (item) => {
        try {
            const payload = {
                id: item.id,
                name: item.name,
                priority: item.priority,
                is_active: !item.is_active
            };
            await updateLegalType(payload);
            setTypes(prev => prev.map(t => t.id === item.id ? { ...t, is_active: !t.is_active } : t));
        } catch (error) {
            alert("Không thể cập nhật trạng thái: " + error.message);
        }
    };

    const handleDeleteType = async (id) => {
        if (!window.confirm("Bạn có chắc muốn xóa loại văn bản này? Hành động này không thể hoàn tác.")) return;
        try {
            await deleteLegalType(id);
            alert("Đã xóa thành công!");
            fetchTypes();
        } catch (error) {
            alert("Lỗi xóa: " + error.message);
        }
    };

    return (
        <div className="flex-1 overflow-y-auto p-8 bg-gray-50/50 min-h-screen">
            <div className="max-w-6xl mx-auto space-y-6">
                
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                            <FileText className="text-blue-600" /> Quản lý Loại văn bản
                        </h1>
                        <p className="text-gray-500 text-sm mt-1">Danh mục các loại văn bản pháp quy trong hệ thống</p>
                    </div>
                    <button 
                        onClick={() => handleOpenModal(null)}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg font-bold shadow-md active:scale-95 transition-all flex items-center gap-2"
                    >
                        <Plus size={20} /> Thêm mới
                    </button>
                </div>

                {/* Search Bar */}
                <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
                    <div className="relative">
                        <Search className="absolute left-3 top-3 text-gray-400" size={18} />
                        <input 
                            type="text" 
                            className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            placeholder="Tìm kiếm loại văn bản..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                {/* Table */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                    <th className="px-6 py-4 w-20 text-center">ID</th>
                                    <th className="px-6 py-4">Tên loại văn bản</th>
                                    <th className="px-6 py-4">Mã hệ thống</th>
                                    <th className="px-6 py-4 text-center">Độ ưu tiên</th>
                                    <th className="px-6 py-4 text-center">Trạng thái</th>
                                    <th className="px-6 py-4 text-right">Hành động</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {isLoading ? (
                                    <tr>
                                        <td colSpan="6" className="px-6 py-12 text-center text-gray-400">
                                            <div className="flex justify-center mb-2"><Loader className="animate-spin text-blue-500" /></div>
                                            Đang tải dữ liệu...
                                        </td>
                                    </tr>
                                ) : filteredTypes.length === 0 ? (
                                    <tr>
                                        <td colSpan="6" className="px-6 py-12 text-center text-gray-400 italic">
                                            Không tìm thấy dữ liệu phù hợp
                                        </td>
                                    </tr>
                                ) : (
                                    filteredTypes.map((item) => (
                                        <tr key={item.id} className="hover:bg-blue-50/50 transition-colors group">
                                            <td className="px-6 py-4 text-center font-mono text-xs text-gray-500">{item.id}</td>
                                            <td className="px-6 py-4 font-bold text-slate-700">{item.name}</td>
                                            <td className="px-6 py-4">
                                                <span className="font-mono text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded border border-gray-200">
                                                    {item.code}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                    {item.priority}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button 
                                                    onClick={() => handleToggleActive(item)}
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
                                                    <button 
                                                        onClick={() => handleOpenModal(item)}
                                                        className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                                                        title="Chỉnh sửa"
                                                    >
                                                        <Edit size={18} />
                                                    </button>
                                                    <button 
                                                        onClick={() => handleDeleteType(item.id)}
                                                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                        title="Xóa"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 text-xs text-gray-500 flex justify-between">
                        <span>Tổng số: {filteredTypes.length} loại</span>
                        <span>Sắp xếp mặc định: Độ ưu tiên giảm dần</span>
                    </div>
                </div>
            </div>

            {/* --- MODAL ADD/EDIT --- */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
                        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="text-lg font-bold text-gray-800">
                                {editingItem ? 'Cập nhật loại văn bản' : 'Thêm loại văn bản mới'}
                            </h3>
                            <button onClick={() => setIsModalOpen(false)} className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-all">
                                <X size={20} />
                            </button>
                        </div>
                        
                        <div className="p-6 space-y-4">
                            {/* Input Name */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-gray-500 uppercase">Tên loại <span className="text-red-500">*</span></label>
                                <input 
                                    type="text" 
                                    className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-medium text-slate-800"
                                    placeholder="Ví dụ: Luật, Nghị định..."
                                    value={formData.name}
                                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                                />
                            </div>

                            {/* Input Priority */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1">
                                    Độ ưu tiên <ArrowUp size={12}/>
                                </label>
                                <input 
                                    type="number" 
                                    className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                                    value={formData.priority}
                                    onChange={(e) => setFormData({...formData, priority: e.target.value})}
                                />
                                <p className="text-[10px] text-gray-400 italic">Số càng lớn càng được ưu tiên hiển thị và tìm kiếm.</p>
                            </div>

                            {/* Switch Active */}
                            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                                <input 
                                    type="checkbox" 
                                    id="isActiveInfo"
                                    className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500 cursor-pointer"
                                    checked={formData.is_active}
                                    onChange={(e) => setFormData({...formData, is_active: e.target.checked})}
                                />
                                <label htmlFor="isActiveInfo" className="text-sm font-medium text-gray-700 cursor-pointer select-none">
                                    Đang hoạt động (Active)
                                </label>
                            </div>
                        </div>

                        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
                            <button 
                                onClick={() => setIsModalOpen(false)}
                                className="px-5 py-2.5 rounded-lg text-sm font-bold text-gray-600 hover:bg-gray-200 transition-all"
                            >
                                Hủy bỏ
                            </button>
                            <button 
                                onClick={handleSave}
                                className="px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-lg active:scale-95 transition-all flex items-center gap-2"
                            >
                                <Save size={18} /> Lưu lại
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}