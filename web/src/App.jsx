import React, { useState } from 'react';
import Sidebar from './components/layout/Sidebar';
import SearchPage from './pages/SearchPage';
import UploadPage from './pages/UploadPage';
import RecommendationPage from './pages/RecommendationPage';
import SavedPage from './pages/SavePage';
import LegalTypePage from './pages/LegalTypePage';
import LegalOrgPage from './pages/LegalOrgPage';

export default function App() {
  const [activeTab, setActiveTab] = useState('search');

  return (
    <div className="flex h-screen bg-gray-100 font-sans text-slate-800">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />
      
      <main className="flex-1 flex flex-col overflow-hidden relative">
        {activeTab === 'search' && <SearchPage />}
        {activeTab === 'create' && <UploadPage />}
        {activeTab === 'recommendation' && <RecommendationPage />}
        {activeTab === 'save' && <SavedPage />}
        {activeTab === 'legal-type' && <LegalTypePage />}
        {activeTab === 'legal-org' && <LegalOrgPage />}
      </main>
    </div>
  );
}