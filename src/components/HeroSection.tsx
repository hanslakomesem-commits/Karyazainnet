import React from 'react';
import { ArrowRight, BookOpen, FileText, GraduationCap, MessageCircle } from 'lucide-react';
const shopImage = `${import.meta.env.BASE_URL}zain-shop-hero.webp`;

interface HeroSectionProps {
  onExploreModules: () => void;
  totalToolsCount?: number;
  totalCategoriesCount?: number;
}
export const HeroSection: React.FC<HeroSectionProps> = ({ onExploreModules, totalToolsCount = 27, totalCategoriesCount = 12 }) => (
  <>
    <section className="charitize-hero zain-hero-modern" aria-labelledby="zain-hero-title">
      <div className="charitize-hero-copy">
        <span className="charitize-eyebrow"><span className="zain-hero-dot" /> PUSAT LAYANAN AKADEMIK &amp; DIGITAL</span>
        <div className="zain-hero-brand">ZAIN<span>.NET</span></div>
        <h1 id="zain-hero-title">Urus kebutuhan akademik, <span>jadi lebih praktis.</span></h1>
        <p>Mulai dari skripsi, artikel ilmiah, pengolahan dokumen hingga percetakan. Temukan layanan yang Anda butuhkan dalam satu tempat.</p>
        <div className="charitize-hero-actions">
          <button type="button" onClick={onExploreModules} className="charitize-primary-cta">Jelajahi layanan <ArrowRight size={19} /></button>
          <a href="https://wa.me/6285231176597" target="_blank" rel="noopener noreferrer" className="charitize-secondary-cta"><MessageCircle size={19} /> Hubungi kami</a>
        </div>
        <div className="charitize-hero-benefits"><span><GraduationCap size={18} /> Untuk mahasiswa &amp; kebutuhan akademik</span></div>
      </div>
      <div className="charitize-hero-visual">
        <div className="zain-hero-photo-frame">
          <img src={shopImage} alt="Ilustrasi toko percetakan ZAIN.NET dengan admin mengerjakan dokumen di komputer" fetchPriority="high" width="1448" height="1086" />
        </div>
        <div className="charitize-hero-caption"><span><BookOpen size={24} /></span><div><strong>ZAIN.NET Print &amp; Copy</strong><small>Layanan akademik &amp; percetakan</small></div></div>
      </div>
    </section>
    <section className="zain-home-stats" aria-label="Ringkasan layanan">
      <div className="zain-stat"><span className="zain-stat-icon"><BookOpen size={24} /></span><div><strong>{totalCategoriesCount}</strong><span>Kategori layanan</span></div></div>
      <div className="zain-stat"><span className="zain-stat-icon"><FileText size={24} /></span><div><strong>{totalToolsCount}</strong><span>Alat digital tersedia</span></div></div>
      <div className="zain-stat"><span className="zain-stat-icon"><MessageCircle size={24} /></span><div><strong className="zain-stat-word">WhatsApp</strong><span>Bantuan &amp; informasi layanan</span></div></div>
    </section>
  </>
);
