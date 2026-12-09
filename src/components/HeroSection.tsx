import React from 'react';
import { ArrowRight, BookOpen, FileText, GraduationCap } from 'lucide-react';
const shopImage = `${import.meta.env.BASE_URL}zain-shop-hero.webp`;

interface HeroSectionProps {
  onExploreModules: () => void;
  totalToolsCount?: number;
  totalCategoriesCount?: number;
}

// Charitize's split carousel composition, adapted to ZAIN.NET's existing actions.
export const HeroSection: React.FC<HeroSectionProps> = ({ onExploreModules, totalToolsCount = 12, totalCategoriesCount = 12 }) => (
  <section className="charitize-hero zain-hero-three" aria-labelledby="zain-hero-title">
    <div className="charitize-hero-copy">
      <span className="charitize-eyebrow"><BookOpen size={17} /> Academic &amp; Digital Services</span>
      <h1 id="zain-hero-title">ZAIN<span>.NET</span></h1>
      <p>Pusat layanan akademik &amp; percetakan digital.</p>
      <div className="charitize-hero-actions">
        <button type="button" onClick={onExploreModules} className="charitize-primary-cta">
          Jelajahi layanan <ArrowRight size={19} />
        </button>
        <a href="https://wa.me/6285231176597" target="_blank" rel="noopener noreferrer" className="charitize-secondary-cta">Hubungi ZAIN.NET</a>
      </div>
      <div className="charitize-hero-benefits">
        <span><BookOpen size={17} /> {totalCategoriesCount} menu layanan</span>
        <span><FileText size={17} /> {totalToolsCount} alat digital</span>
        <span><GraduationCap size={17} /> Untuk kebutuhan akademik</span>
      </div>
    </div>
    <div className="zain-hero-logos" aria-label="Logo UIN Madura dan ZAIN.NET">
      <img className="zain-hero-logo-uin" src={`${import.meta.env.BASE_URL}uin-madura-home.webp`} alt="Logo UIN Madura" width="154" height="180" />
      <img className="zain-hero-logo-shop" src={`${import.meta.env.BASE_URL}zain-net-home.webp`} alt="Logo ZAIN.NET" width="180" height="120" />
    </div>
    <div className="charitize-hero-visual">
      <img src={shopImage} alt="Ilustrasi toko percetakan ZAIN.NET dengan admin mengerjakan dokumen di komputer" fetchPriority="high" width="1448" height="1086" />
      <div className="charitize-hero-caption"><span>{totalCategoriesCount}</span><strong>Menu layanan ZAIN.NET</strong></div>
    </div>
  </section>
);
