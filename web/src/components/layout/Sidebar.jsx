import React, { useState } from 'react';
import { FileText, Search, PlusCircle, TrendingUp, Bookmark, List, Building, ChevronLeft, ChevronRight } from 'lucide-react';

export default function Sidebar({ activeTab, setActiveTab }) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <aside 
      className={`${isCollapsed ? 'w-20' : 'w-64'} bg-white border-r border-gray-200 flex flex-col shadow-xl z-20 transition-all duration-300 ease-in-out relative`}
    >
      {/* Nút Toggle đóng mở */}
      <button 
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="absolute -right-3 top-8 bg-white border border-gray-200 text-gray-500 rounded-full p-1.5 shadow-md hover:text-blue-600 hover:border-blue-300 transition-all z-50"
      >
        {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      {/* Header Logo */}
      <div className="h-20 flex items-center justify-center border-b border-gray-100 overflow-hidden">
        <div className={`flex items-center gap-2 text-blue-700 font-bold text-xl transition-all duration-300 ${isCollapsed ? 'scale-0 opacity-0 w-0' : 'scale-100 opacity-100 w-auto'}`}>
          <FileText size={28} />
          <span className="whitespace-nowrap">LegalSearch</span>
        </div>
        {/* Logo nhỏ khi đóng */}
        <div className={`absolute transition-all duration-300 ${isCollapsed ? 'scale-100 opacity-100' : 'scale-0 opacity-0'}`}>
           <FileText size={32} className="text-blue-700" />
        </div>
      </div>

      {/* Navigation Menu */}
      <nav className="flex-1 p-3 space-y-2 overflow-x-hidden overflow-y-auto custom-scrollbar">
        <NavItem 
            icon={Search} 
            label="Tìm kiếm" 
            isActive={activeTab === 'search'} 
            onClick={() => setActiveTab('search')} 
            isCollapsed={isCollapsed}
        />
        <NavItem 
            icon={PlusCircle} 
            label="Tạo văn bản" 
            isActive={activeTab === 'create'} 
            onClick={() => setActiveTab('create')} 
            isCollapsed={isCollapsed}
        />
        <NavItem 
            icon={TrendingUp} 
            label="Đề xuất" 
            isActive={activeTab === 'recommendation'} 
            onClick={() => setActiveTab('recommendation')} 
            isCollapsed={isCollapsed}
        />
        <NavItem 
            icon={Bookmark} 
            label="Lưu trữ" 
            isActive={activeTab === 'save'} 
            onClick={() => setActiveTab('save')} 
            isCollapsed={isCollapsed}
        />
        
        <div className={`my-2 border-t border-gray-100 ${isCollapsed ? 'mx-1' : 'mx-2'}`}></div>
        
        <NavItem 
            icon={List} 
            label="Loại văn bản" 
            isActive={activeTab === 'legal-type'} 
            onClick={() => setActiveTab('legal-type')} 
            isCollapsed={isCollapsed}
        />
        <NavItem 
            icon={Building} 
            label="Cơ quan ban hành" 
            isActive={activeTab === 'legal-org'} 
            onClick={() => setActiveTab('legal-org')} 
            isCollapsed={isCollapsed}
        />
      </nav>
    </aside>
  );
}

// --- Component con hiển thị từng mục menu ---
const NavItem = ({ icon: Icon, label, isActive, onClick, isCollapsed }) => {
    return (
        <button 
            onClick={onClick} 
            className={`
                group flex items-center relative
                ${isCollapsed ? 'justify-center w-12 h-12 mx-auto rounded-xl' : 'w-full px-4 py-3 rounded-lg gap-3'}
                transition-all duration-200
                ${isActive 
                    ? 'bg-blue-50 text-blue-700 font-bold shadow-sm' 
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}
            `}
        >
            {/* Icon */}
            <Icon 
                size={22} 
                className={`shrink-0 transition-colors ${isActive ? 'text-blue-700' : 'text-gray-500 group-hover:text-gray-700'}`} 
                strokeWidth={isActive ? 2.5 : 2}
            />
            
            {/* Label Text (Chỉ hiện khi mở) */}
            <span 
                className={`
                    whitespace-nowrap overflow-hidden transition-all duration-300
                    ${isCollapsed ? 'w-0 opacity-0 absolute' : 'w-auto opacity-100'}
                `}
            >
                {label}
            </span>

            {/* Tooltip khi đóng Sidebar (Hover vào icon sẽ hiện tên) */}
            {isCollapsed && (
                <div className="absolute left-14 z-50 px-3 py-1.5 bg-slate-800 text-white text-xs font-bold rounded-md opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-lg pointer-events-none">
                    {label}
                    {/* Mũi tên nhỏ của tooltip */}
                    <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-4 border-transparent border-r-slate-800"></div>
                </div>
            )}
        </button>
    );
};