import React from 'react';
import { ArrowRight, BookOpen, FileText, GraduationCap } from 'lucide-react';
import studentImage from '../assets/images/student_study_hero.webp';

interface HeroSectionProps {
  onExploreModules: () => void;
  totalToolsCount?: number;
}

// Charitize's split carousel composition, adapted to ZAIN.NET's existing actions.
export const HeroSection: React.FC<HeroSectionProps> = ({ onExploreModules, totalToolsCount = 12 }) => (
  <section className="charitize-hero" aria-labelledby="zain-hero-title">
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
        <span><BookOpen size={17} /> 12 menu layanan</span>
        <span><FileText size={17} /> {totalToolsCount} alat digital</span>
        <span><GraduationCap size={17} /> Untuk kebutuhan akademik</span>
      </div>
    </div>
    <div className="charitize-hero-visual">
      <img src={studentImage} alt="Mahasiswa menyiapkan dokumen akademik" fetchPriority="high" width="720" height="560" />
      <div className="charitize-hero-caption"><span>12</span><strong>Menu layanan ZAIN.NET</strong></div>
    </div>
  </section>
);
